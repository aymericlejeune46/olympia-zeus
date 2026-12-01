import { BUILDINGS } from '../data/buildings.js';
import { TERRAIN } from '../data/constants.js';
import { gridToWorld, HALF_H, HALF_W, screenToWorldIso } from './iso.js';

export function gridToMinimap(gx, gy, sim, width, height) {
  const cx = width * 0.5;
  const padY = 8;
  const usableH = height - padY * 2;
  const usableW = width - 12;
  const span = sim.width + sim.height;
  const mx = cx + ((gx - gy) / span) * usableW;
  const my = padY + ((gx + gy) / span) * usableH;
  return { mx, my };
}

export function minimapToWorld(mx, my, sim, width, height) {
  const cx = width * 0.5;
  const padY = 8;
  const usableH = height - padY * 2;
  const usableW = width - 12;
  const span = sim.width + sim.height;

  const u = ((mx - cx) / usableW) * span;
  const v = ((my - padY) / usableH) * span;
  const gx = Math.max(0, Math.min(sim.width - 1, (u + v) * 0.5));
  const gy = Math.max(0, Math.min(sim.height - 1, (v - u) * 0.5));
  return gridToWorld(gx, gy);
}

const TERRAIN_MINIMAP_COLORS = {
  [TERRAIN.WATER]: '#134e7c',
  [TERRAIN.COAST]: '#46b8c9',
  [TERRAIN.SAND]: '#ebd59d',
  [TERRAIN.GRASS]: '#9eb35d',
  [TERRAIN.FERTILE]: '#6c923c',
  [TERRAIN.ROCK]: '#bfb49e',
  [TERRAIN.MARBLE]: '#f7f4ec',
  [TERRAIN.TREES]: '#386035',
};

const WATER_DEPTH_MINI_COLORS = ['#134e7c', '#4ec2cf', '#2b93c4', '#1d71a8', '#134e7c'];

export class MinimapRenderer {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d', { alpha: false });
    this.width = canvas.width;
    this.height = canvas.height;
    this.cachedVersion = -1;
    this.cachedSimRef = null;
    this.cacheCanvas = null;
    this.cacheCtx = null;
    this.baseCanvas = null;
    this.baseCtx = null;
    this.baseSimRef = null;
    this.baseTerrainVersion = -1;
    this._lastRenderKey = '';

    // C4 : Canvas tampons hors-écran (terrain statique + couche composite routes/bâtiments)
    if (typeof document !== 'undefined' && typeof document.createElement === 'function') {
      const off = document.createElement('canvas');
      off.width = this.width;
      off.height = this.height;
      if (off && typeof off.getContext === 'function') {
        this.cacheCanvas = off;
        this.cacheCtx = off.getContext('2d');
      }
      const baseOff = document.createElement('canvas');
      baseOff.width = this.width;
      baseOff.height = this.height;
      if (baseOff && typeof baseOff.getContext === 'function') {
        this.baseCanvas = baseOff;
        this.baseCtx = baseOff.getContext('2d');
      }
    }
  }

  traceMapDiamond(ctx, sim, w, h) {
    const top = gridToMinimap(0, 0, sim, w, h);
    const right = gridToMinimap(sim.width - 1, 0, sim, w, h);
    const bottom = gridToMinimap(sim.width - 1, sim.height - 1, sim, w, h);
    const left = gridToMinimap(0, sim.height - 1, sim, w, h);

    ctx.beginPath();
    ctx.moveTo(top.mx, top.my);
    ctx.lineTo(right.mx, right.my);
    ctx.lineTo(bottom.mx, bottom.my);
    ctx.lineTo(left.mx, left.my);
    ctx.closePath();
  }

  drawTerrainBase(ctx, sim) {
    const w = this.width;
    const h = this.height;
    ctx.fillStyle = '#12466e';
    ctx.fillRect(0, 0, w, h);

    const sw = sim.width;
    const sh = sim.height;
    const span = sw + sh;
    const cx = w * 0.5;
    const padY = 8;
    const usableW = w - 12;
    const usableH = h - 16;
    const scaleX = usableW / span;
    const scaleY = usableH / span;
    const dotW = Math.max(1.5, scaleX * 1.55);
    const dotH = Math.max(1.1, scaleY * 1.55);
    const halfDotW = dotW * 0.5;
    const halfDotH = dotH * 0.5;

    const tiles = sim.tiles;
    let lastColor = '';

    for (let gy = 0; gy < sh; gy++) {
      const rowOff = gy * sw;
      for (let gx = 0; gx < sw; gx++) {
        const tile = tiles[rowOff + gx];
        const color =
          tile.terrain === TERRAIN.WATER || tile.terrain === TERRAIN.COAST
            ? WATER_DEPTH_MINI_COLORS[tile.waterDepth || 4] || '#145382'
            : TERRAIN_MINIMAP_COLORS[tile.terrain] || '#a3be5d';
        if (color !== lastColor) {
          ctx.fillStyle = color;
          lastColor = color;
        }
        const mx = cx + (gx - gy) * scaleX - halfDotW;
        const my = padY + (gx + gy) * scaleY - halfDotH;
        ctx.fillRect(mx, my, dotW, dotH);
      }
    }
  }

  drawDynamicOverlay(ctx, sim) {
    const w = this.width;
    const h = this.height;
    const sw = sim.width;
    const sh = sim.height;
    const span = sw + sh;
    const cx = w * 0.5;
    const padY = 8;
    const scaleX = (w - 12) / span;
    const scaleY = (h - 16) / span;
    const dotW = Math.max(1.5, scaleX * 1.55);
    const dotH = Math.max(1.1, scaleY * 1.55);
    const halfDotW = dotW * 0.5;
    const halfDotH = dotH * 0.5;

    // 1. Routes (parcours parcimonieux de sim.roadIndices au lieu de 25 600 cases sur 160×160)
    ctx.fillStyle = '#e6dcc6';
    if (sim.roadIndices && sim.roadIndices.size !== undefined) {
      for (const idx of sim.roadIndices) {
        const gy = (idx / sw) | 0;
        const gx = idx - gy * sw;
        const mx = cx + (gx - gy) * scaleX - halfDotW;
        const my = padY + (gx + gy) * scaleY - halfDotH;
        ctx.fillRect(mx, my, dotW, dotH);
      }
    } else {
      const roads = sim.roads;
      for (let gy = 0; gy < sh; gy++) {
        const rowOff = gy * sw;
        for (let gx = 0; gx < sw; gx++) {
          if (roads[rowOff + gx] === 1) {
            const mx = cx + (gx - gy) * scaleX - halfDotW;
            const my = padY + (gx + gy) * scaleY - halfDotH;
            ctx.fillRect(mx, my, dotW, dotH);
          }
        }
      }
    }

    // 2. Bâtiments (uniquement la liste sim.buildings, pas les 6400 tuiles)
    const buildings = sim.buildings;
    let lastColor = '#e6dcc6';
    for (let i = 0; i < buildings.length; i++) {
      const b = buildings[i];
      let color;
      if (b.ruined) {
        color = '#6e6459';
      } else {
        const def = BUILDINGS[b.type];
        if (def.isSanctuary) color = '#f2ca52';
        else if (def.isTradingPost) color = '#b4482c';
        else if (def.category === 'housing') color = '#c85c38';
        else if (def.category === 'food' || def.category === 'industry') color = '#d6a438';
        else if (def.category === 'services') color = '#247bb5';
        else color = '#5e52a8';
      }
      if (color !== lastColor) {
        ctx.fillStyle = color;
        lastColor = color;
      }
      for (let dy = 0; dy < b.h; dy++) {
        const gy = b.gy + dy;
        for (let dx = 0; dx < b.w; dx++) {
          const gx = b.gx + dx;
          const mx = cx + (gx - gy) * scaleX - halfDotW;
          const my = padY + (gx + gy) * scaleY - halfDotH;
          ctx.fillRect(mx, my, dotW, dotH);
        }
      }
    }

    this.traceMapDiamond(ctx, sim, w, h);
    ctx.strokeStyle = 'rgba(217, 188, 122, 0.8)';
    ctx.lineWidth = 1.2;
    ctx.stroke();
  }

  drawTerrainAndBuildings(ctx, sim) {
    if (this.baseCtx && typeof ctx.drawImage === 'function') {
      const terrainVer = sim._terrainBaseVersion || 0;
      if (this.baseSimRef !== sim || this.baseTerrainVersion !== terrainVer) {
        this.drawTerrainBase(this.baseCtx, sim);
        this.baseSimRef = sim;
        this.baseTerrainVersion = terrainVer;
      }
      ctx.drawImage(this.baseCanvas, 0, 0);
      this.drawDynamicOverlay(ctx, sim);
    } else {
      this.drawTerrainBase(ctx, sim);
      this.drawDynamicOverlay(ctx, sim);
    }
  }

  render(sim, cam) {
    const ctx = this.ctx;
    const w = this.width;
    const h = this.height;

    // Évite les redessins inutiles quand ni la carte ni la caméra n'ont bougé
    const renderKey = cam
      ? `${sim.mapVersion}|${Math.round(cam.x || 0)}|${Math.round(cam.y || 0)}|${Math.round((cam.zoom || 1) * 100)}|${cam.viewW || 0}|${cam.viewH || 0}`
      : `${sim.mapVersion}`;
    if (this.cachedSimRef === sim && this._lastRenderKey === renderKey) {
      return;
    }
    this._lastRenderKey = renderKey;

    if (this.cacheCtx && typeof ctx.drawImage === 'function') {
      if (this.cachedSimRef !== sim || this.cachedVersion !== sim.mapVersion) {
        this.drawTerrainAndBuildings(this.cacheCtx, sim);
        this.cachedVersion = sim.mapVersion;
        this.cachedSimRef = sim;
      }
      ctx.drawImage(this.cacheCanvas, 0, 0);
    } else {
      this.drawTerrainAndBuildings(ctx, sim);
      this.cachedSimRef = sim;
      this.cachedVersion = sim.mapVersion;
    }

    // C4 : Cadre viewport clipsé proprement dans le losange de la carte
    if (cam && cam.viewW > 0 && cam.viewH > 0) {
      const tl = screenToWorldIso(0, 0, cam);
      const br = screenToWorldIso(cam.viewW, cam.viewH, cam);

      const worldToMini = (wx, wy) => {
        const fx = (wx / HALF_W + wy / HALF_H) * 0.5;
        const fy = (wy / HALF_H - wx / HALF_W) * 0.5;
        return gridToMinimap(fx, fy, sim, w, h);
      };

      const p1 = worldToMini(tl.wx, tl.wy);
      const p2 = worldToMini(br.wx, tl.wy);
      const p3 = worldToMini(br.wx, br.wy);
      const p4 = worldToMini(tl.wx, br.wy);

      ctx.save();
      if (typeof ctx.clip === 'function') {
        this.traceMapDiamond(ctx, sim, w, h);
        ctx.clip();
      }
      ctx.strokeStyle = '#fff9e6';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.moveTo(p1.mx, p1.my);
      ctx.lineTo(p2.mx, p2.my);
      ctx.lineTo(p3.mx, p3.my);
      ctx.lineTo(p4.mx, p4.my);
      ctx.closePath();
      ctx.stroke();
      ctx.restore();
    }
  }
}
