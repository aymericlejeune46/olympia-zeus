import { TERRAIN } from '../data/constants.js';
import { entityPosToScreen, gridToScreen, worldIsoToScreen } from './iso.js';
import { PALETTE } from './palette.js';
import { localToScreen } from './arch.js';

function isNavigableWater(sim, gx, gy) {
  const ix = Math.round(gx);
  const iy = Math.round(gy);
  if (ix < 0 || iy < 0 || ix >= sim.width || iy >= sim.height) return false;
  const t = sim.getTile(ix, iy);
  return t && (t.terrain === TERRAIN.WATER || t.terrain === TERRAIN.COAST);
}

function isRouteAllWater(sim, cx, cy, rx, ry) {
  for (let i = 0; i < 24; i++) {
    const ang = (i / 24) * Math.PI * 2;
    const gx = cx + Math.cos(ang) * rx;
    const gy = cy + Math.sin(ang) * ry;
    if (!isNavigableWater(sim, gx, gy)) return false;
  }
  return true;
}

/**
 * Calcule et met en cache 3 à 4 routes maritimes déterministes strictement sur l'eau
 * (ne coupe jamais un îlot ni la péninsule).
 */
export function getAegeanShipRoutes(sim) {
  if (sim._shipRoutes) return sim._shipRoutes;

  const candidates = [
    { cx: 14, cy: 72, rx: 5.5, ry: 2.6, speed: 0.11, phase: 0.4, kind: 'merchant', dir: 1 },
    { cx: 40, cy: 69, rx: 5.0, ry: 2.8, speed: 0.13, phase: 2.1, kind: 'trireme', dir: -1 },
    { cx: 70, cy: 73, rx: 4.5, ry: 2.5, speed: 0.10, phase: 4.0, kind: 'merchant', dir: 1 },
    { cx: 68, cy: 52, rx: 3.4, ry: 2.6, speed: 0.12, phase: 5.2, kind: 'trireme', dir: 1 },
  ];

  const routes = [];
  for (const c of candidates) {
    // Cherche la plus grande ellipse 100 % sur l'eau autour du point candidat
    let placed = false;
    for (const scale of [1.0, 0.78, 0.56, 0.35]) {
      const rx = c.rx * scale;
      const ry = c.ry * scale;
      if (isRouteAllWater(sim, c.cx, c.cy, rx, ry)) {
        routes.push({ ...c, rx, ry });
        placed = true;
        break;
      }
    }
    if (!placed) {
      // Recherche locale d'une tuile WATER profonde
      for (let gy = sim.height - 4; gy >= Math.floor(sim.height * 0.65); gy -= 2) {
        let found = false;
        for (let gx = Math.max(2, c.cx - 8); gx <= Math.min(sim.width - 3, c.cx + 8); gx += 2) {
          if (isRouteAllWater(sim, gx, gy, 2.2, 1.6)) {
            routes.push({ ...c, cx: gx, cy: gy, rx: 2.2, ry: 1.6 });
            found = true;
            break;
          }
        }
        if (found) break;
      }
    }
  }

  sim._shipRoutes = routes;
  return routes;
}

export function getShipPositionAt(route, animTime) {
  const ang = animTime * route.speed * route.dir + route.phase;
  const gx = route.cx + Math.cos(ang) * route.rx;
  const gy = route.cy + Math.sin(ang) * route.ry;
  const dgx = -Math.sin(ang) * route.rx * route.dir;
  const dgy = Math.cos(ang) * route.ry * route.dir;
  return { gx, gy, dgx, dgy };
}

/**
 * 1. Trirèmes & Voiliers grecs naviguant paisiblement sur la Mer Égée avec sillage d'écume.
 */
export function drawAegeanShips(ctx, sim, cam, animTime) {
  const routes = getAegeanShipRoutes(sim);
  if (routes.length === 0) return;

  const z = cam.zoom;
  const viewW = cam.viewW || 1280;
  const viewH = cam.viewH || 720;
  const margin = 64 * z + 24;

  ctx.save();
  for (let i = 0; i < routes.length; i++) {
    const r = routes[i];
    const { gx, gy, dgx, dgy } = getShipPositionAt(r, animTime);
    const pos = gridToScreen(gx, gy, cam);
    if (pos.sx < -margin || pos.sx > viewW + margin || pos.sy < -margin || pos.sy > viewH + margin) {
      continue;
    }

    // Direction écran isométrique
    const screenDx = (dgx - dgy) * 32;
    const facing = screenDx >= 0 ? 1 : -1;
    const bob = Math.sin(animTime * 2.2 + r.phase) * 1.1 * z;
    const sx = pos.sx;
    const sy = pos.sy + bob;

    // Sillage d'écume en V derrière la poupe
    const wakePulse = 0.65 + 0.35 * Math.sin(animTime * 4.5 + i);
    ctx.strokeStyle = `rgba(238, 250, 255, ${(0.52 * wakePulse).toFixed(2)})`;
    ctx.lineWidth = Math.max(0.8, 1.3 * z);
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(sx - facing * 8 * z, sy + 1 * z);
    ctx.lineTo(sx - facing * 22 * z, sy - 3.5 * z);
    ctx.moveTo(sx - facing * 8 * z, sy + 2 * z);
    ctx.lineTo(sx - facing * 21 * z, sy + 6.0 * z);
    ctx.stroke();

    // Ombre douce sur l'eau
    ctx.fillStyle = 'rgba(12, 42, 68, 0.28)';
    ctx.beginPath();
    ctx.ellipse(sx + 1.5 * z, sy + 3.2 * z, 11 * z, 3.6 * z, 0, 0, Math.PI * 2);
    ctx.fill();

    if (r.kind === 'trireme') {
      // Coque élancée en cèdre + éperon de bronze
      ctx.fillStyle = '#5c371d';
      ctx.beginPath();
      ctx.moveTo(sx - facing * 12 * z, sy - 2 * z);
      ctx.lineTo(sx + facing * 13 * z, sy - 1.5 * z);
      ctx.lineTo(sx + facing * 9 * z, sy + 3.2 * z);
      ctx.lineTo(sx - facing * 9 * z, sy + 3.2 * z);
      ctx.closePath();
      ctx.fill();

      // Éperon doré/bronze à la proue
      ctx.fillStyle = PALETTE.goldBase;
      ctx.beginPath();
      ctx.moveTo(sx + facing * 12.5 * z, sy - 0.5 * z);
      ctx.lineTo(sx + facing * 16.5 * z, sy + 1.2 * z);
      ctx.lineTo(sx + facing * 10.5 * z, sy + 2.5 * z);
      ctx.closePath();
      ctx.fill();

      // Petites rames rythmées (batchées en un seul tracé)
      if (z >= 0.45) {
        const oarSwing = Math.sin(animTime * 5.8 + i) * 1.6 * z;
        ctx.strokeStyle = '#c9a672';
        ctx.lineWidth = Math.max(0.6, 0.9 * z);
        ctx.beginPath();
        for (let k = -2; k <= 2; k++) {
          const ox = sx + k * 3.2 * z;
          ctx.moveTo(ox, sy + 1.5 * z);
          ctx.lineTo(ox - facing * 1.5 * z + oarSwing, sy + 5.2 * z);
        }
        ctx.stroke();
      }

      // Mât & voile carrée crème à bande terre cuite/bordeaux
      ctx.strokeStyle = '#6f4826';
      ctx.lineWidth = Math.max(0.9, 1.4 * z);
      ctx.beginPath();
      ctx.moveTo(sx, sy - 1 * z);
      ctx.lineTo(sx, sy - 17 * z);
      ctx.stroke();

      ctx.fillStyle = '#faf3e2';
      ctx.beginPath();
      ctx.moveTo(sx - facing * 5.5 * z, sy - 15.5 * z);
      ctx.quadraticCurveTo(sx + facing * 2 * z, sy - 16.5 * z, sx + facing * 6.5 * z, sy - 14.5 * z);
      ctx.quadraticCurveTo(sx + facing * 9.5 * z, sy - 9.5 * z, sx + facing * 6.2 * z, sy - 4.5 * z);
      ctx.lineTo(sx - facing * 5.5 * z, sy - 5.2 * z);
      ctx.closePath();
      ctx.fill();

      ctx.strokeStyle = '#a63829';
      ctx.lineWidth = Math.max(1.2, 2.2 * z);
      ctx.beginPath();
      ctx.moveTo(sx - facing * 4.8 * z, sy - 10.2 * z);
      ctx.quadraticCurveTo(sx + facing * 2 * z, sy - 10.8 * z, sx + facing * 7.2 * z, sy - 9.6 * z);
      ctx.stroke();
    } else {
      // Voilier marchand à coque arrondie & voile bleu égéen
      ctx.fillStyle = '#7c4e29';
      ctx.beginPath();
      ctx.moveTo(sx - facing * 9.5 * z, sy - 1.5 * z);
      ctx.lineTo(sx + facing * 10 * z, sy - 1.5 * z);
      ctx.quadraticCurveTo(sx + facing * 7 * z, sy + 4.0 * z, sx, sy + 4.0 * z);
      ctx.quadraticCurveTo(sx - facing * 7 * z, sy + 4.0 * z, sx - facing * 9.5 * z, sy - 1.5 * z);
      ctx.closePath();
      ctx.fill();

      ctx.strokeStyle = '#5c371d';
      ctx.lineWidth = Math.max(0.9, 1.3 * z);
      ctx.beginPath();
      ctx.moveTo(sx, sy - 1 * z);
      ctx.lineTo(sx, sy - 16 * z);
      ctx.stroke();

      // Voile gonflée lin & bande bleu égéen
      ctx.fillStyle = '#fbf6ea';
      ctx.beginPath();
      ctx.moveTo(sx - facing * 4.8 * z, sy - 14.5 * z);
      ctx.quadraticCurveTo(sx + facing * 8.2 * z, sy - 9.5 * z, sx + facing * 5.0 * z, sy - 4.2 * z);
      ctx.lineTo(sx - facing * 4.8 * z, sy - 4.8 * z);
      ctx.closePath();
      ctx.fill();

      ctx.strokeStyle = PALETTE.aegeanBright;
      ctx.lineWidth = Math.max(1.1, 2.0 * z);
      ctx.beginPath();
      ctx.moveTo(sx - facing * 4.2 * z, sy - 9.4 * z);
      ctx.quadraticCurveTo(sx + facing * 2 * z, sy - 9.8 * z, sx + facing * 5.8 * z, sy - 8.8 * z);
      ctx.stroke();

      // Fanion doré en tête de mât
      const flagW = Math.sin(animTime * 6 + i) * 1.2 * z;
      ctx.fillStyle = PALETTE.goldLight;
      ctx.beginPath();
      ctx.moveTo(sx, sy - 16 * z);
      ctx.lineTo(sx - facing * 5 * z, sy - 15.2 * z + flagW);
      ctx.lineTo(sx, sy - 13.8 * z);
      ctx.closePath();
      ctx.fill();
    }
  }
  ctx.restore();
}

/**
 * 2. Fumées légères de cheminées & Particules sacrées autour des Sanctuaires et Dieux.
 * Réutilise la liste visibleItems déjà filtrée par le frustum culling (zéro parcours de carte).
 */
export function drawBuildingAtmosphere(ctx, visibleItems, cam, animTime) {
  if (!visibleItems || visibleItems.length === 0) return;
  const z = cam.zoom;
  if (z < 0.42) return;

  ctx.save();
  for (let idx = 0; idx < visibleItems.length; idx++) {
    const item = visibleItems[idx];

    if (item.kind === 'building') {
      const b = item.building;
      if (b.ruined) continue;

      // Fumée légère des maisons Niv. 2–5, pressoirs & ateliers de maintenance
      const hasSmoke =
        (b.type === 'common_house' && b.level >= 2 && b.level <= 5) ||
        b.type === 'olive_press' ||
        b.type === 'maintenance_office';

      if (hasSmoke && z >= 0.48) {
        const origin = localToScreen(b, 0.52, 0.46, cam);
        const baseY = origin.sy - (b.type === 'common_house' ? 23 : 20) * z;
        for (let p = 0; p < 3; p++) {
          const cycle = (animTime * 0.38 + (b.id || 1) * 0.27 + p * 0.33) % 1;
          const px = origin.sx + Math.sin(cycle * Math.PI * 2 + (b.id || 0)) * 3.5 * z + cycle * 6.5 * z;
          const py = baseY - cycle * 18 * z;
          const radius = (1.6 + cycle * 3.4) * z;
          const alpha = Math.sin(cycle * Math.PI) * 0.22;
          ctx.fillStyle = `rgba(248, 243, 232, ${alpha.toFixed(3)})`;
          ctx.beginPath();
          ctx.arc(px, py, radius, 0, Math.PI * 2);
          ctx.fill();
        }
      }

      // Particules dorées & pétales lumineux en spirale autour des Sanctuaires achevés
      if ((b.type === 'sanctuary_zeus' || b.type === 'sanctuary_athena') && b.completed) {
        const center = localToScreen(b, b.w * 0.5, b.h * 0.5, cam);
        const isZeus = b.type === 'sanctuary_zeus';
        for (let p = 0; p < 5; p++) {
          const cycle = (animTime * 0.32 + p * 0.2 + (b.id || 0) * 0.13) % 1;
          const ang = animTime * 1.6 + p * 1.25 + cycle * 3.2;
          const rad = (14 + (b.w - 3) * 6 + Math.sin(cycle * Math.PI) * 8) * z;
          const px = center.sx + Math.cos(ang) * rad;
          const py = center.sy - (14 + cycle * 54) * z + Math.sin(ang) * 4 * z;
          const alpha = Math.sin(cycle * Math.PI) * 0.82;
          ctx.fillStyle =
            isZeus || p % 2 === 0
              ? `rgba(255, 226, 122, ${alpha.toFixed(2)})`
              : `rgba(140, 212, 255, ${alpha.toFixed(2)})`;
          ctx.beginPath();
          ctx.arc(px, py, (1.6 + 0.7 * Math.sin(ang * 2)) * z, 0, Math.PI * 2);
          ctx.fill();
        }
      }
    } else if (item.kind === 'walker') {
      const w = item.walker;
      if (w.type === 'god_zeus' || w.type === 'god_athena') {
        const pos = entityPosToScreen(w.wx, w.wy, cam);
        const isZeus = w.type === 'god_zeus';
        for (let p = 0; p < 2; p++) {
          const cycle = (animTime * 0.8 + p * 0.5) % 1;
          const px = pos.sx - (w.facing >= 0 ? 1 : -1) * (4 + cycle * 12) * z;
          const py = pos.sy - (8 + cycle * 10) * z;
          const alpha = (1 - cycle) * 0.65;
          ctx.fillStyle = isZeus
            ? `rgba(255, 232, 130, ${alpha.toFixed(2)})`
            : `rgba(146, 216, 255, ${alpha.toFixed(2)})`;
          ctx.beginPath();
          ctx.arc(px, py, (1.8 - cycle * 0.8) * z, 0, Math.PI * 2);
          ctx.fill();
        }
      }
    }
  }
  ctx.restore();
}

/**
 * 3. Vols de mouettes au-dessus de la baie égéenne & colombes planant sur la cité.
 */
const AMBIENT_BIRDS = [
  { cx: 36, cy: 64, rx: 14, ry: 8, speed: 0.16, phase: 0.3, kind: 'seagull' },
  { cx: 52, cy: 60, rx: 11, ry: 7, speed: 0.19, phase: 1.9, kind: 'seagull' },
  { cx: 22, cy: 68, rx: 12, ry: 6, speed: 0.14, phase: 3.4, kind: 'seagull' },
  { cx: 66, cy: 56, rx: 10, ry: 8, speed: 0.17, phase: 4.8, kind: 'seagull' },
  { cx: 18, cy: 36, rx: 13, ry: 9, speed: 0.15, phase: 1.1, kind: 'dove' },
  { cx: 34, cy: 42, rx: 15, ry: 10, speed: 0.13, phase: 2.7, kind: 'dove' },
  { cx: 54, cy: 24, rx: 12, ry: 9, speed: 0.18, phase: 5.5, kind: 'dove' },
];

export function drawAmbientBirds(ctx, sim, cam, animTime) {
  const z = cam.zoom;
  const viewW = cam.viewW || 1280;
  const viewH = cam.viewH || 720;
  const margin = 72 * z + 30;

  ctx.save();
  ctx.lineCap = 'round';
  for (let i = 0; i < AMBIENT_BIRDS.length; i++) {
    const b = AMBIENT_BIRDS[i];
    const ang = animTime * b.speed + b.phase;
    const gx = b.cx + Math.cos(ang) * b.rx;
    const gy = b.cy + Math.sin(ang) * b.ry;
    const pos = gridToScreen(gx, gy, cam);

    if (pos.sx < -margin || pos.sx > viewW + margin || pos.sy < -margin || pos.sy > viewH + margin) {
      continue;
    }

    const flap = Math.sin(animTime * 6.5 + b.phase * 2.3) * 2.8 * z;
    const span = (b.kind === 'seagull' ? 5.6 : 4.2) * z;

    // Ombre portée légère décalée au sol (renforce la sensation d'altitude & soleil)
    ctx.strokeStyle = 'rgba(24, 34, 22, 0.12)';
    ctx.lineWidth = Math.max(0.8, 1.3 * z);
    ctx.beginPath();
    ctx.moveTo(pos.sx + 28 * z - span * 0.7, pos.sy + 22 * z - flap * 0.4);
    ctx.lineTo(pos.sx + 28 * z, pos.sy + 22 * z);
    ctx.lineTo(pos.sx + 28 * z + span * 0.7, pos.sy + 22 * z - flap * 0.4);
    ctx.stroke();

    // Oiseau lumineux en vol (ailes en V)
    const altitude = 28 * z;
    const by = pos.sy - altitude;
    ctx.strokeStyle = b.kind === 'seagull' ? '#f7fbff' : '#fffdf4';
    ctx.lineWidth = Math.max(1.0, 1.5 * z);
    ctx.beginPath();
    ctx.moveTo(pos.sx - span, by - flap);
    ctx.quadraticCurveTo(pos.sx - span * 0.45, by - flap * 0.45 - 1.2 * z, pos.sx, by);
    ctx.quadraticCurveTo(pos.sx + span * 0.45, by - flap * 0.45 - 1.2 * z, pos.sx + span, by - flap);
    ctx.stroke();
  }
  ctx.restore();
}

const lightingGradCache = new WeakMap();
let cachedCloudWisp = undefined;
let cachedLightingLayer = null;
let cachedLightingW = -1;
let cachedLightingH = -1;

function getSoftCloudWisp() {
  if (cachedCloudWisp !== undefined) return cachedCloudWisp;
  if (typeof document === 'undefined' || typeof document.createElement !== 'function') {
    cachedCloudWisp = null;
    return null;
  }
  const c = document.createElement('canvas');
  if (!c || typeof c.getContext !== 'function') {
    cachedCloudWisp = null;
    return null;
  }
  c.width = 160;
  c.height = 96;
  const gctx = c.getContext('2d');
  if (!gctx || typeof gctx.createRadialGradient !== 'function') {
    cachedCloudWisp = null;
    return null;
  }
  // Trois volutes organiques ultra-douces fondues à 0 % sur les bords (zéro contour d'ovale !)
  const puffs = [
    { x: 64, y: 48, r: 46, a: 0.028 },
    { x: 96, y: 44, r: 42, a: 0.024 },
    { x: 80, y: 56, r: 38, a: 0.020 },
  ];
  for (const p of puffs) {
    const grad = gctx.createRadialGradient(p.x, p.y, 2, p.x, p.y, p.r);
    grad.addColorStop(0, `rgba(22, 46, 72, ${p.a})`);
    grad.addColorStop(0.5, `rgba(22, 46, 72, ${(p.a * 0.42).toFixed(4)})`);
    grad.addColorStop(1, 'rgba(22, 46, 72, 0)');
    gctx.fillStyle = grad;
    gctx.fillRect(0, 0, c.width, c.height);
  }
  cachedCloudWisp = c;
  return cachedCloudWisp;
}

function getStaticLightingLayer(viewW, viewH) {
  if (typeof document === 'undefined' || typeof document.createElement !== 'function') {
    return null;
  }
  if (cachedLightingLayer && cachedLightingW === viewW && cachedLightingH === viewH) {
    return cachedLightingLayer;
  }
  // Pré-cuisson à résolution réduite (les gradients radiaux très doux s'interpolent sans perte visible)
  const scale = Math.min(0.5, 640 / Math.max(1, viewW));
  const lw = Math.max(64, Math.round(viewW * scale));
  const lh = Math.max(64, Math.round(viewH * scale));
  const c = cachedLightingLayer || document.createElement('canvas');
  if (!c || typeof c.getContext !== 'function') return null;
  c.width = lw;
  c.height = lh;
  const gctx = c.getContext('2d');
  if (!gctx || typeof gctx.createRadialGradient !== 'function') return null;

  gctx.clearRect(0, 0, lw, lh);
  const sunR = Math.max(lw, lh) * 0.62;
  const sunGrad = gctx.createRadialGradient(0, 0, Math.max(1, 10 * scale), 0, 0, sunR);
  sunGrad.addColorStop(0, 'rgba(255, 242, 196, 0.12)');
  sunGrad.addColorStop(0.5, 'rgba(255, 240, 188, 0.035)');
  sunGrad.addColorStop(1, 'rgba(255, 240, 188, 0)');
  gctx.fillStyle = sunGrad;
  gctx.fillRect(0, 0, lw, lh);

  const cx = lw * 0.5;
  const cy = lh * 0.5;
  const outerR = Math.hypot(cx, cy);
  const vigGrad = gctx.createRadialGradient(cx, cy, outerR * 0.68, cx, cy, outerR);
  vigGrad.addColorStop(0, 'rgba(20, 52, 82, 0)');
  vigGrad.addColorStop(1, 'rgba(20, 52, 82, 0.065)');
  gctx.fillStyle = vigGrad;
  gctx.fillRect(0, 0, lw, lh);

  cachedLightingLayer = c;
  cachedLightingW = viewW;
  cachedLightingH = viewH;
  return c;
}

/**
 * 4. Volutes d'ombres de nuages ultra-fondues, halo solaire matinal haut-gauche & vignettage discret.
 * Zéro contour ovale net, zéro assombrissement du centre, gradients & sprites mis en cache pour 60 FPS.
 */
export function drawMediterraneanLighting(ctx, cam, animTime, viewW, viewH) {
  const z = cam.zoom;
  ctx.save();

  // 4a. Ombres de nuages fondues (sprite radial pré-rendu une seule fois, zéro bord net)
  const wisp = getSoftCloudWisp();
  if (wisp && typeof ctx.drawImage === 'function') {
    const driftX = (animTime * 9) % 3800;
    const driftY = (animTime * 4) % 2600;
    for (let i = 0; i < 3; i++) {
      const rawWx = ((i * 1240 + driftX) % 3800) - 1900;
      const rawWy = ((i * 830 + driftY) % 2600) + 140;
      const sp = worldIsoToScreen(rawWx, rawWy, cam);
      const w = (460 + (i % 2) * 140) * z;
      const h = (250 + (i % 3) * 65) * z;
      if (sp.sx + w * 0.5 < 0 || sp.sx - w * 0.5 > viewW || sp.sy + h * 0.5 < 0 || sp.sy - h * 0.5 > viewH) {
        continue;
      }
      ctx.drawImage(wisp, sp.sx - w * 0.5, sp.sy - h * 0.5, w, h);
    }
  }

  // 4b & 4c. Halo solaire doré matinal & vignettage atmosphérique ultra-léger (calque offscreen pré-cuit)
  const lightingLayer = typeof ctx.drawImage === 'function' ? getStaticLightingLayer(viewW, viewH) : null;
  if (lightingLayer) {
    ctx.drawImage(lightingLayer, 0, 0, viewW, viewH);
  } else if (typeof ctx.createRadialGradient === 'function') {
    let cached = lightingGradCache.get(ctx);
    if (!cached || cached.viewW !== viewW || cached.viewH !== viewH) {
      const sunR = Math.max(viewW, viewH) * 0.62;
      const sunGrad = ctx.createRadialGradient(0, 0, 10, 0, 0, sunR);
      sunGrad.addColorStop(0, 'rgba(255, 242, 196, 0.12)');
      sunGrad.addColorStop(0.5, 'rgba(255, 240, 188, 0.035)');
      sunGrad.addColorStop(1, 'rgba(255, 240, 188, 0)');

      const cx = viewW * 0.5;
      const cy = viewH * 0.5;
      const outerR = Math.hypot(cx, cy);
      const vigGrad = ctx.createRadialGradient(cx, cy, outerR * 0.68, cx, cy, outerR);
      vigGrad.addColorStop(0, 'rgba(20, 52, 82, 0)');
      vigGrad.addColorStop(1, 'rgba(20, 52, 82, 0.065)');

      cached = { viewW, viewH, sunGrad, vigGrad };
      lightingGradCache.set(ctx, cached);
    }

    ctx.fillStyle = cached.sunGrad;
    ctx.fillRect(0, 0, viewW, viewH);

    ctx.fillStyle = cached.vigGrad;
    ctx.fillRect(0, 0, viewW, viewH);
  }

  ctx.restore();
}
