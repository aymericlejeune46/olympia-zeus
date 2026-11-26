import { BUILDINGS } from '../data/buildings.js';
import { TERRAIN } from '../data/constants.js';
import { isRoadTile } from '../engine/pathfinding.js';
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
  [TERRAIN.WATER]: '#145382',
  [TERRAIN.COAST]: '#38a6c4',
  [TERRAIN.SAND]: '#ebd59d',
  [TERRAIN.GRASS]: '#a3be5d',
  [TERRAIN.FERTILE]: '#5f8f32',
  [TERRAIN.ROCK]: '#bfb49e',
  [TERRAIN.MARBLE]: '#f5f1e7',
  [TERRAIN.TREES]: '#466f3c',
};

const WATER_DEPTH_MINI_COLORS = ['#145382', '#46b6c9', '#2a8fc2', '#1e72a8', '#145382'];

export class MinimapRenderer {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.width = canvas.width;
    this.height = canvas.height;
    this.cachedVersion = -1;
    this.cacheCanvas = null;
    this.cacheCtx = null;

    // C4 : Canvas tampon hors-écran pour mettre en cache les 1296 tuiles
    if (typeof document !== 'undefined' && typeof document.createElement === 'function') {
      const off = document.createElement('canvas');
      off.width = this.width;
      off.height = this.height;
      if (off && typeof off.getContext === 'function') {
        this.cacheCanvas = off;
        this.cacheCtx = off.getContext('2d');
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

  drawTerrainAndBuildings(ctx, sim) {
    const w = this.width;
    const h = this.height;

    ctx.fillStyle = '#12466e';
    ctx.fillRect(0, 0, w, h);

    const span = sim.width + sim.height;
    const usableW = w - 12;
    const usableH = h - 16;
    const dotW = Math.max(1.5, (usableW / span) * 1.55);
    const dotH = Math.max(1.1, (usableH / span) * 1.55);

    for (let gy = 0; gy < sim.height; gy++) {
      for (let gx = 0; gx < sim.width; gx++) {
        const tile = sim.getTile(gx, gy);
        let color =
          tile.terrain === TERRAIN.WATER || tile.terrain === TERRAIN.COAST
            ? WATER_DEPTH_MINI_COLORS[tile.waterDepth || 4] || '#145382'
            : TERRAIN_MINIMAP_COLORS[tile.terrain] || '#a3be5d';

        if (isRoadTile(sim, gx, gy)) {
          color = '#e6dcc6';
        } else {
          const b = sim.getBuildingAt(gx, gy);
          if (b) {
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
          }
        }

        const p = gridToMinimap(gx, gy, sim, w, h);
        ctx.fillStyle = color;
        ctx.fillRect(p.mx - dotW * 0.5, p.my - dotH * 0.5, dotW, dotH);
      }
    }

    this.traceMapDiamond(ctx, sim, w, h);
    ctx.strokeStyle = 'rgba(217, 188, 122, 0.8)';
    ctx.lineWidth = 1.2;
    ctx.stroke();
  }

  render(sim, cam) {
    const ctx = this.ctx;
    const w = this.width;
    const h = this.height;

    if (this.cacheCtx && typeof ctx.drawImage === 'function') {
      if (this.cachedVersion !== sim.mapVersion) {
        this.drawTerrainAndBuildings(this.cacheCtx, sim);
        this.cachedVersion = sim.mapVersion;
      }
      ctx.drawImage(this.cacheCanvas, 0, 0);
    } else {
      this.drawTerrainAndBuildings(ctx, sim);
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
