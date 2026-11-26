import { BUILDINGS } from '../data/buildings.js';
import { TERRAIN } from '../data/constants.js';
import { countActiveDisciplines } from '../engine/simulation.js';
import { isInBounds, isRoadTile } from '../engine/pathfinding.js';
import { getFootprintDiamond, getVisibleTileBounds } from './iso.js';
import { localToScreen } from './sprites.js';

function diamondPath(ctx, d) {
  ctx.beginPath();
  ctx.moveTo(d.top.sx, d.top.sy);
  ctx.lineTo(d.right.sx, d.right.sy);
  ctx.lineTo(d.bottom.sx, d.bottom.sy);
  ctx.lineTo(d.left.sx, d.left.sy);
  ctx.closePath();
}

function drawVerticalColumn(ctx, sx, sy, ratio, fillColor, z, label = null) {
  const maxH = 30 * z;
  const h = Math.max(4 * z, Math.min(1, ratio) * maxH);
  const w = Math.max(5, 7 * z);

  ctx.fillStyle = 'rgba(32, 24, 16, 0.55)';
  ctx.fillRect(sx - w * 0.5 - 1, sy - maxH - 1, w + 2, maxH + 2);
  ctx.fillStyle = fillColor;
  ctx.fillRect(sx - w * 0.5, sy - h, w, h);
  ctx.strokeStyle = '#faf5e8';
  ctx.lineWidth = Math.max(0.8, 1 * z);
  ctx.strokeRect(sx - w * 0.5, sy - maxH, w, maxH);

  if (label) {
    ctx.font = `700 ${Math.max(9, Math.round(10 * z))}px sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'bottom';
    ctx.fillStyle = '#2c2218';
    ctx.fillText(label, sx + 1, sy - maxH - 2);
    ctx.fillStyle = '#fffdf7';
    ctx.fillText(label, sx, sy - maxH - 3);
  }
}

export function drawOverlay(ctx, sim, cam, mode, hoverTile) {
  if (!mode || mode === 'none') return;
  const z = cam.zoom;

  if (mode === 'appeal') {
    const bounds = getVisibleTileBounds(sim, cam, 2);
    for (let sum = bounds.minSum; sum <= bounds.maxSum; sum++) {
      const gxLow = Math.max(0, sum - (sim.height - 1), Math.ceil((sum + bounds.minDiff) * 0.5));
      const gxHigh = Math.min(sim.width - 1, sum, Math.floor((sum + bounds.maxDiff) * 0.5));
      for (let gx = gxLow; gx <= gxHigh; gx++) {
        const gy = sum - gx;
        const tile = sim.getTile(gx, gy);
        if (tile.terrain === TERRAIN.WATER || tile.terrain === TERRAIN.COAST) continue;
        const val = sim.appealGrid[sim.idx(gx, gy)];
        if (Math.abs(val) < 0.05) continue;
        const d = getFootprintDiamond(gx, gy, 1, 1, cam);
        const alpha = Math.min(0.62, 0.14 + Math.abs(val) * 0.04);
        ctx.fillStyle =
          val > 0 ? `rgba(116, 178, 62, ${alpha})` : `rgba(204, 72, 48, ${alpha})`;
        diamondPath(ctx, d);
        ctx.fill();
      }
    }
    if (hoverTile && isInBounds(sim, hoverTile.gx, hoverTile.gy)) {
      const val = sim.appealGrid[sim.idx(hoverTile.gx, hoverTile.gy)];
      const d = getFootprintDiamond(hoverTile.gx, hoverTile.gy, 1, 1, cam);
      const txt = `Attrait : ${val >= 0 ? '+' : ''}${val.toFixed(1)}`;
      ctx.save();
      ctx.font = '700 12px system-ui, -apple-system, sans-serif';
      const tw = ctx.measureText(txt).width;
      const bw = tw + 16;
      const bh = 22;
      const bx = d.top.sx - bw * 0.5;
      const by = d.top.sy - 24;
      ctx.fillStyle = 'rgba(246, 239, 224, 0.96)';
      ctx.strokeStyle = '#9e7839';
      ctx.lineWidth = 1.4;
      ctx.fillRect(bx, by, bw, bh);
      ctx.strokeRect(bx, by, bw, bh);
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = val >= 0 ? '#2f5e24' : '#a83324';
      ctx.fillText(txt, d.top.sx, by + bh * 0.5 + 0.5);
      ctx.restore();
    }
    return;
  }

  if (mode === 'water') {
    // Illuminer les routes à proximité des fontaines
    const fountains = sim.buildings.filter((b) => b.type === 'fountain' && !b.ruined);
    for (const f of fountains) {
      const d = getFootprintDiamond(f.gx, f.gy, f.w, f.h, cam);
      ctx.fillStyle = 'rgba(45, 148, 214, 0.45)';
      ctx.strokeStyle = '#7ad1ff';
      ctx.lineWidth = Math.max(1.8, 2.4 * z);
      diamondPath(ctx, d);
      ctx.fill();
      ctx.stroke();

      for (let dy = -3; dy <= f.h + 2; dy++) {
        for (let dx = -3; dx <= f.w + 2; dx++) {
          const rx = f.gx + dx;
          const ry = f.gy + dy;
          if (!isRoadTile(sim, rx, ry)) continue;
          const rd = getFootprintDiamond(rx, ry, 1, 1, cam);
          ctx.fillStyle = 'rgba(62, 168, 232, 0.34)';
          diamondPath(ctx, rd);
          ctx.fill();
        }
      }
    }

    for (const b of sim.buildings) {
      if (b.type !== 'common_house' || b.ruined) continue;
      const d = getFootprintDiamond(b.gx, b.gy, b.w, b.h, cam);
      const pct = b.water / 100;
      ctx.fillStyle =
        pct >= 0.4
          ? 'rgba(46, 152, 224, 0.44)'
          : pct >= 0.2
            ? 'rgba(222, 168, 56, 0.44)'
            : 'rgba(206, 62, 44, 0.5)';
      diamondPath(ctx, d);
      ctx.fill();
      const c = localToScreen(b, 1, 1, cam);
      drawVerticalColumn(ctx, c.sx, c.sy - 8 * z, pct, '#37a4e4', z, `${Math.round(b.water)}%`);
    }
    return;
  }

  if (mode === 'maintenance') {
    for (const b of sim.buildings) {
      const def = BUILDINGS[b.type];
      const d = getFootprintDiamond(b.gx, b.gy, b.w, b.h, cam);
      if (b.type === 'maintenance_office' && !b.ruined) {
        ctx.fillStyle = 'rgba(227, 187, 98, 0.48)';
        ctx.strokeStyle = '#e3bb62';
        ctx.lineWidth = Math.max(1.8, 2.4 * z);
        diamondPath(ctx, d);
        ctx.fill();
        ctx.stroke();
        continue;
      }
      if (!def.wearable) continue;
      const risk = b.ruined ? 1 : b.damage / 100;
      const col =
        b.ruined || b.damage > 60
          ? 'rgba(208, 54, 42, 0.54)'
          : b.damage >= 25
            ? 'rgba(226, 168, 48, 0.48)'
            : 'rgba(84, 166, 78, 0.4)';
      ctx.fillStyle = col;
      diamondPath(ctx, d);
      ctx.fill();

      const c = localToScreen(b, b.w * 0.5, b.h * 0.5, cam);
      const barCol = b.damage > 60 || b.ruined ? '#d94132' : b.damage >= 25 ? '#e4a732' : '#5aa64e';
      drawVerticalColumn(ctx, c.sx, c.sy - 8 * z, risk, barCol, z, `${Math.round(b.damage)}%`);
    }
    return;
  }

  if (mode === 'culture') {
    const cultureTypes = new Set(['college', 'gymnasium', 'theater', 'infirmary']);
    for (const b of sim.buildings) {
      if (b.ruined) continue;
      const d = getFootprintDiamond(b.gx, b.gy, b.w, b.h, cam);
      if (cultureTypes.has(b.type)) {
        const isHealth = b.type === 'infirmary';
        ctx.fillStyle = isHealth ? 'rgba(45, 138, 97, 0.46)' : 'rgba(72, 92, 168, 0.46)';
        ctx.strokeStyle = isHealth ? '#59d49d' : '#9fb4ff';
        ctx.lineWidth = Math.max(1.8, 2.4 * z);
        diamondPath(ctx, d);
        ctx.fill();
        ctx.stroke();
        continue;
      }
      if (b.type === 'common_house') {
        const disc = countActiveDisciplines(b);
        const culRatio = b.culture / 100;
        const hygRatio = b.hygiene / 100;
        ctx.fillStyle =
          disc >= 2
            ? 'rgba(104, 86, 184, 0.46)'
            : disc === 1
              ? 'rgba(66, 128, 178, 0.42)'
              : 'rgba(180, 128, 86, 0.36)';
        diamondPath(ctx, d);
        ctx.fill();

        const c = localToScreen(b, 1, 1, cam);
        drawVerticalColumn(ctx, c.sx - 5 * z, c.sy - 8 * z, hygRatio, '#2ea36e', z);
        drawVerticalColumn(ctx, c.sx + 5 * z, c.sy - 8 * z, culRatio, '#6856b8', z, `${disc}★`);
      }
    }
    return;
  }

  if (mode === 'tax') {
    const monthKey = sim.getMonthKey();
    for (const b of sim.buildings) {
      if (b.ruined) continue;
      const d = getFootprintDiamond(b.gx, b.gy, b.w, b.h, cam);
      if (b.type === 'tax_office') {
        ctx.fillStyle = 'rgba(227, 187, 98, 0.48)';
        ctx.strokeStyle = '#ffdf88';
        ctx.lineWidth = Math.max(2, 2.6 * z);
        diamondPath(ctx, d);
        ctx.fill();
        ctx.stroke();
        continue;
      }
      if (b.type === 'common_house' && b.level >= 1) {
        const paid = b.lastTaxMonthKey === monthKey;
        ctx.fillStyle = paid ? 'rgba(227, 187, 98, 0.56)' : 'rgba(136, 124, 106, 0.48)';
        ctx.strokeStyle = paid ? '#ffe28c' : '#857867';
        ctx.lineWidth = Math.max(1.2, 1.6 * z);
        diamondPath(ctx, d);
        ctx.fill();
        ctx.stroke();
      }
    }
  }
}
