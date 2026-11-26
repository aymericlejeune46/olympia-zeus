import { TERRAIN } from '../data/constants.js';
import { computeRoadMask, hasRoadblock, isRoadTile } from '../engine/pathfinding.js';
import { getFootprintDiamond, getVisibleTileBounds, gridToScreen, gridToWorld, HALF_H, HALF_W } from './iso.js';
import { drawRoadTile, drawTerrainProp, drawTerrainTile } from './sprites.js';

export const CHUNK_SIZE = 512;
export const CHUNK_BLEED = 2;
export const CHUNK_PAD = 48;
const CHUNK_PAD_BOTTOM = 64;

export const TREE_ATLAS_W = 72;
export const TREE_ATLAS_H = 96;
export const TREE_ANCHOR_X = 36;
export const TREE_ANCHOR_Y = 72;
export const TREE_VARIANTS = 6;

const TREE_VARIANT_COUNTS = [2, 3, 3, 4, 2, 4];

function defaultCreateCanvas(w, h) {
  if (typeof document === 'undefined' || typeof document.createElement !== 'function') {
    return null;
  }
  const c = document.createElement('canvas');
  if (!c || typeof c.getContext !== 'function') return null;
  c.width = w;
  c.height = h;
  return c;
}

function seedFrac(seed, salt) {
  let h = Math.imul((seed | 0) ^ (salt * 374761393), 668265263);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

/**
 * Cache de chunks offscreen 512×512 px + Atlas de sprites offscreen pour les arbres (TREES).
 * Pré-rend paresseusement uniquement les chunks visibles (terrain statique, falaises 3D ROCK/MARBLE,
 * routes antiques pavées & barrages routiers) et divise les appels Canvas par 25× à 100×.
 */
export class TerrainChunkCache {
  constructor(options = {}) {
    if (typeof options.createCanvas === 'function') {
      this.createCanvas = options.createCanvas;
    } else if (
      options.createCanvas === undefined &&
      typeof document !== 'undefined' &&
      typeof document.createElement === 'function'
    ) {
      this.createCanvas = defaultCreateCanvas;
    } else {
      this.createCanvas = null;
    }

    this.chunks = new Map();
    this.simRef = null;
    this.treeAtlas = null;
    this.stats = {
      chunksBaked: 0,
      chunksDrawn: 0,
      treesDrawn: 0,
      treeVariantsBaked: 0,
    };
  }

  isAvailable() {
    return typeof this.createCanvas === 'function';
  }

  invalidate() {
    this.chunks.clear();
    this.simRef = null;
  }

  ensureTreeAtlas() {
    if (this.treeAtlas || !this.createCanvas) return this.treeAtlas;

    const atlas = { cypress: [], olive: [] };
    const atlasCam = {
      x: 0,
      y: -(TREE_ANCHOR_Y - TREE_ATLAS_H * 0.5),
      zoom: 1.0,
      viewW: TREE_ATLAS_W,
      viewH: TREE_ATLAS_H,
    };

    for (const kind of ['cypress', 'olive']) {
      const baseSeed = kind === 'cypress' ? 104729 : 224737;
      for (let v = 0; v < TREE_VARIANTS; v++) {
        const canvas = this.createCanvas(TREE_ATLAS_W, TREE_ATLAS_H);
        if (!canvas || typeof canvas.getContext !== 'function') {
          return null;
        }
        canvas.width = TREE_ATLAS_W;
        canvas.height = TREE_ATLAS_H;
        const cctx = canvas.getContext('2d');
        if (!cctx) return null;

        if (typeof cctx.clearRect === 'function') {
          cctx.clearRect(0, 0, TREE_ATLAS_W, TREE_ATLAS_H);
        }
        cctx.lineCap = 'butt';
        cctx.lineJoin = 'round';
        cctx.globalAlpha = 1;
        cctx.shadowBlur = 0;

        // Parité variée pour alterner les buissons de maquis sous les bosquets
        const rawSeed = baseSeed + v * 7919;
        const detailSeed = v % 2 === 0 ? rawSeed & ~1 : rawSeed | 1;
        const syntheticTile = {
          gx: 0,
          gy: 0,
          terrain: TERRAIN.TREES,
          treeKind: kind,
          treeCount: TREE_VARIANT_COUNTS[v % TREE_VARIANT_COUNTS.length],
          detailSeed,
        };
        drawTerrainProp(cctx, syntheticTile, atlasCam);
        atlas[kind].push(canvas);
        this.stats.treeVariantsBaked++;
      }
    }

    this.treeAtlas = atlas;
    return atlas;
  }

  getTreeSprite(treeKind, detailSeed) {
    const atlas = this.ensureTreeAtlas();
    if (!atlas) return null;
    const list = treeKind === 'cypress' ? atlas.cypress : atlas.olive;
    const idx = Math.abs(detailSeed | 0) % TREE_VARIANTS;
    return list[idx] || null;
  }

  drawTreeSprite(ctx, tile, cam) {
    const sprite = this.getTreeSprite(tile.treeKind, tile.detailSeed || 0);
    if (!sprite || typeof ctx.drawImage !== 'function') {
      drawTerrainProp(ctx, tile, cam);
      return;
    }
    const z = cam.zoom;
    const center = gridToScreen(tile.gx, tile.gy, cam);
    ctx.drawImage(
      sprite,
      center.sx - TREE_ANCHOR_X * z,
      center.sy - TREE_ANCHOR_Y * z,
      TREE_ATLAS_W * z,
      TREE_ATLAS_H * z
    );
    this.stats.treesDrawn++;
  }

  bakeChunk(sim, cx, cy, existingChunk = null) {
    const worldX0 = cx * CHUNK_SIZE;
    const worldY0 = cy * CHUNK_SIZE;
    const worldX1 = worldX0 + CHUNK_SIZE;
    const worldY1 = worldY0 + CHUNK_SIZE;

    const minWx = worldX0 - CHUNK_PAD;
    const maxWx = worldX1 + CHUNK_PAD;
    const minWy = worldY0 - CHUNK_PAD;
    const maxWy = worldY1 + CHUNK_PAD_BOTTOM;

    const minDiff = minWx / HALF_W;
    const maxDiff = maxWx / HALF_W;
    const maxSumLimit = sim.width - 1 + (sim.height - 1);
    const minSum = Math.max(0, Math.floor(minWy / HALF_H));
    const maxSum = Math.min(maxSumLimit, Math.ceil(maxWy / HALF_H));

    const canvasW = CHUNK_SIZE + CHUNK_BLEED * 2;
    const canvasH = CHUNK_SIZE + CHUNK_BLEED * 2;
    const chunkCam = {
      x: worldX0 + CHUNK_SIZE * 0.5,
      y: worldY0 + CHUNK_SIZE * 0.5,
      zoom: 1.0,
      viewW: canvasW,
      viewH: canvasH,
    };

    const treeTiles = [];
    const rockTiles = [];
    let hasAnyTile = false;

    // Vérifier d'abord si au moins une tuile intersecte ce chunk (évite d'allouer hors du losange)
    for (let sum = minSum; sum <= maxSum && !hasAnyTile; sum++) {
      const gxLow = Math.max(0, sum - (sim.height - 1), Math.ceil((sum + minDiff) * 0.5));
      const gxHigh = Math.min(sim.width - 1, sum, Math.floor((sum + maxDiff) * 0.5));
      if (gxLow <= gxHigh) hasAnyTile = true;
    }

    const key = `${cx},${cy}`;
    if (!hasAnyTile) {
      const emptyChunk = {
        key,
        cx,
        cy,
        simRef: sim,
        version: sim.mapVersion,
        empty: true,
        canvas: existingChunk ? existingChunk.canvas : null,
        ctx: existingChunk ? existingChunk.ctx : null,
        treeTiles,
      };
      this.chunks.set(key, emptyChunk);
      return emptyChunk;
    }

    let canvas = existingChunk && existingChunk.canvas ? existingChunk.canvas : null;
    let cctx = existingChunk && existingChunk.ctx ? existingChunk.ctx : null;
    if (!canvas || !cctx) {
      canvas = this.createCanvas(canvasW, canvasH);
      if (!canvas || typeof canvas.getContext !== 'function') return null;
      canvas.width = canvasW;
      canvas.height = canvasH;
      cctx = canvas.getContext('2d');
      if (!cctx) return null;
    }

    if (typeof cctx.clearRect === 'function') {
      cctx.clearRect(0, 0, canvasW, canvasH);
    }
    cctx.lineCap = 'butt';
    cctx.lineJoin = 'round';
    cctx.globalAlpha = 1;
    cctx.shadowBlur = 0;

    // Passe A : Tuiles de terrain statiques + routes antiques pavées + barrages routiers
    for (let sum = minSum; sum <= maxSum; sum++) {
      const gxLow = Math.max(0, sum - (sim.height - 1), Math.ceil((sum + minDiff) * 0.5));
      const gxHigh = Math.min(sim.width - 1, sum, Math.floor((sum + maxDiff) * 0.5));
      for (let gx = gxLow; gx <= gxHigh; gx++) {
        const gy = sum - gx;
        const tile = sim.getTile(gx, gy);
        drawTerrainTile(cctx, tile, chunkCam, 0, true);

        const road = isRoadTile(sim, gx, gy);
        if (road) {
          const mask = computeRoadMask(sim, gx, gy);
          const isEntry = gx === sim.entryTile.gx && gy === sim.entryTile.gy;
          const block = hasRoadblock(sim, gx, gy);
          drawRoadTile(cctx, gx, gy, mask, isEntry, block, chunkCam);
        } else if (!sim.getBuildingAt(gx, gy)) {
          if (tile.terrain === TERRAIN.ROCK || tile.terrain === TERRAIN.MARBLE) {
            rockTiles.push(tile);
          } else if (tile.terrain === TERRAIN.TREES) {
            const wx = (gx - gy) * HALF_W;
            const wy = (gx + gy) * HALF_H;
            if (wx >= worldX0 && wx < worldX1 && wy >= worldY0 && wy < worldY1) {
              treeTiles.push(tile);
            }
          }
        }
      }
    }

    // Passe B : Falaises & reliefs 3D ROCK et MARBLE en ordre diagonal exact (ombres propres sur l'herbe)
    if (rockTiles.length > 0) {
      cctx.lineCap = 'butt';
      cctx.lineJoin = 'round';
      for (let i = 0; i < rockTiles.length; i++) {
        drawTerrainProp(cctx, rockTiles[i], chunkCam);
      }
    }

    const baked = {
      key,
      cx,
      cy,
      simRef: sim,
      version: sim.mapVersion,
      empty: false,
      canvas,
      ctx: cctx,
      treeTiles,
    };
    this.chunks.set(key, baked);
    this.stats.chunksBaked++;
    return baked;
  }

  /**
   * Dessine uniquement les chunks visibles à l'écran (avec invalidation paresseuse par sim.mapVersion)
   * et collecte les tuiles TREES visibles dans renderItems (1 drawImage par bosquet).
   */
  drawVisibleChunks(ctx, sim, cam, renderItems) {
    if (this.simRef !== sim) {
      this.chunks.clear();
      this.simRef = sim;
    }

    const zoom = cam.zoom || 1;
    const viewW = cam.viewW || 1280;
    const viewH = cam.viewH || 720;
    const halfW = viewW * 0.5;
    const halfH = viewH * 0.5;

    const minWx = -halfW / zoom + (cam.x || 0);
    const maxWx = (viewW - halfW) / zoom + (cam.x || 0);
    const minWy = -halfH / zoom + (cam.y || 0);
    const maxWy = (viewH - halfH) / zoom + (cam.y || 0);

    const mapMinWx = -(sim.height - 1) * HALF_W - CHUNK_PAD;
    const mapMaxWx = (sim.width - 1) * HALF_W + CHUNK_PAD;
    const mapMinWy = -CHUNK_PAD;
    const mapMaxWy = (sim.width - 1 + (sim.height - 1)) * HALF_H + CHUNK_PAD;

    // Petite marge de visibilité pour inclure les arbres dont la cime dépasse du bord bas/latéral
    const treeQueryPadX = 44;
    const treeQueryPadBottom = 76;
    const minCx = Math.max(
      Math.floor(mapMinWx / CHUNK_SIZE),
      Math.floor((minWx - treeQueryPadX) / CHUNK_SIZE)
    );
    const maxCx = Math.min(
      Math.floor(mapMaxWx / CHUNK_SIZE),
      Math.floor((maxWx + treeQueryPadX) / CHUNK_SIZE)
    );
    const minCy = Math.max(
      Math.floor(mapMinWy / CHUNK_SIZE),
      Math.floor((minWy - 24) / CHUNK_SIZE)
    );
    const maxCy = Math.min(
      Math.floor(mapMaxWy / CHUNK_SIZE),
      Math.floor((maxWy + treeQueryPadBottom) / CHUNK_SIZE)
    );

    const treeMarginX = 44 * zoom + 16;
    const treeMarginTop = 28 * zoom + 16;
    const treeMarginBottom = 78 * zoom + 16;

    for (let cy = minCy; cy <= maxCy; cy++) {
      const worldY0 = cy * CHUNK_SIZE;
      const dy0 = Math.floor((worldY0 - (cam.y || 0)) * zoom + halfH);
      const dy1 = Math.floor((worldY0 + CHUNK_SIZE - (cam.y || 0)) * zoom + halfH);
      const dh = dy1 - dy0;
      const rowIntersectsView = dy1 > 0 && dy0 < viewH;

      for (let cx = minCx; cx <= maxCx; cx++) {
        const key = `${cx},${cy}`;
        let chunk = this.chunks.get(key);
        if (!chunk || chunk.simRef !== sim || chunk.version !== sim.mapVersion) {
          chunk = this.bakeChunk(sim, cx, cy, chunk);
          if (!chunk) continue;
        }
        if (chunk.empty) continue;

        const worldX0 = cx * CHUNK_SIZE;
        const dx0 = Math.floor((worldX0 - (cam.x || 0)) * zoom + halfW);
        const dx1 = Math.floor((worldX0 + CHUNK_SIZE - (cam.x || 0)) * zoom + halfW);
        const dw = dx1 - dx0;

        if (rowIntersectsView && dx1 > 0 && dx0 < viewW && dw > 0 && dh > 0 && chunk.canvas) {
          ctx.drawImage(
            chunk.canvas,
            CHUNK_BLEED,
            CHUNK_BLEED,
            CHUNK_SIZE,
            CHUNK_SIZE,
            dx0,
            dy0,
            dw,
            dh
          );
          this.stats.chunksDrawn++;
        }

        if (renderItems && chunk.treeTiles.length > 0) {
          for (let i = 0; i < chunk.treeTiles.length; i++) {
            const tile = chunk.treeTiles[i];
            const pos = gridToScreen(tile.gx, tile.gy, cam);
            if (
              pos.sx < -treeMarginX ||
              pos.sx > viewW + treeMarginX ||
              pos.sy < -treeMarginTop ||
              pos.sy > viewH + treeMarginBottom
            ) {
              continue;
            }
            renderItems.push({
              kind: 'tree',
              minX: tile.gx,
              maxX: tile.gx + 1,
              minY: tile.gy,
              maxY: tile.gy + 1,
              centerSum: tile.gx + tile.gy + 1.0,
              isoSpanCenter: tile.gx - tile.gy,
              isoSpanHalf: 1.0,
              tile,
            });
          }
        }
      }
    }
  }
}

function getCoastTiles(sim) {
  if (sim._coastTilesCache) return sim._coastTilesCache;
  const list = [];
  for (let i = 0; i < sim.tiles.length; i++) {
    const t = sim.tiles[i];
    if ((t.terrain === TERRAIN.WATER || t.terrain === TERRAIN.COAST) && t.coastMask > 0) {
      const w = gridToWorld(t.gx, t.gy);
      list.push({ tile: t, wx: w.wx, wy: w.wy });
    }
  }
  sim._coastTilesCache = list;
  return list;
}

/**
 * Passe d'animation aquatique ultra-légère (< 300 opérations Canvas par frame) :
 * - Crêtes d'écume côtières animées (batchées dans 1 seul beginPath/stroke)
 * - Houle légère et éclats solaires épars sur les tuiles WATER/COAST visibles
 */
export function drawWaterAnimations(ctx, sim, cam, animTime) {
  const z = cam.zoom || 1;
  const viewW = cam.viewW || 1280;
  const viewH = cam.viewH || 720;
  const halfW = viewW * 0.5;
  const halfH = viewH * 0.5;

  const minWx = -halfW / z + (cam.x || 0) - 40;
  const maxWx = (viewW - halfW) / z + (cam.x || 0) + 40;
  const minWy = -halfH / z + (cam.y || 0) - 24;
  const maxWy = (viewH - halfH) / z + (cam.y || 0) + 24;

  const step = z < 0.6 ? 2 : 1;

  ctx.save();
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  // 1. Écume côtière animée (batchée en 1 seul path)
  const coastTiles = getCoastTiles(sim);
  let hasFoam = false;
  const wavePulse = 0.62 + 0.16 * Math.sin(animTime * 1.8);

  const addFoamEdge = (p1, p2, center, phase) => {
    const wave = Math.sin(animTime * 1.8 + phase);
    const fDepth = 0.17 + wave * 0.065;
    const f1x = p1.sx + (center.sx - p1.sx) * fDepth;
    const f1y = p1.sy + (center.sy - p1.sy) * fDepth;
    const f2x = p2.sx + (center.sx - p2.sx) * fDepth;
    const f2y = p2.sy + (center.sy - p2.sy) * fDepth;
    const midDepth = fDepth + 0.055 + Math.cos(animTime * 1.4 + phase) * 0.025;
    const mx = (p1.sx + p2.sx) * 0.5;
    const my = (p1.sy + p2.sy) * 0.5;
    const fMidX = mx + (center.sx - mx) * midDepth;
    const fMidY = my + (center.sy - my) * midDepth;
    if (!hasFoam) {
      ctx.beginPath();
      hasFoam = true;
    }
    ctx.moveTo(f1x, f1y);
    ctx.quadraticCurveTo(fMidX, fMidY, f2x, f2y);
  };

  for (let i = 0; i < coastTiles.length; i += step) {
    const entry = coastTiles[i];
    if (entry.wx < minWx || entry.wx > maxWx || entry.wy < minWy || entry.wy > maxWy) continue;
    const tile = entry.tile;
    const cm = tile.coastMask;
    const d = getFootprintDiamond(tile.gx, tile.gy, 1, 1, cam);
    const center = gridToScreen(tile.gx, tile.gy, cam);
    const phase = tile.gx * 0.62 + tile.gy * 0.51;
    if (cm & 1) addFoamEdge(d.top, d.right, center, phase);
    if (cm & 2) addFoamEdge(d.right, d.bottom, center, phase + 1.1);
    if (cm & 4) addFoamEdge(d.bottom, d.left, center, phase + 2.2);
    if (cm & 8) addFoamEdge(d.left, d.top, center, phase + 3.3);
  }

  if (hasFoam) {
    ctx.strokeStyle = `rgba(244, 251, 255, ${wavePulse.toFixed(2)})`;
    ctx.lineWidth = Math.max(1.0, 2.0 * z);
    ctx.stroke();
  }

  // 2. Houle légère & reflets solaires scintillants sur les tuiles WATER/COAST visibles (batchés)
  if (z >= 0.42) {
    const bounds = getVisibleTileBounds(sim, cam, 1);
    const shallowWaves = [];
    const deepWaves = [];
    const glints = [];

    for (let sum = bounds.minSum; sum <= bounds.maxSum; sum += step) {
      const gxLow = Math.max(0, sum - (sim.height - 1), Math.ceil((sum + bounds.minDiff) * 0.5));
      const gxHigh = Math.min(sim.width - 1, sum, Math.floor((sum + bounds.maxDiff) * 0.5));
      for (let gx = gxLow; gx <= gxHigh; gx += step) {
        const gy = sum - gx;
        const tile = sim.getTile(gx, gy);
        if (tile.terrain !== TERRAIN.WATER && tile.terrain !== TERRAIN.COAST) continue;

        const seed = tile.detailSeed ?? (gx * 73856093) ^ (gy * 19349663);
        const wantWave = (seed & 7) === 0;
        const glintPhase = Math.sin(animTime * 2.5 + (seed % 97) * 0.37);
        const wantGlint = glintPhase > 0.86;
        if (!wantWave && !wantGlint) continue;

        const center = gridToScreen(gx, gy, cam);

        if (wantWave) {
          const wavePhase = animTime * 1.9 + gx * 0.55 + gy * 0.48;
          const waveShift = Math.sin(wavePhase) * 3.0 * z;
          const pt = { sx: center.sx + waveShift, sy: center.sy };
          if ((tile.waterDepth || 4) <= 2) shallowWaves.push(pt);
          else deepWaves.push(pt);
        }

        if (wantGlint) {
          const gxOff = (seedFrac(seed, 1) - 0.5) * 18 * z;
          const gyOff = (seedFrac(seed, 2) - 0.5) * 8 * z;
          glints.push({ sx: center.sx + gxOff, sy: center.sy + gyOff });
        }
      }
    }

    if (shallowWaves.length > 0) {
      ctx.strokeStyle = 'rgba(202, 244, 252, 0.34)';
      ctx.lineWidth = Math.max(0.7, 1.15 * z);
      ctx.beginPath();
      for (let i = 0; i < shallowWaves.length; i++) {
        const w = shallowWaves[i];
        ctx.moveTo(w.sx - 8 * z, w.sy - 0.5 * z);
        ctx.quadraticCurveTo(w.sx - 1.5 * z, w.sy - 2.6 * z, w.sx + 6.5 * z, w.sy - 0.2 * z);
      }
      ctx.stroke();
    }

    if (deepWaves.length > 0) {
      ctx.strokeStyle = 'rgba(120, 198, 236, 0.24)';
      ctx.lineWidth = Math.max(0.7, 1.15 * z);
      ctx.beginPath();
      for (let i = 0; i < deepWaves.length; i++) {
        const w = deepWaves[i];
        ctx.moveTo(w.sx - 8 * z, w.sy - 0.5 * z);
        ctx.quadraticCurveTo(w.sx - 1.5 * z, w.sy - 2.6 * z, w.sx + 6.5 * z, w.sy - 0.2 * z);
      }
      ctx.stroke();
    }

    if (glints.length > 0) {
      ctx.fillStyle = 'rgba(255, 252, 236, 0.65)';
      const gw = Math.max(1.8, 4.2 * z);
      const gh = Math.max(0.9, 1.6 * z);
      for (let i = 0; i < glints.length; i++) {
        const g = glints[i];
        ctx.fillRect(g.sx - gw * 0.5, g.sy - gh * 0.5, gw, gh);
      }
    }
  }

  ctx.restore();
}
