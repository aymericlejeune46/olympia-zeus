import { TERRAIN } from '../data/constants.js';
import { computeRoadMask, hasRoadblock, isRoadTile } from '../engine/pathfinding.js';
import { gridToWorld, HALF_H, HALF_W } from './iso.js';
import { drawRoadTile, drawTerrainProp, drawTerrainTile, drawWildGameHerd } from './sprites.js';
import { drawBuilding, drawBuildingOverlays, getStaticBuildingCacheKey } from './buildingSprites.js';

export const CHUNK_SIZE = 512;
export const CHUNK_BLEED = 2;
export const CHUNK_PAD = 48;
export const MAX_CACHED_CHUNKS = 160;
const CHUNK_PAD_BOTTOM = 64;

export const TREE_ATLAS_W = 118;
export const TREE_ATLAS_H = 138;
export const TREE_ANCHOR_X = 59;
export const TREE_ANCHOR_Y = 98;
export const TREE_ATLAS_SCALE = 2;
export const TREE_VARIANTS = 6;

const BUILDING_SPRITE_SCALE = 2;
const TREE_VARIANT_COUNTS = [3, 4, 4, 5, 3, 5];

function chunkKey(cx, cy) {
  return (cx + 1024) * 2048 + (cy + 1024);
}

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

function isChunkAffectedByChanges(chunk, sim) {
  if (chunk.simRef !== sim) return true;
  if (chunk.version === sim.mapVersion) return false;
  const fullVer = sim._fullInvalidationVersion || 0;
  const changes = sim._terrainChanges;
  if (!Array.isArray(changes) || fullVer > chunk.version) return true;

  const worldX0 = chunk.cx * CHUNK_SIZE - CHUNK_PAD;
  const worldX1 = chunk.cx * CHUNK_SIZE + CHUNK_SIZE + CHUNK_PAD;
  const worldY0 = chunk.cy * CHUNK_SIZE - CHUNK_PAD;
  const worldY1 = chunk.cy * CHUNK_SIZE + CHUNK_SIZE + CHUNK_PAD_BOTTOM;

  for (let i = changes.length - 1; i >= 0; i--) {
    const ch = changes[i];
    if (ch.version <= chunk.version) break;
    const cMinWx = (ch.minGx - ch.maxGy) * HALF_W;
    const cMaxWx = (ch.maxGx - ch.minGy) * HALF_W;
    const cMinWy = (ch.minGx + ch.minGy) * HALF_H;
    const cMaxWy = (ch.maxGx + ch.maxGy) * HALF_H;
    if (cMaxWx >= worldX0 && cMinWx <= worldX1 && cMaxWy >= worldY0 && cMinWy <= worldY1) {
      return true;
    }
  }
  return false;
}

/**
 * Cache de chunks offscreen 512×512 px + Atlas de sprites offscreen pour les arbres (TREES)
 * et bâtiments statiques. Pré-rend paresseusement uniquement les chunks visibles avec
 * invalidation géographique ciblée (1–2 chunks par route posée au lieu de tout le viewport).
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
    this.buildingSprites = new Map();
    this.stats = {
      chunksBaked: 0,
      chunksDrawn: 0,
      treesDrawn: 0,
      treeVariantsBaked: 0,
      buildingSpritesBaked: 0,
      buildingSpritesDrawn: 0,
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
    const pixW = TREE_ATLAS_W * TREE_ATLAS_SCALE;
    const pixH = TREE_ATLAS_H * TREE_ATLAS_SCALE;
    const atlasCam = {
      x: 0,
      y: -(TREE_ANCHOR_Y - TREE_ATLAS_H * 0.5),
      zoom: TREE_ATLAS_SCALE,
      viewW: pixW,
      viewH: pixH,
    };

    for (const kind of ['cypress', 'olive']) {
      const baseSeed = kind === 'cypress' ? 104729 : 224737;
      for (let v = 0; v < TREE_VARIANTS; v++) {
        const canvas = this.createCanvas(pixW, pixH);
        if (!canvas || typeof canvas.getContext !== 'function') {
          return null;
        }
        canvas.width = pixW;
        canvas.height = pixH;
        const cctx = canvas.getContext('2d');
        if (!cctx) return null;

        if (typeof cctx.clearRect === 'function') {
          cctx.clearRect(0, 0, pixW, pixH);
        }
        cctx.lineCap = 'butt';
        cctx.lineJoin = 'round';
        cctx.globalAlpha = 1;
        cctx.shadowBlur = 0;

        // Parité variée pour alterner maquis, pierres et sous-bois sous les bosquets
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
    const z = cam.zoom || 1;
    const wx = (tile.gx - tile.gy) * HALF_W;
    const wy = (tile.gx + tile.gy) * HALF_H;
    const sx = (wx - (cam.x || 0)) * z + (cam.viewW || 0) * 0.5;
    const sy = (wy - (cam.y || 0)) * z + (cam.viewH || 0) * 0.5;
    ctx.drawImage(
      sprite,
      sx - TREE_ANCHOR_X * z,
      sy - TREE_ANCHOR_Y * z,
      TREE_ATLAS_W * z,
      TREE_ATLAS_H * z
    );
    this.stats.treesDrawn++;
  }

  getOrBakeBuildingSprite(b, key) {
    const existing = this.buildingSprites.get(key);
    if (existing !== undefined) return existing;
    if (!this.createCanvas) return null;

    const w = b.w;
    const h = b.h;
    const halfSpanW = (w + h) * 16;
    const halfSpanH = (w + h) * 8;
    const leftPad = halfSpanW + 16;
    const rightPad = halfSpanW + 32;
    const topPad = halfSpanH + 40;
    const bottomPad = halfSpanH + 20;

    const logW = leftPad + rightPad;
    const logH = topPad + bottomPad;
    const pixW = logW * BUILDING_SPRITE_SCALE;
    const pixH = logH * BUILDING_SPRITE_SCALE;

    const canvas = this.createCanvas(pixW, pixH);
    if (!canvas || typeof canvas.getContext !== 'function') {
      this.buildingSprites.set(key, null);
      return null;
    }
    canvas.width = pixW;
    canvas.height = pixH;
    const cctx = canvas.getContext('2d');
    if (!cctx) {
      this.buildingSprites.set(key, null);
      return null;
    }

    if (typeof cctx.clearRect === 'function') {
      cctx.clearRect(0, 0, pixW, pixH);
    }
    cctx.lineCap = 'butt';
    cctx.lineJoin = 'round';
    cctx.globalAlpha = 1;
    cctx.shadowBlur = 0;

    // Centre géométrique du bâtiment synthétique posé en (0, 0) :
    // localToScreen(b, w*0.5, h*0.5) = gridToWorld((w-1)*0.5, (h-1)*0.5)
    const centerWx = (w - h) * 0.5 * HALF_W;
    const centerWy = (w + h - 2) * 0.5 * HALF_H;
    const spriteCam = {
      x: centerWx - (leftPad - logW * 0.5),
      y: centerWy - (topPad - logH * 0.5),
      zoom: BUILDING_SPRITE_SCALE,
      viewW: pixW,
      viewH: pixH,
    };

    const synthetic = {
      id: 1,
      type: b.type,
      gx: 0,
      gy: 0,
      w,
      h,
      level: b.level || 0,
      ruined: Boolean(b.ruined),
      damage: 0,
      blessedTimer: 0,
      workersNeeded: 0,
      workersAssigned: 0,
      hasRoadAccess: true,
    };

    drawBuilding(cctx, synthetic, spriteCam, 0, null);

    const entry = {
      canvas,
      anchorX: leftPad,
      anchorY: topPad,
      logW,
      logH,
    };
    this.buildingSprites.set(key, entry);
    this.stats.buildingSpritesBaked++;
    return entry;
  }

  drawBuildingSprite(ctx, b, cam, animTime, sim) {
    const key = getStaticBuildingCacheKey(b);
    if (key && this.createCanvas && typeof ctx.drawImage === 'function') {
      const sprite = this.getOrBakeBuildingSprite(b, key);
      if (sprite) {
        const z = cam.zoom || 1;
        const cx = b.gx + (b.w - 1) * 0.5;
        const cy = b.gy + (b.h - 1) * 0.5;
        const wx = (cx - cy) * HALF_W;
        const wy = (cx + cy) * HALF_H;
        const sx = (wx - (cam.x || 0)) * z + (cam.viewW || 0) * 0.5;
        const sy = (wy - (cam.y || 0)) * z + (cam.viewH || 0) * 0.5;
        ctx.drawImage(
          sprite.canvas,
          sx - sprite.anchorX * z,
          sy - sprite.anchorY * z,
          sprite.logW * z,
          sprite.logH * z
        );
        this.stats.buildingSpritesDrawn++;
        drawBuildingOverlays(ctx, b, cam, animTime, sim, { sx, sy });
        return;
      }
    }
    drawBuilding(ctx, b, cam, animTime, sim);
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
    const gameTiles = [];
    let hasAnyTile = false;

    // Vérifier d'abord si au moins une tuile intersecte ce chunk (évite d'allouer hors du losange)
    for (let sum = minSum; sum <= maxSum && !hasAnyTile; sum++) {
      const gxLow = Math.max(0, sum - (sim.height - 1), Math.ceil((sum + minDiff) * 0.5));
      const gxHigh = Math.min(sim.width - 1, sum, Math.floor((sum + maxDiff) * 0.5));
      if (gxLow <= gxHigh) hasAnyTile = true;
    }

    const key = chunkKey(cx, cy);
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
        drawTerrainTile(cctx, tile, chunkCam, 0, true, sim);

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
              treeTiles.push({
                kind: 'tree',
                minX: tile.gx,
                maxX: tile.gx + 1,
                minY: tile.gy,
                maxY: tile.gy + 1,
                centerSum: tile.gx + tile.gy + 1.0,
                isoSpanCenter: tile.gx - tile.gy,
                isoSpanHalf: 1.0,
                tile,
                wx,
                wy,
              });
            }
          }
          if (tile.hasGame) {
            gameTiles.push(tile);
          }
        }
      }
    }

    // Passe B : Falaises & massifs 3D ROCK et MARBLE fusionnés en ordre diagonal exact
    if (rockTiles.length > 0) {
      cctx.lineCap = 'butt';
      cctx.lineJoin = 'round';
      for (let i = 0; i < rockTiles.length; i++) {
        drawTerrainProp(cctx, rockTiles[i], chunkCam, sim);
      }
    }

    // Passe C : Hardes de gibier sauvage (tile.hasGame)
    if (gameTiles.length > 0) {
      for (let i = 0; i < gameTiles.length; i++) {
        drawWildGameHerd(cctx, gameTiles[i], chunkCam);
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
    this.chunks.delete(key);
    this.chunks.set(key, baked);
    this._evictLruChunks();
    this.stats.chunksBaked++;
    return baked;
  }

  _evictLruChunks() {
    while (this.chunks.size > MAX_CACHED_CHUNKS) {
      const oldestKey = this.chunks.keys().next().value;
      const oldest = this.chunks.get(oldestKey);
      this.chunks.delete(oldestKey);
      if (oldest && oldest.canvas) {
        oldest.canvas.width = 0;
        oldest.canvas.height = 0;
        oldest.canvas = null;
        oldest.ctx = null;
      }
    }
  }

  /**
   * Dessine uniquement les chunks visibles à l'écran (avec invalidation géographique ciblée)
   * et collecte les tuiles TREES visibles dans renderItems (1 drawImage par bosquet).
   */
  drawVisibleChunks(ctx, sim, cam, renderItems) {
    if (this.simRef !== sim) {
      this.chunks.clear();
      this.simRef = sim;
    }

    const zoom = cam.zoom || 1;
    const camX = cam.x || 0;
    const camY = cam.y || 0;
    const viewW = cam.viewW || 1280;
    const viewH = cam.viewH || 720;
    const halfW = viewW * 0.5;
    const halfH = viewH * 0.5;

    const minWx = -halfW / zoom + camX;
    const maxWx = (viewW - halfW) / zoom + camX;
    const minWy = -halfH / zoom + camY;
    const maxWy = (viewH - halfH) / zoom + camY;

    const mapMinWx = -(sim.height - 1) * HALF_W - CHUNK_PAD;
    const mapMaxWx = (sim.width - 1) * HALF_W + CHUNK_PAD;
    const mapMinWy = -CHUNK_PAD;
    const mapMaxWy = (sim.width - 1 + (sim.height - 1)) * HALF_H + CHUNK_PAD;

    // Marge de visibilité étendue pour les grands cyprès & pins parasols
    const treeQueryPadX = 64;
    const treeQueryPadBottom = 104;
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
      Math.floor((minWy - 36) / CHUNK_SIZE)
    );
    const maxCy = Math.min(
      Math.floor(mapMaxWy / CHUNK_SIZE),
      Math.floor((maxWy + treeQueryPadBottom) / CHUNK_SIZE)
    );

    const treeMarginX = 64 * zoom + 20;
    const treeMarginTop = 44 * zoom + 20;
    const treeMarginBottom = 106 * zoom + 20;

    const isIncremental = this.chunks.size >= 4 && typeof document !== 'undefined';
    let bakesThisFrame = 0;
    const MAX_BAKES_PER_FRAME = 14;
    const bakeStartMs = isIncremental && typeof performance !== 'undefined' ? performance.now() : 0;

    for (let cy = minCy; cy <= maxCy; cy++) {
      const worldY0 = cy * CHUNK_SIZE;
      const dy0 = Math.floor((worldY0 - camY) * zoom + halfH);
      const dy1 = Math.floor((worldY0 + CHUNK_SIZE - camY) * zoom + halfH);
      const dh = dy1 - dy0 + 1;
      const rowIntersectsView = dy1 > 0 && dy0 < viewH;

      for (let cx = minCx; cx <= maxCx; cx++) {
        const key = chunkKey(cx, cy);
        let chunk = this.chunks.get(key);
        if (!chunk) {
          if (
            isIncremental &&
            bakesThisFrame >= 2 &&
            (bakesThisFrame >= MAX_BAKES_PER_FRAME ||
              (bakeStartMs > 0 && performance.now() - bakeStartMs >= 10))
          ) {
            continue;
          }
          chunk = this.bakeChunk(sim, cx, cy, null);
          bakesThisFrame++;
          if (!chunk) continue;
        } else {
          // Rafraîchit la position LRU (Map préserve l'ordre d'insertion)
          this.chunks.delete(key);
          this.chunks.set(key, chunk);
          if (chunk.version !== sim.mapVersion || chunk.simRef !== sim) {
            if (isChunkAffectedByChanges(chunk, sim)) {
              chunk = this.bakeChunk(sim, cx, cy, chunk);
              bakesThisFrame++;
              if (!chunk) continue;
            } else {
              chunk.version = sim.mapVersion;
            }
          }
        }
        if (chunk.empty) continue;

        const worldX0 = cx * CHUNK_SIZE;
        const dx0 = Math.floor((worldX0 - camX) * zoom + halfW);
        const dx1 = Math.floor((worldX0 + CHUNK_SIZE - camX) * zoom + halfW);
        const dw = dx1 - dx0 + 1;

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
          const trees = chunk.treeTiles;
          for (let i = 0; i < trees.length; i++) {
            const item = trees[i];
            const sx = (item.wx - camX) * zoom + halfW;
            const sy = (item.wy - camY) * zoom + halfH;
            if (
              sx < -treeMarginX ||
              sx > viewW + treeMarginX ||
              sy < -treeMarginTop ||
              sy > viewH + treeMarginBottom
            ) {
              continue;
            }
            renderItems.push(item);
          }
        }
      }
    }
  }
}

function getCoastBuckets(sim) {
  if (sim._coastBucketsCache) return sim._coastBucketsCache;
  const buckets = new Map();
  const tiles = sim.tiles;
  for (let i = 0; i < tiles.length; i++) {
    const t = tiles[i];
    if ((t.terrain === TERRAIN.WATER || t.terrain === TERRAIN.COAST) && t.coastMask > 0) {
      const wx = (t.gx - t.gy) * HALF_W;
      const wy = (t.gx + t.gy) * HALF_H;
      const key = chunkKey(Math.floor(wx / CHUNK_SIZE), Math.floor(wy / CHUNK_SIZE));
      let arr = buckets.get(key);
      if (!arr) {
        arr = [];
        buckets.set(key, arr);
      }
      arr.push({
        gx: t.gx,
        gy: t.gy,
        wx,
        wy,
        coastMask: t.coastMask,
        phase: t.gx * 0.62 + t.gy * 0.51,
      });
    }
  }
  sim._coastBucketsCache = buckets;
  return buckets;
}

function getWaterAnimBuckets(sim) {
  if (sim._waterAnimBucketsCache) return sim._waterAnimBucketsCache;
  const buckets = new Map();
  const tiles = sim.tiles;
  for (let i = 0; i < tiles.length; i++) {
    const t = tiles[i];
    if (t.terrain !== TERRAIN.WATER && t.terrain !== TERRAIN.COAST) continue;
    const gx = t.gx;
    const gy = t.gy;
    const wx = (gx - gy) * HALF_W;
    const wy = (gx + gy) * HALF_H;
    const seed = t.detailSeed ?? ((gx * 73856093) ^ (gy * 19349663));
    const key = chunkKey(Math.floor(wx / CHUNK_SIZE), Math.floor(wy / CHUNK_SIZE));
    let arr = buckets.get(key);
    if (!arr) {
      arr = [];
      buckets.set(key, arr);
    }
    arr.push({
      gx,
      gy,
      wx,
      wy,
      isShallow: (t.waterDepth || 4) <= 2,
      isWave: (seed & 7) === 0,
      wavePhaseOff: gx * 0.55 + gy * 0.48,
      glintPhaseOff: (seed % 97) * 0.37,
      glintOffX: (seedFrac(seed, 1) - 0.5) * 18,
      glintOffY: (seedFrac(seed, 2) - 0.5) * 8,
      coarseKeep: (gx & 1) === 0 && ((gx + gy) & 1) === 0,
    });
  }
  sim._waterAnimBucketsCache = buckets;
  return buckets;
}

function getFishTiles(sim) {
  if (sim._fishTilesCache) return sim._fishTilesCache;
  const list = [];
  const tiles = sim.tiles;
  for (let i = 0; i < tiles.length; i++) {
    const t = tiles[i];
    if (!t.hasFish || (t.terrain !== TERRAIN.WATER && t.terrain !== TERRAIN.COAST)) continue;
    const gx = t.gx;
    const gy = t.gy;
    list.push({
      gx,
      gy,
      wx: (gx - gy) * HALF_W,
      wy: (gx + gy) * HALF_H,
      phase: gx * 1.13 + gy * 0.87,
    });
  }
  sim._fishTilesCache = list;
  return list;
}

// Tampons numériques réutilisés à chaque frame (zéro allocation d'objets {sx, sy})
const _secondaryFoam = [];
const _shallowWaves = [];
const _deepWaves = [];
const _glints = [];

/**
 * Passe d'animation aquatique ultra-légère (< 300 opérations Canvas par frame, zéro allocation) :
 * - Crêtes d'écume côtières animées (batchées dans 1 seul beginPath/stroke)
 * - Houle légère et éclats solaires épars sur les tuiles WATER/COAST visibles
 */
export function drawWaterAnimations(ctx, sim, cam, animTime) {
  const z = cam.zoom || 1;
  const camX = cam.x || 0;
  const camY = cam.y || 0;
  const viewW = cam.viewW || 1280;
  const viewH = cam.viewH || 720;
  const halfW = viewW * 0.5;
  const halfH = viewH * 0.5;

  const minWx = -halfW / z + camX - 40;
  const maxWx = (viewW - halfW) / z + camX + 40;
  const minWy = -halfH / z + camY - 24;
  const maxWy = (viewH - halfH) / z + camY + 24;

  const step = z < 0.6 ? 2 : 1;
  const halfTileW = HALF_W * z;
  const halfTileH = HALF_H * z;

  ctx.save();
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  const minCx = Math.floor(minWx / CHUNK_SIZE);
  const maxCx = Math.floor(maxWx / CHUNK_SIZE);
  const minCy = Math.floor(minWy / CHUNK_SIZE);
  const maxCy = Math.floor(maxWy / CHUNK_SIZE);

  // 1. Écume côtière animée (crête principale + seconde ride d'écume, batchées, filtrées par chunk)
  const coastBuckets = getCoastBuckets(sim);
  let hasFoam = false;
  _secondaryFoam.length = 0;
  const wavePulse = 0.64 + 0.18 * Math.sin(animTime * 1.8);
  const drawSecondary = z >= 0.6;

  const addFoamEdge = (p1x, p1y, p2x, p2y, csx, csy, phase, trim1, trim2) => {
    const wave = Math.sin(animTime * 1.8 + phase);
    const fDepth = 0.16 + wave * 0.065;
    const tStart = trim1 ? 0.24 : 0.0;
    const tEnd = trim2 ? 0.76 : 1.0;
    const dx = p2x - p1x;
    const dy = p2y - p1y;
    const e1x = p1x + dx * tStart;
    const e1y = p1y + dy * tStart;
    const e2x = p1x + dx * tEnd;
    const e2y = p1y + dy * tEnd;
    const f1x = e1x + (csx - e1x) * fDepth;
    const f1y = e1y + (csy - e1y) * fDepth;
    const f2x = e2x + (csx - e2x) * fDepth;
    const f2y = e2y + (csy - e2y) * fDepth;
    const midDepth = fDepth + 0.075 + Math.cos(animTime * 1.4 + phase) * 0.03;
    const mx = (e1x + e2x) * 0.5;
    const my = (e1y + e2y) * 0.5;
    const fMidX = mx + (csx - mx) * midDepth;
    const fMidY = my + (csy - my) * midDepth;
    if (!hasFoam) {
      ctx.beginPath();
      hasFoam = true;
    }
    ctx.moveTo(f1x, f1y);
    ctx.quadraticCurveTo(fMidX, fMidY, f2x, f2y);

    if (drawSecondary) {
      const sDepth = fDepth + 0.18;
      _secondaryFoam.push(
        e1x + (csx - e1x) * sDepth,
        e1y + (csy - e1y) * sDepth,
        mx + (csx - mx) * (sDepth + 0.045),
        my + (csy - my) * (sDepth + 0.045),
        e2x + (csx - e2x) * sDepth,
        e2y + (csy - e2y) * sDepth
      );
    }
  };

  for (let cy = minCy; cy <= maxCy; cy++) {
    for (let cx = minCx; cx <= maxCx; cx++) {
      const coastTiles = coastBuckets.get(chunkKey(cx, cy));
      if (!coastTiles) continue;
      for (let i = 0; i < coastTiles.length; i += step) {
        const entry = coastTiles[i];
        if (entry.wx < minWx || entry.wx > maxWx || entry.wy < minWy || entry.wy > maxWy) continue;
        const cm = entry.coastMask;
        const csx = (entry.wx - camX) * z + halfW;
        const csy = (entry.wy - camY) * z + halfH;
        const topY = csy - halfTileH;
        const botY = csy + halfTileH;
        const rightX = csx + halfTileW;
        const leftX = csx - halfTileW;
        const phase = entry.phase;

        if (cm & 1) addFoamEdge(csx, topY, rightX, csy, csx, csy, phase, (cm & 8) !== 0, (cm & 2) !== 0);
        if (cm & 2) addFoamEdge(rightX, csy, csx, botY, csx, csy, phase + 1.1, (cm & 1) !== 0, (cm & 4) !== 0);
        if (cm & 4) addFoamEdge(csx, botY, leftX, csy, csx, csy, phase + 2.2, (cm & 2) !== 0, (cm & 8) !== 0);
        if (cm & 8) addFoamEdge(leftX, csy, csx, topY, csx, csy, phase + 3.3, (cm & 4) !== 0, (cm & 1) !== 0);
      }
    }
  }

  if (hasFoam) {
    ctx.strokeStyle = `rgba(248, 253, 255, ${wavePulse.toFixed(2)})`;
    ctx.lineWidth = Math.max(1.0, 2.1 * z);
    ctx.stroke();
  }

  if (_secondaryFoam.length > 0) {
    ctx.strokeStyle = `rgba(218, 248, 255, ${(wavePulse * 0.48).toFixed(2)})`;
    ctx.lineWidth = Math.max(0.7, 1.15 * z);
    ctx.beginPath();
    for (let i = 0; i < _secondaryFoam.length; i += 6) {
      ctx.moveTo(_secondaryFoam[i], _secondaryFoam[i + 1]);
      ctx.quadraticCurveTo(
        _secondaryFoam[i + 2],
        _secondaryFoam[i + 3],
        _secondaryFoam[i + 4],
        _secondaryFoam[i + 5]
      );
    }
    ctx.stroke();
  }

  // 2. Houle légère & reflets solaires scintillants sur les tuiles WATER/COAST visibles (filtrés par chunk)
  if (z >= 0.42) {
    const waterBuckets = getWaterAnimBuckets(sim);
    _shallowWaves.length = 0;
    _deepWaves.length = 0;
    _glints.length = 0;

    const coarse = step === 2;
    const allowGlints = z >= 0.55;
    const tWave = animTime * 1.9;
    const tGlint = animTime * 2.5;

    for (let cy = minCy; cy <= maxCy; cy++) {
      for (let cx = minCx; cx <= maxCx; cx++) {
        const waterTiles = waterBuckets.get(chunkKey(cx, cy));
        if (!waterTiles) continue;
        for (let i = 0; i < waterTiles.length; i++) {
          const wt = waterTiles[i];
          if (coarse && !wt.coarseKeep) continue;
          if (wt.wx < minWx || wt.wx > maxWx || wt.wy < minWy || wt.wy > maxWy) continue;

          const wantGlint = allowGlints && Math.sin(tGlint + wt.glintPhaseOff) > 0.86;
          if (!wt.isWave && !wantGlint) continue;

          const csx = (wt.wx - camX) * z + halfW;
          const csy = (wt.wy - camY) * z + halfH;

          if (wt.isWave) {
            const waveShift = Math.sin(tWave + wt.wavePhaseOff) * 3.0 * z;
            if (wt.isShallow) {
              _shallowWaves.push(csx + waveShift, csy);
            } else {
              _deepWaves.push(csx + waveShift, csy);
            }
          }

          if (wantGlint) {
            _glints.push(csx + wt.glintOffX * z, csy + wt.glintOffY * z);
          }
        }
      }
    }

    if (_shallowWaves.length > 0) {
      ctx.strokeStyle = 'rgba(202, 244, 252, 0.34)';
      ctx.lineWidth = Math.max(0.7, 1.15 * z);
      ctx.beginPath();
      for (let i = 0; i < _shallowWaves.length; i += 2) {
        const sx = _shallowWaves[i];
        const sy = _shallowWaves[i + 1];
        ctx.moveTo(sx - 8 * z, sy - 0.5 * z);
        ctx.quadraticCurveTo(sx - 1.5 * z, sy - 2.6 * z, sx + 6.5 * z, sy - 0.2 * z);
      }
      ctx.stroke();
    }

    if (_deepWaves.length > 0) {
      ctx.strokeStyle = 'rgba(120, 198, 236, 0.24)';
      ctx.lineWidth = Math.max(0.7, 1.15 * z);
      ctx.beginPath();
      for (let i = 0; i < _deepWaves.length; i += 2) {
        const sx = _deepWaves[i];
        const sy = _deepWaves[i + 1];
        ctx.moveTo(sx - 8 * z, sy - 0.5 * z);
        ctx.quadraticCurveTo(sx - 1.5 * z, sy - 2.6 * z, sx + 6.5 * z, sy - 0.2 * z);
      }
      ctx.stroke();
    }

    if (_glints.length > 0) {
      ctx.strokeStyle = 'rgba(235, 250, 255, 0.36)';
      ctx.lineWidth = Math.max(0.75, 1.25 * z);
      ctx.beginPath();
      for (let i = 0; i < _glints.length; i += 2) {
        const sx = _glints[i];
        const sy = _glints[i + 1];
        ctx.moveTo(sx - 4.8 * z, sy + 0.3 * z);
        ctx.quadraticCurveTo(sx, sy - 1.3 * z, sx + 4.8 * z, sy + 0.2 * z);
      }
      ctx.stroke();
    }
  }

  // 3. Bancs de poissons animés (tile.hasFish) : silhouettes bleu-argent & rides concentriques
  if (z >= 0.35) {
    const fishTiles = getFishTiles(sim);
    for (let i = 0; i < fishTiles.length; i++) {
      const ft = fishTiles[i];
      if (ft.wx < minWx || ft.wx > maxWx || ft.wy < minWy || ft.wy > maxWy) continue;
      const csx = (ft.wx - camX) * z + halfW;
      const csy = (ft.wy - camY) * z + halfH;
      const ph = animTime * 2.1 + ft.phase;

      // Rides concentriques douces
      const rPulse = (ph * 0.45) % 1;
      ctx.strokeStyle = `rgba(220, 248, 255, ${((1 - rPulse) * 0.48).toFixed(2)})`;
      ctx.lineWidth = Math.max(0.7, 1.05 * z);
      ctx.beginPath();
      ctx.ellipse(csx, csy, (5.5 + rPulse * 9.5) * z, (2.6 + rPulse * 4.5) * z, 0, 0, Math.PI * 2);
      ctx.stroke();

      // 3 silhouettes de poissons tournoyant sous la surface
      for (let f = 0; f < 3; f++) {
        const ang = ph * 0.85 + f * 2.094;
        const fx = csx + Math.cos(ang) * 7.8 * z;
        const fy = csy + Math.sin(ang) * 3.6 * z;
        const dir = -Math.sin(ang) >= 0 ? 1 : -1;
        ctx.fillStyle = f === 0 ? 'rgba(18, 66, 86, 0.72)' : 'rgba(26, 84, 102, 0.62)';
        ctx.beginPath();
        ctx.ellipse(fx, fy, 3.0 * z, 1.15 * z, dir * 0.12, 0, Math.PI * 2);
        ctx.fill();
        // Queue
        ctx.beginPath();
        ctx.moveTo(fx - dir * 2.6 * z, fy);
        ctx.lineTo(fx - dir * 4.4 * z, fy - 1.1 * z);
        ctx.lineTo(fx - dir * 4.4 * z, fy + 1.1 * z);
        ctx.closePath();
        ctx.fill();
      }

      // Petit poisson argenté sautant périodiquement hors de l'eau
      const jumpCycle = (ph * 0.38) % 1;
      if (jumpCycle < 0.28) {
        const jt = jumpCycle / 0.28;
        const jx = csx + (jt - 0.5) * 8.5 * z;
        const jy = csy - Math.sin(jt * Math.PI) * 6.5 * z;
        ctx.fillStyle = '#dceef6';
        ctx.beginPath();
        ctx.ellipse(jx, jy, 2.3 * z, 0.9 * z, (jt - 0.5) * 0.9, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }

  ctx.restore();
}
