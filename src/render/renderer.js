import { BUILDINGS } from '../data/buildings.js';
import { TERRAIN } from '../data/constants.js';
import { computeRoadMask, hasRoadblock, isInBounds, isRoadTile } from '../engine/pathfinding.js';
import { entityPosToScreen, getFootprintDiamond, getVisibleTileBounds, gridToScreen, HALF_H, HALF_W } from './iso.js';
import { PALETTE } from './palette.js';

export { getVisibleTileBounds };
import {
  drawBuilding,
  drawRoadTile,
  drawTerrainProp,
  drawTerrainTile,
  drawWalker,
} from './sprites.js';
import { drawOverlay } from './overlays.js';
import {
  drawAegeanShips,
  drawAmbientBirds,
  drawBuildingAtmosphere,
  drawMediterraneanLighting,
} from './atmosphere.js';
import { drawWaterAnimations, TerrainChunkCache } from './terrainCache.js';

function strokeDiamond(ctx, d) {
  ctx.beginPath();
  ctx.moveTo(d.top.sx, d.top.sy);
  ctx.lineTo(d.right.sx, d.right.sy);
  ctx.lineTo(d.bottom.sx, d.bottom.sy);
  ctx.lineTo(d.left.sx, d.left.sy);
  ctx.closePath();
}

// Tampons réutilisés pour le tri topologique isométrique (zéro allocation d'adjacence/Int32Array par frame)
let _sortCap = 0;
let _sortAdj = [];
let _sortIndeg = null;
let _sortReady = null;

function ensureSortBuffers(n) {
  if (_sortCap < n) {
    const nextCap = Math.max(n, _sortCap * 2, 128);
    while (_sortAdj.length < nextCap) _sortAdj.push([]);
    _sortIndeg = new Int32Array(nextCap);
    _sortReady = new Int32Array(nextCap);
    _sortCap = nextCap;
  }
  for (let i = 0; i < n; i++) {
    _sortAdj[i].length = 0;
    _sortIndeg[i] = 0;
  }
}

function compareIsoItems(a, b) {
  const dc = a.centerSum - b.centerSum;
  if (dc > 1e-4 || dc < -1e-4) return dc;
  if (a.maxY !== b.maxY) return a.maxY - b.maxY;
  return a.maxX - b.maxX;
}

/**
 * B7 : Tri topologique isométrique exact par boîtes englobantes (minX..maxX, minY..maxY).
 * Garantit qu'aucun bâtiment 1x1/2x2/3x3, prop ou promeneur ne s'écrase mutuellement.
 */
export function sortIsometricItems(items) {
  const n = items.length;
  if (n <= 1) return items;

  // Pré-tri déterministe par centerSum puis maxY, maxX
  items.sort(compareIsoItems);

  ensureSortBuffers(n);
  const adj = _sortAdj;
  const indeg = _sortIndeg;
  const ready = _sortReady;
  const eps = 1e-4;

  // Graphe de précédence locale uniquement pour les paires proches sur l'axe iso X (gx - gy)
  for (let i = 0; i < n; i++) {
    const a = items[i];
    const aCenter = a.centerSum;
    const aSpanC = a.isoSpanCenter;
    const aSpanH = a.isoSpanHalf;
    const aMinX = a.minX;
    const aMaxX = a.maxX;
    const aMinY = a.minY;
    const aMaxY = a.maxY;

    for (let j = i + 1; j < n; j++) {
      const b = items[j];
      // C3 : Élagage étendu à 10.5 pour supporter parfaitement les Sanctuaires 4×4
      if (b.centerSum - aCenter > 10.5) break;
      // Élagage horizontal écran (diff = gx - gy)
      const dSpan = aSpanC - b.isoSpanCenter;
      const limit = aSpanH + b.isoSpanHalf + 0.5;
      if (dSpan > limit || dSpan < -limit) {
        continue;
      }

      const aBehindB =
        (aMaxX <= b.minX + eps || aMaxY <= b.minY + eps) &&
        !(b.maxX <= aMinX + eps || b.maxY <= aMinY + eps);
      const bBehindA =
        (b.maxX <= aMinX + eps || b.maxY <= aMinY + eps) &&
        !(aMaxX <= b.minX + eps || aMaxY <= b.minY + eps);

      if (aBehindB && !bBehindA) {
        adj[i].push(j);
        indeg[j]++;
      } else if (bBehindA && !aBehindB) {
        adj[j].push(i);
        indeg[i]++;
      }
    }
  }

  let head = 0;
  let tail = 0;
  for (let i = 0; i < n; i++) {
    if (indeg[i] === 0) ready[tail++] = i;
  }

  const ordered = new Array(n);
  let outLen = 0;
  while (head < tail) {
    const u = ready[head++];
    ordered[outLen++] = items[u];
    const edges = adj[u];
    for (let k = 0; k < edges.length; k++) {
      const v = edges[k];
      if (--indeg[v] === 0) ready[tail++] = v;
    }
  }

  // Fallback si cycle dégénéré (promeneurs se croisant au même pixel)
  if (outLen < n) {
    const placed = new Set();
    for (let i = 0; i < outLen; i++) placed.add(ordered[i]);
    for (let i = 0; i < n; i++) {
      if (!placed.has(items[i])) ordered[outLen++] = items[i];
    }
  }
  return ordered;
}

export class GameRenderer {
  constructor(canvas, options = {}) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d', { alpha: false });
    this.dpr = 1;
    this.width = 1;
    this.height = 1;
    this._bgGrad = null;
    this._bgGradH = -1;
    this._renderItems = [];
    this.terrainCache = new TerrainChunkCache({
      createCanvas: options.createCanvas,
    });
  }

  invalidateTerrainCache() {
    if (this.terrainCache) this.terrainCache.invalidate();
  }

  resize() {
    const rect = this.canvas.getBoundingClientRect();
    this.dpr = Math.min(window.devicePixelRatio || 1, 1.5);
    this.width = Math.max(1, Math.floor(rect.width));
    this.height = Math.max(1, Math.floor(rect.height));
    const targetW = Math.floor(this.width * this.dpr);
    const targetH = Math.floor(this.height * this.dpr);
    if (this.canvas.width !== targetW || this.canvas.height !== targetH) {
      this.canvas.width = targetW;
      this.canvas.height = targetH;
    }
    this.ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
  }

  render(sim, cam, uiState, animTime) {
    // Évite un reflow DOM synchrone à 60 FPS : resize() est déjà piloté par ResizeObserver + window.resize
    if ((this.width <= 1 || this.height <= 1) && typeof this.canvas.getBoundingClientRect === 'function') {
      const rect = this.canvas.getBoundingClientRect();
      if (rect.width > 1 && rect.height > 1) {
        this.resize();
      }
    }
    const ctx = this.ctx;
    cam.viewW = this.width;
    cam.viewH = this.height;

    // F1 : Normalisation stricte de l'état Canvas à chaque frame
    ctx.lineCap = 'butt';
    ctx.lineJoin = 'round';
    ctx.globalAlpha = 1;
    ctx.shadowBlur = 0;

    if (!this._bgGrad || this._bgGradH !== this.height) {
      const bgGrad = ctx.createLinearGradient(0, 0, 0, this.height);
      bgGrad.addColorStop(0, '#1e72a8');
      bgGrad.addColorStop(0.55, '#145382');
      bgGrad.addColorStop(1, '#0e3e66');
      this._bgGrad = bgGrad;
      this._bgGradH = this.height;
    }
    ctx.fillStyle = this._bgGrad;
    ctx.fillRect(0, 0, this.width, this.height);

    const renderItems = this._renderItems;
    renderItems.length = 0;
    const useChunkCache =
      this.terrainCache &&
      this.terrainCache.isAvailable() &&
      typeof ctx.drawImage === 'function';

    if (useChunkCache) {
      // Passe 1 (optimisée) : Chunks offscreen 512×512 (terrain + routes + reliefs 3D ROCK/MARBLE)
      this.terrainCache.drawVisibleChunks(ctx, sim, cam, renderItems);
      // Passe 1a : Animation aquatique légère (écume côtière + houle/reflets épars)
      drawWaterAnimations(ctx, sim, cam, animTime);
    } else {
      // Fallback headless direct sans canvas offscreen
      const bounds = getVisibleTileBounds(sim, cam, 2);

      for (let sum = bounds.minSum; sum <= bounds.maxSum; sum++) {
        const gxLow = Math.max(0, sum - (sim.height - 1), Math.ceil((sum + bounds.minDiff) * 0.5));
        const gxHigh = Math.min(sim.width - 1, sum, Math.floor((sum + bounds.maxDiff) * 0.5));
        for (let gx = gxLow; gx <= gxHigh; gx++) {
          const gy = sum - gx;
          const tile = sim.getTile(gx, gy);
          drawTerrainTile(ctx, tile, cam, animTime, false, sim);

          if (isRoadTile(sim, gx, gy)) {
            const mask = computeRoadMask(sim, gx, gy);
            const isEntry = gx === sim.entryTile.gx && gy === sim.entryTile.gy;
            const block = hasRoadblock(sim, gx, gy);
            drawRoadTile(ctx, gx, gy, mask, isEntry, block, cam);
          } else if (
            !sim.getBuildingAt(gx, gy) &&
            (tile.terrain === TERRAIN.ROCK ||
              tile.terrain === TERRAIN.MARBLE ||
              tile.terrain === TERRAIN.TREES)
          ) {
            renderItems.push({
              kind: 'prop',
              minX: gx,
              maxX: gx + 1,
              minY: gy,
              maxY: gy + 1,
              centerSum: gx + gy + 1.0,
              isoSpanCenter: gx - gy,
              isoSpanHalf: 1.0,
              tile,
            });
          }
        }
      }
    }

    // Passe 1b : Trirèmes & voiliers grecs sur la Mer Égée
    drawAegeanShips(ctx, sim, cam, animTime);

    const zoom = cam.zoom || 1;
    const camX = cam.x || 0;
    const camY = cam.y || 0;
    const halfViewW = this.width * 0.5;
    const halfViewH = this.height * 0.5;

    const bMarginX = 160 * zoom + 48;
    const bMarginTop = 180 * zoom + 48;
    const bMarginBottom = 140 * zoom + 48;
    const buildings = sim.buildings;

    for (let i = 0; i < buildings.length; i++) {
      const b = buildings[i];
      const cx = b.gx + b.w * 0.5;
      const cy = b.gy + b.h * 0.5;
      const gxP = cx - 0.5;
      const gyP = cy - 0.5;
      const sx = ((gxP - gyP) * HALF_W - camX) * zoom + halfViewW;
      const sy = ((gxP + gyP) * HALF_H - camY) * zoom + halfViewH;
      if (
        sx < -bMarginX ||
        sx > this.width + bMarginX ||
        sy < -bMarginTop ||
        sy > this.height + bMarginBottom
      ) {
        continue;
      }
      renderItems.push({
        kind: 'building',
        minX: b.gx,
        maxX: b.gx + b.w,
        minY: b.gy,
        maxY: b.gy + b.h,
        centerSum: cx + cy,
        isoSpanCenter: cx - cy,
        isoSpanHalf: (b.w + b.h) * 0.5,
        building: b,
      });
    }

    const wMargin = 56 * zoom + 24;
    const walkers = sim.walkers;
    for (let i = 0; i < walkers.length; i++) {
      const w = walkers[i];
      const gxP = w.wx - 0.5;
      const gyP = w.wy - 0.5;
      const sx = ((gxP - gyP) * HALF_W - camX) * zoom + halfViewW;
      const sy = ((gxP + gyP) * HALF_H - camY) * zoom + halfViewH;
      if (
        sx < -wMargin ||
        sx > this.width + wMargin ||
        sy < -wMargin ||
        sy > this.height + wMargin
      ) {
        continue;
      }
      renderItems.push({
        kind: 'walker',
        minX: w.wx - 0.14,
        maxX: w.wx + 0.14,
        minY: w.wy - 0.14,
        maxY: w.wy + 0.14,
        centerSum: w.wx + w.wy,
        isoSpanCenter: w.wx - w.wy,
        isoSpanHalf: 0.45,
        walker: w,
      });
    }

    const sorted = sortIsometricItems(renderItems);

    const selectedBuildingId =
      uiState.selection && uiState.selection.kind === 'building'
        ? uiState.selection.id
        : null;
    const selectedWalkerId =
      uiState.selection && uiState.selection.kind === 'walker'
        ? uiState.selection.id
        : null;

    if (selectedBuildingId) {
      const selB = sim.getBuildingById(selectedBuildingId);
      if (selB) {
        const d = getFootprintDiamond(selB.gx, selB.gy, selB.w, selB.h, cam);
        ctx.fillStyle = 'rgba(227, 187, 98, 0.28)';
        strokeDiamond(ctx, d);
        ctx.fill();
        ctx.strokeStyle = PALETTE.selectStroke;
        ctx.lineWidth = Math.max(2, 2.8 * zoom);
        ctx.stroke();
      }
    }

    for (let i = 0; i < sorted.length; i++) {
      const item = sorted[i];
      if (item.kind === 'tree') {
        this.terrainCache.drawTreeSprite(ctx, item.tile, cam);
      } else if (item.kind === 'prop') {
        drawTerrainProp(ctx, item.tile, cam, sim);
      } else if (item.kind === 'building') {
        if (useChunkCache) {
          this.terrainCache.drawBuildingSprite(ctx, item.building, cam, animTime, sim);
        } else {
          drawBuilding(ctx, item.building, cam, animTime, sim);
        }
      } else if (item.kind === 'walker') {
        drawWalker(ctx, item.walker, cam, animTime, item.walker.id === selectedWalkerId);
      }
    }

    // Passe 2b : Fumées légères, particules sacrées, oiseaux & lumière chaude méditerranéenne
    drawBuildingAtmosphere(ctx, sorted, cam, animTime);
    drawAmbientBirds(ctx, sim, cam, animTime);
    drawMediterraneanLighting(ctx, cam, animTime, this.width, this.height);

    // Passe 3 : Filtres visuels (Overlays)
    if (uiState.overlayMode && uiState.overlayMode !== 'none') {
      drawOverlay(ctx, sim, cam, uiState.overlayMode, uiState.hoverTile);
    }

    // Passe 4 : Fantômes de construction & prévisualisations
    this.drawBuildOverlays(ctx, sim, cam, uiState);

    // Passe 5 : Textes flottants
    this.drawFloatingTexts(ctx, sim, cam);
  }

  drawBuildOverlays(ctx, sim, cam, uiState) {
    const tool = uiState.activeTool;
    const hover = uiState.hoverTile;
    if (!hover || !isInBounds(sim, hover.gx, hover.gy)) return;

    if (tool === 'select') {
      const d = getFootprintDiamond(hover.gx, hover.gy, 1, 1, cam);
      ctx.strokeStyle = 'rgba(255, 248, 226, 0.6)';
      ctx.lineWidth = Math.max(1, 1.4 * cam.zoom);
      strokeDiamond(ctx, d);
      ctx.stroke();
      return;
    }

    if (tool === 'demolish') {
      const isEntry = hover.gx === sim.entryTile.gx && hover.gy === sim.entryTile.gy;
      const b = sim.getBuildingAt(hover.gx, hover.gy);
      const gx = b ? b.gx : hover.gx;
      const gy = b ? b.gy : hover.gy;
      const w = b ? b.w : 1;
      const h = b ? b.h : 1;
      const d = getFootprintDiamond(gx, gy, w, h, cam);
      ctx.fillStyle = isEntry ? 'rgba(130,130,130,0.4)' : PALETTE.invalidFill;
      ctx.strokeStyle = isEntry ? '#666' : PALETTE.invalidStroke;
      ctx.lineWidth = Math.max(1.8, 2.2 * cam.zoom);
      strokeDiamond(ctx, d);
      ctx.fill();
      ctx.stroke();

      if (isEntry) {
        this.drawTooltipPill(ctx, d.top.sx, d.top.sy - 14, 'Route royale protégée', false);
      }
      return;
    }

    if (tool === 'road' && Array.isArray(uiState.roadPreview) && uiState.roadPreview.length > 0) {
      let validCount = 0;
      for (const cell of uiState.roadPreview) {
        const check = sim.canPlaceBuilding('road', cell.gx, cell.gy, { ignoreFunds: true });
        if (check.ok) validCount++;
        const affordable = validCount * BUILDINGS.road.cost <= sim.drachmae;
        const ok = check.ok && affordable;
        const d = getFootprintDiamond(cell.gx, cell.gy, 1, 1, cam);
        ctx.fillStyle = ok ? PALETTE.validFill : PALETTE.invalidFill;
        ctx.strokeStyle = ok ? PALETTE.validStroke : PALETTE.invalidStroke;
        ctx.lineWidth = Math.max(1.4, 2 * cam.zoom);
        strokeDiamond(ctx, d);
        ctx.fill();
        ctx.stroke();
      }
      const last = uiState.roadPreview[uiState.roadPreview.length - 1];
      const pos = gridToScreen(last.gx, last.gy, cam);
      const totalCost = validCount * BUILDINGS.road.cost;
      const okCost = totalCost <= sim.drachmae;
      this.drawTooltipPill(
        ctx,
        pos.sx,
        pos.sy - 24,
        `${validCount} route(s) · ${totalCost} Dr`,
        okCost
      );
      return;
    }

    const def = BUILDINGS[tool];
    if (!def) return;

    if (def.appealRadius > 0 && def.appeal > 0) {
      const r = def.appealRadius;
      const minX = Math.max(0, hover.gx - r);
      const maxX = Math.min(sim.width - 1, hover.gx + def.w - 1 + r);
      const minY = Math.max(0, hover.gy - r);
      const maxY = Math.min(sim.height - 1, hover.gy + def.h - 1 + r);
      ctx.fillStyle = PALETTE.appealFill;
      ctx.strokeStyle = PALETTE.appealStroke;
      ctx.lineWidth = Math.max(0.7, 1 * cam.zoom);
      for (let y = minY; y <= maxY; y++) {
        for (let x = minX; x <= maxX; x++) {
          const dx = x < hover.gx ? hover.gx - x : x > hover.gx + def.w - 1 ? x - (hover.gx + def.w - 1) : 0;
          const dy = y < hover.gy ? hover.gy - y : y > hover.gy + def.h - 1 ? y - (hover.gy + def.h - 1) : 0;
          if (Math.hypot(dx, dy) > r) continue;
          const td = getFootprintDiamond(x, y, 1, 1, cam);
          strokeDiamond(ctx, td);
          ctx.fill();
        }
      }
    }

    const check = sim.canPlaceBuilding(tool, hover.gx, hover.gy);
    const d = getFootprintDiamond(hover.gx, hover.gy, def.w, def.h, cam);
    ctx.fillStyle = check.ok ? PALETTE.validFill : PALETTE.invalidFill;
    ctx.strokeStyle = check.ok ? PALETTE.validStroke : PALETTE.invalidStroke;
    ctx.lineWidth = Math.max(1.8, 2.4 * cam.zoom);
    strokeDiamond(ctx, d);
    ctx.fill();
    ctx.stroke();

    const label = check.ok ? `${def.name} · ${def.cost} Dr` : check.reason;
    this.drawTooltipPill(ctx, d.top.sx, d.top.sy - 16, label, check.ok);
  }

  drawTooltipPill(ctx, x, y, text, ok) {
    ctx.save();
    ctx.font = '600 12px system-ui, -apple-system, sans-serif';
    const padX = 9;
    const textW = ctx.measureText(text).width;
    const boxW = textW + padX * 2;
    const boxH = 24;
    const bx = Math.max(8, Math.min(this.width - boxW - 8, x - boxW * 0.5));
    const by = Math.max(8, y - boxH * 0.5);

    ctx.fillStyle = ok ? 'rgba(244, 236, 218, 0.96)' : 'rgba(180, 52, 38, 0.94)';
    ctx.strokeStyle = ok ? '#9e7839' : '#f4d3cc';
    ctx.lineWidth = 1.4;
    const r = 6;
    ctx.beginPath();
    ctx.moveTo(bx + r, by);
    ctx.lineTo(bx + boxW - r, by);
    ctx.quadraticCurveTo(bx + boxW, by, bx + boxW, by + r);
    ctx.lineTo(bx + boxW, by + boxH - r);
    ctx.quadraticCurveTo(bx + boxW, by + boxH, bx + boxW - r, by + boxH);
    ctx.lineTo(bx + r, by + boxH);
    ctx.quadraticCurveTo(bx, by + boxH, bx, by + boxH - r);
    ctx.lineTo(bx, by + r);
    ctx.quadraticCurveTo(bx, by, bx + r, by);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = ok ? '#2c2218' : '#ffffff';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(text, bx + boxW * 0.5, by + boxH * 0.5 + 0.5);
    ctx.restore();
  }

  drawFloatingTexts(ctx, sim, cam) {
    if (sim.floatingTexts.length === 0) return;
    ctx.save();
    ctx.font = '700 13px "Palatino Linotype", Georgia, serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';

    for (const ft of sim.floatingTexts) {
      const progress = ft.age / ft.duration;
      const alpha = progress < 0.7 ? 1 : Math.max(0, 1 - (progress - 0.7) / 0.3);
      const pos = entityPosToScreen(ft.wx, ft.wy, cam);
      const y = pos.sy - (20 + progress * 34) * cam.zoom;

      ctx.globalAlpha = alpha;
      ctx.lineWidth = 3.2;
      ctx.strokeStyle = 'rgba(250, 245, 232, 0.92)';
      ctx.strokeText(ft.text, pos.sx, y);
      ctx.fillStyle = ft.color;
      ctx.fillText(ft.text, pos.sx, y);
    }
    ctx.restore();
  }
}
