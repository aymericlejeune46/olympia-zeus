import { TERRAIN } from '../data/constants.js';
import { GRASS_STOPS, PALETTE, SAND_STOPS, WATER_DEPTH_RGB } from './palette.js';
import { getFootprintDiamond, gridToScreen } from './iso.js';
import { diamondPath, drawDoricColumn, localToScreen } from './arch.js';
import { drawBuilding } from './buildingSprites.js';
import { drawWalker } from './walkerSprites.js';

export { drawBuilding, drawWalker, localToScreen };

// --- Helpers déterministes & bruit continu en coordonnées monde (zéro damier / zéro polka-dots) ---

function seedRand(seed, salt) {
  let h = Math.imul((seed | 0) ^ (salt * 374761393), 668265263);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

function worldSmoothWave(gx, gy) {
  const a = Math.sin(gx * 0.37 + gy * 0.24) * 0.5;
  const b = Math.cos(gx * 0.21 - gy * 0.33 + 1.1) * 0.32;
  const c = Math.sin((gx + gy) * 0.16 - 0.7) * 0.18;
  return (a + b + c) * 0.5 + 0.5; // 0..1 continu sur plusieurs tuiles
}

function lerpRgbStr(a, b, t) {
  const c = Math.max(0, Math.min(1, t));
  const r = Math.round(a[0] + (b[0] - a[0]) * c);
  const g = Math.round(a[1] + (b[1] - a[1]) * c);
  const bl = Math.round(a[2] + (b[2] - a[2]) * c);
  return `rgb(${r},${g},${bl})`;
}

function rgbaFromRgb(rgb, alpha) {
  return `rgba(${rgb[0]},${rgb[1]},${rgb[2]},${alpha.toFixed(2)})`;
}

function getContinuousGrassColor(tint, moisture) {
  const blend = Math.max(0, Math.min(1, moisture * 0.65 + (1 - tint) * 0.35));
  if (blend < 0.25) return lerpRgbStr(GRASS_STOPS.dry, GRASS_STOPS.warm, blend / 0.25);
  if (blend < 0.55) return lerpRgbStr(GRASS_STOPS.warm, GRASS_STOPS.mid, (blend - 0.25) / 0.3);
  if (blend < 0.8) return lerpRgbStr(GRASS_STOPS.mid, GRASS_STOPS.lush, (blend - 0.55) / 0.25);
  return lerpRgbStr(GRASS_STOPS.lush, GRASS_STOPS.rich, (blend - 0.8) / 0.2);
}

function getSmoothedWaterDepth(tile, sim) {
  if (typeof tile._smoothDepth === 'number') return tile._smoothDepth;
  const fallback = Math.max(1, Math.min(4, tile.waterDepth || (tile.terrain === TERRAIN.COAST ? 1 : 4)));
  if (!sim || typeof sim.getTile !== 'function') return fallback;

  let sum = 0;
  let wSum = 0;
  for (let dy = -2; dy <= 2; dy++) {
    for (let dx = -2; dx <= 2; dx++) {
      const dist2 = dx * dx + dy * dy;
      if (dist2 > 5) continue;
      const w = dist2 === 0 ? 4.0 : dist2 === 1 ? 2.4 : dist2 === 2 ? 1.5 : 0.7;
      const nt = sim.getTile(tile.gx + dx, tile.gy + dy);
      if (!nt) continue;
      const isW = nt.terrain === TERRAIN.WATER || nt.terrain === TERRAIN.COAST;
      const dVal = isW ? Math.max(1, Math.min(4, nt.waterDepth || (nt.terrain === TERRAIN.COAST ? 1 : 4))) : 0.45;
      sum += dVal * w;
      wSum += w;
    }
  }
  const smooth = wSum > 0 ? Math.max(1, Math.min(4, sum / wSum)) : fallback;
  tile._smoothDepth = smooth;
  return smooth;
}

function getContinuousWaterRgb(depthFloat) {
  const clamped = Math.max(1, Math.min(4, depthFloat));
  const lo = Math.min(3, Math.floor(clamped));
  const hi = Math.min(4, lo + 1);
  const t = clamped - lo;
  const a = WATER_DEPTH_RGB[lo];
  const b = WATER_DEPTH_RGB[hi];
  return [
    Math.round(a[0] + (b[0] - a[0]) * t),
    Math.round(a[1] + (b[1] - a[1]) * t),
    Math.round(a[2] + (b[2] - a[2]) * t),
  ];
}

function getTileFillColor(tile, sim = null) {
  const hasSim = !!(sim && typeof sim.getTile === 'function');
  if (tile._cachedTerrain === tile.terrain && tile._fillColor && (!hasSim || tile._fillHasSim)) {
    return tile._fillColor;
  }
  const tint = tile.tint ?? tile.variant ?? 0.5;
  const moisture = tile.moisture ?? 0.35;
  const wave = worldSmoothWave(tile.gx || 0, tile.gy || 0);
  let fill = PALETTE.grassB;

  if (tile.terrain === TERRAIN.WATER || tile.terrain === TERRAIN.COAST) {
    // Profondeur lissée continue sur noyau 5×5 : transition soyeuse turquoise -> azur -> saphir (zéro hexagones !)
    const smoothD = getSmoothedWaterDepth(tile, sim);
    const base = getContinuousWaterRgb(smoothD);
    const delta = (wave - 0.5) * 7 + (tint - 0.5) * 4;
    const r = Math.max(0, Math.min(255, Math.round(base[0] + delta * 0.4)));
    const g = Math.max(0, Math.min(255, Math.round(base[1] + delta * 0.6)));
    const b = Math.max(0, Math.min(255, Math.round(base[2] + delta * 0.7)));
    fill = `rgb(${r},${g},${b})`;
  } else if (tile.terrain === TERRAIN.SAND) {
    fill =
      tint < 0.5
        ? lerpRgbStr(SAND_STOPS.warm, SAND_STOPS.base, tint * 2)
        : lerpRgbStr(SAND_STOPS.base, SAND_STOPS.light, (tint - 0.5) * 2);
  } else if (tile.terrain === TERRAIN.GRASS || tile.terrain === TERRAIN.TREES) {
    // Base identique entre GRASS et TREES : zéro bord de losange sombre autour des forêts !
    // L'ombre moussue du sous-bois est peinte en halo fondu dans l'atlas d'arbres.
    fill = getContinuousGrassColor(tint, moisture);
  } else if (tile.terrain === TERRAIN.FERTILE) {
    fill = lerpRgbStr([98, 138, 52], [128, 166, 68], wave * 0.78 + tint * 0.22);
  } else if (tile.terrain === TERRAIN.ROCK) {
    fill = lerpRgbStr([190, 180, 158], [208, 198, 176], wave * 0.6 + tint * 0.4);
  } else if (tile.terrain === TERRAIN.MARBLE) {
    fill = lerpRgbStr([214, 208, 196], [228, 222, 210], wave * 0.6 + tint * 0.4);
  }

  tile._cachedTerrain = tile.terrain;
  tile._fillColor = fill;
  tile._fillHasSim = hasSim;
  return fill;
}

function fillEllipse(ctx, x, y, rx, ry, rot = 0) {
  ctx.beginPath();
  ctx.ellipse(x, y, rx, ry, rot, 0, Math.PI * 2);
  ctx.fill();
}

function fillCircle(ctx, x, y, r) {
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.fill();
}

// ============================================================================
// VÉGÉTATION MÉDITERRANÉENNE PEINTE (Cyprès élancés, Oliviers aériens, Pins parasols volumineux)
// ============================================================================

function drawMaquisShrub(ctx, sx, sy, scale, z, seed = 1) {
  const s = scale * z;

  ctx.fillStyle = PALETTE.shadowSoft;
  fillEllipse(ctx, sx + 2.6 * s, sy + 1.0 * s, 5.4 * s, 2.2 * s, 0.12);

  ctx.fillStyle = PALETTE.cypressShadow;
  fillEllipse(ctx, sx + 2.4 * s, sy - 1.0 * s, 3.0 * s, 2.0 * s, 0.15);
  fillEllipse(ctx, sx - 0.5 * s, sy - 0.8 * s, 2.7 * s, 1.8 * s, -0.1);

  ctx.fillStyle = PALETTE.shrubDark;
  fillEllipse(ctx, sx - 2.2 * s, sy - 1.6 * s, 2.8 * s, 2.0 * s, -0.2);
  fillEllipse(ctx, sx + 1.2 * s, sy - 2.3 * s, 2.6 * s, 1.9 * s, 0.1);

  ctx.fillStyle = PALETTE.shrubMid;
  fillEllipse(ctx, sx - 0.8 * s, sy - 2.7 * s, 2.7 * s, 1.9 * s, -0.12);
  fillEllipse(ctx, sx + 1.9 * s, sy - 2.5 * s, 1.8 * s, 1.4 * s, 0.2);

  ctx.fillStyle = PALETTE.shrubLight;
  fillEllipse(ctx, sx - 1.7 * s, sy - 3.3 * s, 1.6 * s, 1.15 * s, -0.25);
  fillEllipse(ctx, sx + 0.1 * s, sy - 3.7 * s, 1.3 * s, 0.95 * s, 0.05);

  if ((seed & 3) !== 0) {
    ctx.fillStyle = (seed & 1) === 0 ? '#dca8cf' : '#f4d668';
    fillCircle(ctx, sx - 1.9 * s, sy - 2.9 * s, 0.7 * s);
    fillCircle(ctx, sx + 0.5 * s, sy - 3.6 * s, 0.62 * s);
    fillCircle(ctx, sx + 1.8 * s, sy - 2.1 * s, 0.55 * s);
  }
}

/**
 * Cyprès italien élancé (H = 34–44 px) aux touffes verticales découpées,
 * crête Nord-Ouest dorée-olive et ombre portée Sud-Est (zéro anneau sombre sous le tronc !).
 */
function drawCypress(ctx, sx, sy, scale, z, simplified = false, treeSeed = 1) {
  const s = scale * z;
  const lean = (seedRand(treeSeed, 1) - 0.5) * 2.6;
  const tall = 0.94 + seedRand(treeSeed, 2) * 0.26;
  const H = 32 * tall;

  // Ombre portée directionnelle douce à 2 strates vers le Sud-Est
  ctx.fillStyle = PALETTE.shadowSoft;
  fillEllipse(ctx, sx + 8.6 * s, sy + 2.0 * s, 9.6 * s, 3.0 * s, 0.2);
  ctx.fillStyle = PALETTE.shadow;
  fillEllipse(ctx, sx + 5.2 * s, sy + 1.3 * s, 5.6 * s, 1.9 * s, 0.18);

  if (simplified) {
    ctx.fillStyle = PALETTE.cypressDark;
    fillEllipse(ctx, sx + lean * 0.4 * s, sy - H * 0.48 * s, 4.2 * s, H * 0.46 * s, 0);
    return;
  }

  // Tronc fin chaud posé proprement dans l'herbe (sans disque noir artificiel)
  ctx.fillStyle = PALETTE.trunk;
  ctx.fillRect(sx - 1.1 * s, sy - 5.2 * s, 2.2 * s, 5.4 * s);
  ctx.fillStyle = PALETTE.trunkLight;
  ctx.fillRect(sx - 0.95 * s, sy - 5.0 * s, 0.85 * s, 4.8 * s);

  const tiers = [
    { t: 0.14, rx: 4.5, ry: 3.5, dx: 0.15 },
    { t: 0.28, rx: 4.8, ry: 3.6, dx: -0.25 },
    { t: 0.42, rx: 4.4, ry: 3.5, dx: 0.22 },
    { t: 0.56, rx: 3.8, ry: 3.3, dx: -0.18 },
    { t: 0.70, rx: 3.0, ry: 3.0, dx: 0.18 },
    { t: 0.82, rx: 2.1, ry: 2.6, dx: -0.08 },
    { t: 0.92, rx: 1.3, ry: 2.0, dx: 0.04 },
  ];

  // Passe 1 : Volume profond ombré côté Sud-Est
  ctx.fillStyle = PALETTE.cypressDeep;
  for (let i = 0; i < tiers.length; i++) {
    const tr = tiers[i];
    const wob = (seedRand(treeSeed, 10 + i) - 0.5) * 0.85;
    const cx = sx + (lean * tr.t + tr.dx + wob + 0.85) * s;
    const cy = sy - (4.2 + tr.t * (H - 4.4)) * s;
    fillEllipse(ctx, cx, cy, tr.rx * s, tr.ry * s, 0.08);
  }
  // Flèche organique du sommet
  ctx.beginPath();
  ctx.moveTo(sx + (lean + 0.2) * s, sy - (H + 2.6) * s);
  ctx.quadraticCurveTo(sx + (lean * 0.88 + 2.2) * s, sy - (H - 5.5) * s, sx + (lean * 0.78 + 1.4) * s, sy - (H - 8.2) * s);
  ctx.lineTo(sx + (lean * 0.78 - 1.4) * s, sy - (H - 8.2) * s);
  ctx.quadraticCurveTo(sx + (lean * 0.88 - 2.0) * s, sy - (H - 5.5) * s, sx + (lean + 0.2) * s, sy - (H + 2.6) * s);
  ctx.fill();

  // Passe 2 : Cœur vert-forêt sombre
  ctx.fillStyle = PALETTE.cypressDark;
  for (let i = 0; i < tiers.length; i++) {
    const tr = tiers[i];
    const wob = (seedRand(treeSeed, 20 + i) - 0.5) * 0.75;
    const cx = sx + (lean * tr.t + tr.dx + wob - 0.15) * s;
    const cy = sy - (4.6 + tr.t * (H - 4.6)) * s;
    fillEllipse(ctx, cx, cy, tr.rx * 0.86 * s, tr.ry * 0.86 * s, -0.06);
  }

  // Passe 3 : Touffes médianes découpées avec entailles verticales
  ctx.fillStyle = PALETTE.cypressMid;
  for (let i = 0; i < tiers.length; i++) {
    const tr = tiers[i];
    const wob = (seedRand(treeSeed, 30 + i) - 0.5) * 0.9;
    const cx = sx + (lean * tr.t - tr.rx * 0.26 + wob) * s;
    const cy = sy - (5.0 + tr.t * (H - 4.7)) * s;
    fillEllipse(ctx, cx, cy, tr.rx * 0.64 * s, tr.ry * 0.72 * s, -0.14);
  }

  // Passe 4 : Lisière Nord-Ouest baignée de soleil doré-olive
  ctx.fillStyle = PALETTE.cypressLight;
  for (let i = 0; i < tiers.length; i++) {
    const tr = tiers[i];
    const wob = (seedRand(treeSeed, 40 + i) - 0.5) * 0.6;
    const cx = sx + (lean * tr.t - tr.rx * 0.46 + wob) * s;
    const cy = sy - (5.4 + tr.t * (H - 4.7)) * s;
    fillEllipse(ctx, cx, cy, tr.rx * 0.42 * s, tr.ry * 0.58 * s, -0.18);
  }

  // Passe 5 : Touches d'aiguilles dorées sur les crêtes ensoleillées
  ctx.fillStyle = PALETTE.cypressTip;
  for (let i = 1; i < tiers.length; i += 2) {
    const tr = tiers[i];
    const cx = sx + (lean * tr.t - tr.rx * 0.48) * s;
    const cy = sy - (6.0 + tr.t * (H - 4.7)) * s;
    fillEllipse(ctx, cx, cy, Math.max(0.7, tr.rx * 0.25) * s, Math.max(0.95, tr.ry * 0.36) * s, -0.22);
  }
  fillEllipse(ctx, sx + (lean - 0.35) * s, sy - (H - 1.2) * s, 0.85 * s, 2.2 * s, -0.12);
}

/**
 * Olivier millénaire au tronc noueux argenté fendu et feuillage aérien asymétrique
 * composé de petites grappes chatoyantes sauge/argent (fini les 3 sphères lisses !).
 */
function drawOliveTree(ctx, sx, sy, scale, z, simplified = false, treeSeed = 1) {
  const s = scale * z;
  const flip = seedRand(treeSeed, 1) > 0.5 ? 1 : -1;
  const spread = 0.96 + seedRand(treeSeed, 2) * 0.24;

  // Ombre portée tachetée asymétrique
  ctx.fillStyle = PALETTE.shadowSoft;
  fillEllipse(ctx, sx + 6.6 * s, sy + 2.2 * s, 12.0 * spread * s, 4.8 * s, 0.14);
  ctx.fillStyle = PALETTE.shadow;
  fillEllipse(ctx, sx + 4.4 * s, sy + 1.6 * s, 7.6 * spread * s, 3.1 * s, 0.12);

  if (simplified) {
    ctx.fillStyle = PALETTE.oliveShadow;
    fillEllipse(ctx, sx + 1.2 * s, sy - 10.6 * s, 9.2 * s, 5.6 * s, 0);
    ctx.fillStyle = PALETTE.oliveLight;
    fillEllipse(ctx, sx - 2.4 * s, sy - 12.2 * s, 5.2 * s, 3.4 * s, -0.15);
    return;
  }

  // Tronc gris-argenté fendu et tortueux avec empattement racinaire
  ctx.strokeStyle = PALETTE.trunkOliveDark;
  ctx.lineWidth = Math.max(1.5, 3.5 * s);
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(sx - flip * 1.6 * s, sy + 0.8 * s);
  ctx.quadraticCurveTo(sx - flip * 2.8 * s, sy - 4.0 * s, sx + flip * 0.7 * s, sy - 8.6 * s);
  ctx.stroke();

  ctx.lineWidth = Math.max(1.1, 2.2 * s);
  ctx.beginPath();
  ctx.moveTo(sx + flip * 1.8 * s, sy + 0.7 * s);
  ctx.quadraticCurveTo(sx + flip * 0.5 * s, sy - 2.8 * s, sx - flip * 0.6 * s, sy - 6.0 * s);
  ctx.stroke();

  ctx.strokeStyle = PALETTE.trunkOliveLight;
  ctx.lineWidth = Math.max(0.85, 1.35 * s);
  ctx.beginPath();
  ctx.moveTo(sx - flip * 1.9 * s, sy - 0.3 * s);
  ctx.quadraticCurveTo(sx - flip * 2.9 * s, sy - 4.0 * s, sx - flip * 0.2 * s, sy - 8.0 * s);
  ctx.stroke();

  // Branches maîtresses noueuses visibles sous la ramure aérée
  ctx.strokeStyle = PALETTE.trunkOliveDark;
  ctx.lineWidth = Math.max(1.0, 1.75 * s);
  ctx.beginPath();
  ctx.moveTo(sx - flip * 0.3 * s, sy - 6.6 * s);
  ctx.quadraticCurveTo(sx - 3.8 * s, sy - 9.0 * s, sx - 6.8 * spread * s, sy - 10.6 * s);
  ctx.moveTo(sx + flip * 0.3 * s, sy - 7.0 * s);
  ctx.quadraticCurveTo(sx + 3.6 * s, sy - 9.2 * s, sx + 6.4 * spread * s, sy - 10.2 * s);
  ctx.moveTo(sx + flip * 0.2 * s, sy - 7.6 * s);
  ctx.lineTo(sx - flip * 0.8 * s, sy - 12.0 * s);
  ctx.stroke();

  const drawDabs = (color, list, saltOff) => {
    ctx.fillStyle = color;
    for (let i = 0; i < list.length; i++) {
      const [dx, dy, rx, ry, rot] = list[i];
      const jx = (seedRand(treeSeed, saltOff + i * 3) - 0.5) * 1.4;
      const jy = (seedRand(treeSeed, saltOff + 1 + i * 3) - 0.5) * 1.0;
      fillEllipse(ctx, sx + (dx * spread + jx) * s, sy + (dy + jy) * s, rx * s, ry * s, rot);
    }
  };

  // Sous-houppiers asymétriques découpés en petites touches feuillues légères
  drawDabs(PALETTE.oliveDeep, [
    [6.2, -9.8, 3.2, 2.2, 0.25],
    [2.6, -9.2, 3.3, 2.1, 0.12],
    [-2.4, -9.6, 2.9, 2.0, -0.18],
    [8.2, -11.0, 2.2, 1.6, 0.32],
    [-6.6, -10.2, 2.4, 1.7, -0.25],
  ], 50);

  drawDabs(PALETTE.oliveShadow, [
    [-5.8, -11.2, 3.1, 2.2, -0.22],
    [4.8, -11.8, 3.2, 2.3, 0.18],
    [0.4, -11.2, 3.5, 2.4, 0.04],
    [7.6, -12.4, 2.3, 1.7, 0.26],
    [-3.0, -11.4, 2.9, 2.1, -0.14],
    [2.2, -13.2, 2.6, 1.9, 0.12],
  ], 70);

  drawDabs(PALETTE.oliveDark, [
    [-7.8, -12.2, 2.5, 1.8, -0.32],
    [-3.6, -13.2, 3.1, 2.2, -0.16],
    [3.0, -13.6, 3.0, 2.1, 0.18],
    [6.4, -13.2, 2.3, 1.7, 0.24],
    [-0.4, -14.8, 2.9, 2.0, -0.06],
    [-5.4, -12.8, 2.4, 1.7, -0.22],
  ], 90);

  drawDabs(PALETTE.oliveMid, [
    [-6.8, -13.6, 2.3, 1.6, -0.26],
    [-2.2, -14.8, 2.7, 1.9, -0.12],
    [2.4, -15.2, 2.5, 1.8, 0.14],
    [5.0, -14.0, 2.0, 1.5, 0.22],
    [-4.8, -12.2, 2.1, 1.5, -0.2],
    [0.8, -13.2, 2.3, 1.6, 0.08],
    [-8.4, -13.0, 1.7, 1.2, -0.35],
  ], 110);

  drawDabs(PALETTE.oliveLight, [
    [-5.6, -14.6, 1.9, 1.35, -0.26],
    [-2.2, -16.0, 2.2, 1.5, -0.12],
    [1.4, -16.2, 1.9, 1.35, 0.08],
    [-7.2, -13.4, 1.4, 1.0, -0.32],
    [-0.4, -14.4, 1.7, 1.2, -0.08],
    [3.6, -14.8, 1.4, 1.0, 0.16],
  ], 130);

  // Fines paillettes argentées typiques des oliviers grecs
  drawDabs(PALETTE.oliveHighlight, [
    [-5.2, -15.4, 1.3, 0.85, -0.24],
    [-2.4, -16.8, 1.4, 0.95, -0.14],
    [0.8, -16.9, 1.2, 0.85, 0.06],
    [-3.6, -14.2, 1.0, 0.7, -0.18],
  ], 150);

  ctx.fillStyle = PALETTE.oliveGlint;
  fillEllipse(ctx, sx - 2.9 * spread * s, sy - 17.0 * s, 0.95 * s, 0.6 * s, -0.2);
  fillEllipse(ctx, sx - 5.4 * spread * s, sy - 15.2 * s, 0.85 * s, 0.52 * s, -0.25);
  fillEllipse(ctx, sx + 0.4 * spread * s, sy - 17.2 * s, 0.78 * s, 0.48 * s, 0.08);
}

/**
 * Pin parasol méditerranéen (Pinus pinea) : tronc sinueux ocre-terracotta, fourche haute apparente
 * et dôme volumineux en nuages d'aiguilles rebondis (zéro crêpe plate !).
 */
function drawStonePine(ctx, sx, sy, scale, z, simplified = false, treeSeed = 1) {
  const s = scale * z;
  const curve = (seedRand(treeSeed, 1) - 0.5) * 4.2;
  const tall = 0.95 + seedRand(treeSeed, 2) * 0.22;
  const crownY = sy - 18.8 * tall * s;
  const crownX = sx + curve * s;

  // Ombre portée large du parasol vers le Sud-Est
  ctx.fillStyle = PALETTE.shadowSoft;
  fillEllipse(ctx, sx + 9.2 * s, sy + 2.4 * s, 13.0 * s, 4.8 * s, 0.14);
  ctx.fillStyle = PALETTE.shadow;
  fillEllipse(ctx, sx + 6.0 * s, sy + 1.6 * s, 8.0 * s, 3.0 * s, 0.14);

  if (simplified) {
    ctx.strokeStyle = PALETTE.pineBarkDark;
    ctx.lineWidth = Math.max(1.3, 2.4 * s);
    ctx.beginPath();
    ctx.moveTo(sx, sy);
    ctx.lineTo(crownX, crownY + 2 * s);
    ctx.stroke();
    ctx.fillStyle = PALETTE.pineMid;
    fillEllipse(ctx, crownX, crownY - 3.5 * s, 11.2 * s, 6.2 * s, 0);
    return;
  }

  // Tronc élancé sinueux à écorce chaude rougeâtre-ocre
  ctx.strokeStyle = PALETTE.pineBarkDark;
  ctx.lineWidth = Math.max(1.6, 3.1 * s);
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(sx, sy + 0.5 * s);
  ctx.quadraticCurveTo(sx + curve * 0.35 * s, sy - 8.8 * tall * s, crownX, crownY + 3.4 * s);
  ctx.stroke();

  ctx.strokeStyle = PALETTE.pineBarkLight;
  ctx.lineWidth = Math.max(0.85, 1.35 * s);
  ctx.beginPath();
  ctx.moveTo(sx - 0.85 * s, sy - 0.2 * s);
  ctx.quadraticCurveTo(sx + (curve * 0.35 - 0.85) * s, sy - 8.8 * tall * s, crownX - 0.75 * s, crownY + 3.4 * s);
  ctx.stroke();

  // Fourche haute évasée portant la couronne
  ctx.strokeStyle = PALETTE.pineBarkDark;
  ctx.lineWidth = Math.max(0.95, 1.65 * s);
  ctx.beginPath();
  ctx.moveTo(crownX, crownY + 4.2 * s);
  ctx.quadraticCurveTo(crownX - 3.4 * s, crownY + 2.0 * s, crownX - 6.8 * s, crownY + 0.2 * s);
  ctx.moveTo(crownX, crownY + 4.0 * s);
  ctx.quadraticCurveTo(crownX + 3.4 * s, crownY + 2.0 * s, crownX + 6.8 * s, crownY + 0.4 * s);
  ctx.moveTo(crownX, crownY + 3.5 * s);
  ctx.lineTo(crownX - 1.6 * s, crownY - 1.0 * s);
  ctx.stroke();

  const drawLobes = (color, blobs) => {
    ctx.fillStyle = color;
    for (let i = 0; i < blobs.length; i++) {
      const [dx, dy, rx, ry, rot] = blobs[i];
      fillEllipse(ctx, crownX + dx * s, crownY + dy * s, rx * s, ry * s, rot || 0);
    }
  };

  // Dôme volumineux à lobes multiples (dessous ombré profond -> nuages émeraude -> crêtes dorées)
  drawLobes(PALETTE.pineDeep, [
    [-7.2, 0.0, 4.8, 2.5, -0.08],
    [0.2, 0.5, 5.8, 2.7, 0],
    [7.4, 0.1, 4.8, 2.5, 0.08],
  ]);
  drawLobes(PALETTE.pineShadow, [
    [-8.4, -2.0, 4.6, 3.0, -0.14],
    [-2.2, -1.8, 5.6, 3.5, -0.04],
    [4.4, -1.8, 5.4, 3.4, 0.08],
    [9.0, -2.0, 3.4, 2.4, 0.16],
  ]);
  drawLobes(PALETTE.pineMid, [
    [-7.2, -4.0, 4.6, 3.1, -0.14],
    [-0.8, -4.8, 5.6, 3.7, -0.04],
    [5.4, -3.8, 4.6, 3.0, 0.12],
    [-9.6, -3.2, 2.8, 2.0, -0.2],
    [2.6, -5.8, 3.8, 2.7, 0.06],
  ]);
  drawLobes(PALETTE.pineLight, [
    [-6.2, -5.6, 3.8, 2.6, -0.16],
    [-1.0, -7.2, 4.5, 3.0, -0.06],
    [3.8, -5.8, 3.4, 2.4, 0.08],
    [-8.6, -4.4, 2.2, 1.6, -0.22],
    [-3.6, -6.6, 3.2, 2.2, -0.12],
  ]);
  drawLobes(PALETTE.pineTip, [
    [-5.0, -6.8, 2.4, 1.6, -0.16],
    [-1.4, -8.5, 2.9, 1.8, -0.06],
    [1.8, -7.4, 2.1, 1.4, 0.06],
    [-7.2, -5.4, 1.5, 1.1, -0.2],
  ]);
  // Fines étincelles dorées-sauge sur les pointes d'aiguilles au soleil
  ctx.fillStyle = PALETTE.oliveHighlight;
  fillEllipse(ctx, crownX - 2.6 * s, crownY - 8.6 * s, 1.2 * s, 0.7 * s, -0.12);
  fillEllipse(ctx, crownX - 5.6 * s, crownY - 6.8 * s, 0.95 * s, 0.6 * s, -0.2);
}

// ============================================================================
// RENDU TERRAIN ORGANIQUE, MER ÉGÉE LISSÉE & TRANSITIONS CÔTIÈRES DOUCES
// ============================================================================

function drawEdgeBlendRibbon(ctx, p1, p2, center, depthFrac, fillStyle) {
  const mx = (p1.sx + p2.sx) * 0.5;
  const my = (p1.sy + p2.sy) * 0.5;
  const q1x = p1.sx + (center.sx - p1.sx) * depthFrac;
  const q1y = p1.sy + (center.sy - p1.sy) * depthFrac;
  const q2x = p2.sx + (center.sx - p2.sx) * depthFrac;
  const q2y = p2.sy + (center.sy - p2.sy) * depthFrac;
  const qmx = mx + (center.sx - mx) * (depthFrac * 1.18);
  const qmy = my + (center.sy - my) * (depthFrac * 1.18);

  ctx.fillStyle = fillStyle;
  ctx.beginPath();
  ctx.moveTo(p1.sx, p1.sy);
  ctx.lineTo(p2.sx, p2.sy);
  ctx.lineTo(q2x, q2y);
  ctx.quadraticCurveTo(qmx, qmy, q1x, q1y);
  ctx.closePath();
  ctx.fill();
}

function drawCoastalEdge(ctx, p1, p2, center, z, animTime, phase, staticOnly = false) {
  const lerpPt = (a, b, t) => ({ sx: a.sx + (b.sx - a.sx) * t, sy: a.sy + (b.sy - a.sy) * t });
  const midEdge = lerpPt(p1, p2, 0.5);

  // 1. Haut-fond de sable immergé turquoise clair à bord courbé doux
  drawEdgeBlendRibbon(ctx, p1, p2, center, 0.42, 'rgba(146, 220, 208, 0.46)');

  // 2. Frange sablonneuse humide collée à la rive (courbe organique)
  drawEdgeBlendRibbon(ctx, p1, p2, center, 0.16, 'rgba(232, 210, 158, 0.52)');

  if (staticOnly) return;

  // 3. Vague d'écume blanche animée avançant et reculant doucement
  const wave = Math.sin(animTime * 1.8 + phase);
  const fDepth = 0.17 + wave * 0.065;
  const f1 = lerpPt(p1, center, fDepth);
  const f2 = lerpPt(p2, center, fDepth);
  const fMid = lerpPt(midEdge, center, fDepth + 0.065 + Math.cos(animTime * 1.4 + phase) * 0.025);

  ctx.strokeStyle = `rgba(246, 252, 255, ${(0.58 + 0.24 * (wave * 0.5 + 0.5)).toFixed(2)})`;
  ctx.lineWidth = Math.max(1.0, 2.0 * z);
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(f1.sx, f1.sy);
  ctx.quadraticCurveTo(fMid.sx, fMid.sy, f2.sx, f2.sy);
  ctx.stroke();
}

export function drawTerrainTile(ctx, tile, cam, animTime, staticOnly = false, sim = null) {
  const z = cam.zoom;
  const d = getFootprintDiamond(tile.gx, tile.gy, 1, 1, cam);
  const center = gridToScreen(tile.gx, tile.gy, cam);
  const fill = getTileFillColor(tile, sim);

  // E3 : Remplissage sans quadrillage visible avec lineJoin='round'
  ctx.fillStyle = fill;
  diamondPath(ctx, d.top, d.right, d.bottom, d.left);
  ctx.fill();
  ctx.strokeStyle = fill;
  ctx.lineJoin = 'round';
  ctx.lineWidth = Math.max(0.85, 0.9 * Math.min(1.2, z));
  ctx.stroke();

  const seed = tile.detailSeed ?? (tile.gx * 73856093) ^ (tile.gy * 19349663);

  // --- MER ÉGÉE : PROFONDEUR SOYEUSE & ANSES ARRONDIES ---
  if (tile.terrain === TERRAIN.WATER || tile.terrain === TERRAIN.COAST) {
    const cm = tile.coastMask || 0;
    const phase = tile.gx * 0.62 + tile.gy * 0.51;
    if (cm & 1) drawCoastalEdge(ctx, d.top, d.right, center, z, animTime, phase, staticOnly);
    if (cm & 2) drawCoastalEdge(ctx, d.right, d.bottom, center, z, animTime, phase + 1.1, staticOnly);
    if (cm & 4) drawCoastalEdge(ctx, d.bottom, d.left, center, z, animTime, phase + 2.2, staticOnly);
    if (cm & 8) drawCoastalEdge(ctx, d.left, d.top, center, z, animTime, phase + 3.3, staticOnly);

    // Congés courbés généreux dans les angles concaves d'anses (r ≈ 0.44 tuile -> zéro dent de scie !)
    if (cm) {
      const roundConcave = (corner, pA, pB) => {
        const mA = { sx: corner.sx + (pA.sx - corner.sx) * 0.44, sy: corner.sy + (pA.sy - corner.sy) * 0.44 };
        const mB = { sx: corner.sx + (pB.sx - corner.sx) * 0.44, sy: corner.sy + (pB.sy - corner.sy) * 0.44 };
        const ctrl = { sx: corner.sx + (center.sx - corner.sx) * 0.24, sy: corner.sy + (center.sy - corner.sy) * 0.24 };
        ctx.fillStyle = PALETTE.sandBase;
        ctx.beginPath();
        ctx.moveTo(corner.sx, corner.sy);
        ctx.lineTo(mA.sx, mA.sy);
        ctx.quadraticCurveTo(ctrl.sx, ctrl.sy, mB.sx, mB.sy);
        ctx.closePath();
        ctx.fill();

        // Liseré de sable humide courbé le long de l'anse arrondie
        ctx.strokeStyle = 'rgba(186, 155, 98, 0.45)';
        ctx.lineWidth = Math.max(1.0, 2.2 * z);
        ctx.beginPath();
        ctx.moveTo(mA.sx, mA.sy);
        ctx.quadraticCurveTo(ctrl.sx, ctrl.sy, mB.sx, mB.sy);
        ctx.stroke();
      };
      if ((cm & 1) && (cm & 8)) roundConcave(d.top, d.left, d.right);
      if ((cm & 1) && (cm & 2)) roundConcave(d.right, d.top, d.bottom);
      if ((cm & 2) && (cm & 4)) roundConcave(d.bottom, d.right, d.left);
      if ((cm & 4) && (cm & 8)) roundConcave(d.left, d.bottom, d.top);
    }

    if (staticOnly) return;

    // Houle douce & reflets solaires courbés (fallback sans cache)
    if (z >= 0.42) {
      const depth = tile.waterDepth || 4;
      const wavePhase = animTime * 1.9 + tile.gx * 0.55 + tile.gy * 0.48;
      const waveShift = Math.sin(wavePhase) * 3.0 * z;
      const waveAlpha = 0.16 + 0.14 * Math.sin(wavePhase * 0.85 + (tile.variant || 0.5) * 6.28);

      ctx.strokeStyle =
        depth <= 2
          ? `rgba(202, 245, 252, ${(waveAlpha + 0.12).toFixed(2)})`
          : `rgba(118, 196, 235, ${waveAlpha.toFixed(2)})`;
      ctx.lineWidth = Math.max(0.7, 1.15 * z);
      ctx.beginPath();
      ctx.moveTo(center.sx - 8 * z + waveShift, center.sy - 0.5 * z);
      ctx.quadraticCurveTo(
        center.sx - 1.5 * z + waveShift,
        center.sy - 2.6 * z,
        center.sx + 6.5 * z + waveShift,
        center.sy - 0.2 * z
      );
      ctx.stroke();

      const glintPhase = Math.sin(animTime * 2.6 + (seed % 97) * 0.37);
      if (glintPhase > 0.78) {
        const gAlpha = ((glintPhase - 0.78) / 0.22) * 0.38;
        const gxOff = (seedRand(seed, 1) - 0.5) * 18 * z;
        const gyOff = (seedRand(seed, 2) - 0.5) * 8 * z;
        ctx.strokeStyle = `rgba(235, 250, 255, ${gAlpha.toFixed(2)})`;
        ctx.lineWidth = Math.max(0.75, 1.2 * z);
        ctx.beginPath();
        ctx.moveTo(center.sx + gxOff - 4 * z, center.sy + gyOff);
        ctx.quadraticCurveTo(center.sx + gxOff, center.sy + gyOff - 1.2 * z, center.sx + gxOff + 4 * z, center.sy + gyOff);
        ctx.stroke();
      }
    }
    return;
  }

  // --- PLAGES DE SABLE : CAPS ARRONDIES, GALETS & TRANSITION HERBE DOUCE ---
  if (tile.terrain === TERRAIN.SAND) {
    const lwm = tile.landWaterMask || 0;
    if (lwm) {
      if (lwm & 1) drawEdgeBlendRibbon(ctx, d.top, d.right, center, 0.26, 'rgba(186, 155, 98, 0.40)');
      if (lwm & 2) drawEdgeBlendRibbon(ctx, d.right, d.bottom, center, 0.26, 'rgba(186, 155, 98, 0.40)');
      if (lwm & 4) drawEdgeBlendRibbon(ctx, d.bottom, d.left, center, 0.26, 'rgba(186, 155, 98, 0.40)');
      if (lwm & 8) drawEdgeBlendRibbon(ctx, d.left, d.top, center, 0.26, 'rgba(186, 155, 98, 0.40)');

      // Arrondit les pointes convexes de sable s'avançant dans la mer (r ≈ 0.40 tuile -> caps naturels !)
      const roundConvex = (corner, pA, pB) => {
        const mA = { sx: corner.sx + (pA.sx - corner.sx) * 0.40, sy: corner.sy + (pA.sy - corner.sy) * 0.40 };
        const mB = { sx: corner.sx + (pB.sx - corner.sx) * 0.40, sy: corner.sy + (pB.sy - corner.sy) * 0.40 };
        const ctrl = { sx: corner.sx + (center.sx - corner.sx) * 0.30, sy: corner.sy + (center.sy - corner.sy) * 0.30 };
        ctx.fillStyle = PALETTE.waterShallow;
        ctx.beginPath();
        ctx.moveTo(corner.sx, corner.sy);
        ctx.lineTo(mA.sx, mA.sy);
        ctx.quadraticCurveTo(ctrl.sx, ctrl.sy, mB.sx, mB.sy);
        ctx.closePath();
        ctx.fill();

        // Haut-fond clair immergé en bordure du cap arrondi
        ctx.strokeStyle = 'rgba(146, 220, 208, 0.62)';
        ctx.lineWidth = Math.max(1.2, 2.8 * z);
        ctx.beginPath();
        ctx.moveTo(mA.sx, mA.sy);
        ctx.quadraticCurveTo(ctrl.sx, ctrl.sy, mB.sx, mB.sy);
        ctx.stroke();
      };
      if ((lwm & 1) && (lwm & 8)) roundConvex(d.top, d.left, d.right);
      if ((lwm & 1) && (lwm & 2)) roundConvex(d.right, d.top, d.bottom);
      if ((lwm & 2) && (lwm & 4)) roundConvex(d.bottom, d.right, d.left);
      if ((lwm & 4) && (lwm & 8)) roundConvex(d.left, d.bottom, d.top);
    }

    // Fondu herbe douce côté terre sur les plages intérieures
    if (sim && typeof sim.getTile === 'function') {
      const edges = [
        [0, -1, d.top, d.right],
        [1, 0, d.right, d.bottom],
        [0, 1, d.bottom, d.left],
        [-1, 0, d.left, d.top],
      ];
      for (let e = 0; e < 4; e++) {
        const [dx, dy, p1, p2] = edges[e];
        const nt = sim.getTile(tile.gx + dx, tile.gy + dy);
        if (nt && (nt.terrain === TERRAIN.GRASS || nt.terrain === TERRAIN.TREES || nt.terrain === TERRAIN.FERTILE)) {
          drawEdgeBlendRibbon(ctx, p1, p2, center, 0.24, 'rgba(158, 178, 94, 0.34)');
        }
      }
    }

    if (z >= 0.5) {
      const r1 = seedRand(seed, 3);
      if (r1 > 0.46) {
        const ox = (seedRand(seed, 4) - 0.5) * 18 * z;
        const oy = (seedRand(seed, 5) - 0.5) * 8 * z;
        ctx.fillStyle = PALETTE.pebbleDark;
        fillEllipse(ctx, center.sx + ox, center.sy + oy, 2.2 * z, 1.05 * z, 0.2);
        ctx.fillStyle = PALETTE.pebbleLight;
        fillEllipse(ctx, center.sx + ox - 0.4 * z, center.sy + oy - 0.25 * z, 1.2 * z, 0.6 * z, 0.2);
        fillEllipse(ctx, center.sx + ox + 3.4 * z, center.sy + oy + 1.1 * z, 1.4 * z, 0.7 * z, -0.1);
      }
      if (!lwm && r1 < 0.24) {
        const ox = (seedRand(seed, 6) - 0.5) * 14 * z;
        const oy = (seedRand(seed, 7) - 0.5) * 6 * z;
        ctx.strokeStyle = '#9aa85c';
        ctx.lineWidth = Math.max(0.7, 1.0 * z);
        ctx.beginPath();
        ctx.moveTo(center.sx + ox, center.sy + oy);
        ctx.quadraticCurveTo(center.sx + ox - 2 * z, center.sy + oy - 3 * z, center.sx + ox - 3.6 * z, center.sy + oy - 4.4 * z);
        ctx.moveTo(center.sx + ox, center.sy + oy);
        ctx.quadraticCurveTo(center.sx + ox + 1.5 * z, center.sy + oy - 3.2 * z, center.sx + ox + 2.8 * z, center.sy + oy - 4.6 * z);
        ctx.stroke();
      }
    }
    return;
  }

  // Note : TERRAIN.TREES partage le fond continu de prairie (zéro marche en losange sombre).
  // L'ombre douce et moussue du sous-bois est peinte dans l'atlas d'arbres en ellipses fondues.
  if (tile.terrain === TERRAIN.TREES) {
    return;
  }

  // --- TERRES FERTILES ALLUVIALES (ZÉRO OVALE RÉPÉTITIF : ONDES CONTINUES & PRAIRIE RICHE) ---
  if (tile.terrain === TERRAIN.FERTILE) {
    // Transition douce en bordure vers la prairie GRASS voisine
    if (sim && typeof sim.getTile === 'function') {
      const edges = [
        [0, -1, d.top, d.right],
        [1, 0, d.right, d.bottom],
        [0, 1, d.bottom, d.left],
        [-1, 0, d.left, d.top],
      ];
      for (let e = 0; e < 4; e++) {
        const [dx, dy, p1, p2] = edges[e];
        const nt = sim.getTile(tile.gx + dx, tile.gy + dy);
        if (nt && nt.terrain === TERRAIN.GRASS) {
          drawEdgeBlendRibbon(ctx, p1, p2, center, 0.34, 'rgba(148, 172, 86, 0.46)');
        }
      }
    }

    if (z >= 0.48) {
      const r = seedRand(seed, 24);
      // Fines touffes d'herbe grasse & trèfle épars (jamais de rayures ni de pois réguliers)
      if (r < 0.46) {
        const bx = center.sx + (seedRand(seed, 25) - 0.5) * 20 * z;
        const by = center.sy + (seedRand(seed, 26) - 0.5) * 8 * z;
        ctx.strokeStyle = r < 0.23 ? 'rgba(166, 198, 92, 0.52)' : 'rgba(72, 108, 38, 0.42)';
        ctx.lineWidth = Math.max(0.55, 0.85 * z);
        ctx.beginPath();
        ctx.moveTo(bx, by);
        ctx.quadraticCurveTo(bx - 1.5 * z, by - 2.6 * z, bx - 2.6 * z, by - 3.6 * z);
        ctx.moveTo(bx, by);
        ctx.quadraticCurveTo(bx + 0.4 * z, by - 3.0 * z, bx + 1.0 * z, by - 4.1 * z);
        ctx.moveTo(bx, by);
        ctx.quadraticCurveTo(bx + 1.8 * z, by - 2.0 * z, bx + 2.8 * z, by - 2.8 * z);
        ctx.stroke();
      } else if (r > 0.88) {
        // Quelques fleurettes sauvages (trèfle blanc / bouton d'or) dans la vallée fertile
        const fx = center.sx + (seedRand(seed, 27) - 0.5) * 18 * z;
        const fy = center.sy + (seedRand(seed, 28) - 0.5) * 7 * z;
        ctx.fillStyle = (seed & 1) === 0 ? '#f6f2dc' : '#efd35c';
        fillCircle(ctx, fx, fy, 1.0 * z);
        fillCircle(ctx, fx + 2.2 * z, fy - 0.7 * z, 0.75 * z);
      }
    }
    return;
  }

  // --- MICRO-TEXTURES DES PRAIRIES MÉDITERRANÉENNES (LOD zoom >= 0.52) ---
  if (tile.terrain === TERRAIN.GRASS && z >= 0.52) {
    const r = seedRand(seed, 10);
    if (r < 0.3) {
      const ox = (seedRand(seed, 11) - 0.5) * 20 * z;
      const oy = (seedRand(seed, 12) - 0.5) * 8 * z;
      const bx = center.sx + ox;
      const by = center.sy + oy;
      ctx.strokeStyle = r < 0.15 ? PALETTE.grassTuftLight : PALETTE.grassTuftDark;
      ctx.lineWidth = Math.max(0.55, 0.85 * z);
      ctx.beginPath();
      ctx.moveTo(bx, by);
      ctx.quadraticCurveTo(bx - 1.5 * z, by - 2.5 * z, bx - 2.7 * z, by - 3.4 * z);
      ctx.moveTo(bx, by);
      ctx.quadraticCurveTo(bx + 0.3 * z, by - 2.9 * z, bx + 0.8 * z, by - 4.0 * z);
      ctx.moveTo(bx, by);
      ctx.quadraticCurveTo(bx + 1.8 * z, by - 2.1 * z, bx + 2.9 * z, by - 2.9 * z);
      ctx.stroke();
    } else if (r > 0.88) {
      const ox = (seedRand(seed, 13) - 0.5) * 18 * z;
      const oy = (seedRand(seed, 14) - 0.5) * 7 * z;
      const flowerColors = ['#fbf7e6', '#eed15b', '#c6a2d6', '#dc6448'];
      ctx.fillStyle = flowerColors[seed & 3];
      fillCircle(ctx, center.sx + ox, center.sy + oy, 1.1 * z);
      fillCircle(ctx, center.sx + ox + 2.4 * z, center.sy + oy - 0.8 * z, 0.82 * z);
      fillCircle(ctx, center.sx + ox - 1.8 * z, center.sy + oy + 0.7 * z, 0.72 * z);
    } else if (r > 0.8 && (tile.moisture ?? 0.4) < 0.34) {
      const ox = (seedRand(seed, 15) - 0.5) * 18 * z;
      const oy = (seedRand(seed, 16) - 0.5) * 7 * z;
      ctx.fillStyle = PALETTE.pebbleDark;
      fillEllipse(ctx, center.sx + ox + 0.5 * z, center.sy + oy + 0.4 * z, 1.8 * z, 0.9 * z, 0.2);
      ctx.fillStyle = PALETTE.pebbleLight;
      fillEllipse(ctx, center.sx + ox, center.sy + oy, 1.6 * z, 0.8 * z, 0.2);
    }
  }
}

// ============================================================================
// MASSIFS CALCAIRES & MARBRE DU PENTÉLIQUE FUSIONNÉS (ZÉRO CUBES DE SUCRE / ZÉRO "X")
// ============================================================================

function getRockLevelMask(sim, tile, targetElev) {
  if (!sim || typeof sim.getTile !== 'function') {
    return targetElev <= 1 ? (tile.rockConnMask || 0) : (tile.rockMask || 0);
  }
  const dirs = [
    [0, -1, 1],
    [1, 0, 2],
    [0, 1, 4],
    [-1, 0, 8],
  ];
  let mask = 0;
  for (let i = 0; i < 4; i++) {
    const [dx, dy, bit] = dirs[i];
    const nt = sim.getTile(tile.gx + dx, tile.gy + dy);
    if (
      nt &&
      (nt.terrain === TERRAIN.ROCK || nt.terrain === TERRAIN.MARBLE) &&
      (nt.elevation || 1) >= targetElev
    ) {
      mask |= bit;
    }
  }
  return mask;
}

function drawRockStratum(ctx, top, right, bottom, left, liftPx, colors, z, exposedMask, isMarble, seed) {
  // exposedMask : bit = 1 si un voisin du MÊME niveau (ou plus haut) existe de ce côté
  // -> on NE dessine les falaises et les bords que sur les faces EXPOSÉES !
  const tTop = { sx: top.sx, sy: top.sy - liftPx };
  const tRight = { sx: right.sx, sy: right.sy - liftPx };
  const tBottom = { sx: bottom.sx, sy: bottom.sy - liftPx };
  const tLeft = { sx: left.sx, sy: left.sy - liftPx };

  const hasS = (exposedMask & 4) !== 0; // face SW (tLeft -> tBottom)
  const hasE = (exposedMask & 2) !== 0; // face SE (tBottom -> tRight)
  const hasN = (exposedMask & 1) !== 0; // arête NE (tTop -> tRight)
  const hasW = (exposedMask & 8) !== 0; // arête NW (tLeft -> tTop)

  // Versant SW (gauche) baigné de soleil — dessiné uniquement si exposé
  if (!hasS) {
    ctx.fillStyle = colors.left;
    ctx.beginPath();
    ctx.moveTo(tLeft.sx, tLeft.sy);
    ctx.lineTo(tBottom.sx, tBottom.sy);
    ctx.lineTo(bottom.sx, bottom.sy);
    ctx.lineTo(left.sx, left.sy);
    ctx.closePath();
    ctx.fill();

    // Facette géologique taillée en biais
    if (liftPx > 5 * z) {
      const fMid = 0.38 + seedRand(seed, 71) * 0.28;
      const mxT = tLeft.sx + (tBottom.sx - tLeft.sx) * fMid;
      const myT = tLeft.sy + (tBottom.sy - tLeft.sy) * fMid;
      const mxB = left.sx + (bottom.sx - left.sx) * Math.min(0.92, fMid + 0.16);
      const myB = left.sy + (bottom.sy - left.sy) * Math.min(0.92, fMid + 0.16);
      ctx.fillStyle = isMarble ? 'rgba(255, 252, 244, 0.30)' : 'rgba(246, 236, 214, 0.24)';
      ctx.beginPath();
      ctx.moveTo(tLeft.sx, tLeft.sy);
      ctx.lineTo(mxT, myT);
      ctx.lineTo(mxB, myB);
      ctx.lineTo(left.sx, left.sy);
      ctx.closePath();
      ctx.fill();
    }

    // Strate horizontale sur le versant SW exposé
    if (z >= 0.5 && liftPx >= 6 * z) {
      const band = 0.45 + seedRand(seed, 73) * 0.16;
      ctx.strokeStyle = isMarble ? 'rgba(116, 132, 152, 0.32)' : 'rgba(84, 74, 58, 0.28)';
      ctx.lineWidth = Math.max(0.55, 0.8 * z);
      ctx.beginPath();
      ctx.moveTo(left.sx, left.sy - liftPx * band);
      ctx.lineTo(bottom.sx, bottom.sy - liftPx * band);
      ctx.stroke();
    }
  }

  // Versant SE (droit) dans l'ombre fraîche bleu-ardoise — dessiné uniquement si exposé
  if (!hasE) {
    ctx.fillStyle = colors.right;
    ctx.beginPath();
    ctx.moveTo(tBottom.sx, tBottom.sy);
    ctx.lineTo(tRight.sx, tRight.sy);
    ctx.lineTo(right.sx, right.sy);
    ctx.lineTo(bottom.sx, bottom.sy);
    ctx.closePath();
    ctx.fill();

    // Facette d'ombre rocheuse profonde
    if (liftPx > 5 * z) {
      const fMid = 0.42 + seedRand(seed, 72) * 0.26;
      const mxT = tBottom.sx + (tRight.sx - tBottom.sx) * fMid;
      const myT = tBottom.sy + (tRight.sy - tBottom.sy) * fMid;
      const mxB = bottom.sx + (right.sx - bottom.sx) * Math.max(0.08, fMid - 0.16);
      const myB = bottom.sy + (right.sy - bottom.sy) * Math.max(0.08, fMid - 0.16);
      ctx.fillStyle = isMarble ? 'rgba(78, 96, 122, 0.28)' : 'rgba(54, 48, 40, 0.24)';
      ctx.beginPath();
      ctx.moveTo(mxT, myT);
      ctx.lineTo(tRight.sx, tRight.sy);
      ctx.lineTo(right.sx, right.sy);
      ctx.lineTo(mxB, myB);
      ctx.closePath();
      ctx.fill();
    }

    // Strate horizontale + fissure verticale sur le versant SE exposé
    if (z >= 0.5 && liftPx >= 6 * z) {
      const band = 0.48 + seedRand(seed, 74) * 0.14;
      ctx.strokeStyle = isMarble ? 'rgba(72, 88, 112, 0.38)' : 'rgba(64, 58, 48, 0.34)';
      ctx.lineWidth = Math.max(0.55, 0.82 * z);
      ctx.beginPath();
      ctx.moveTo(bottom.sx, bottom.sy - liftPx * band);
      ctx.lineTo(right.sx, right.sy - liftPx * band);
      ctx.stroke();
    }
  }

  // Plateau supérieur continu : rempli + stroke de sa propre teinte pour sceller les joints sans ligne de grille !
  ctx.fillStyle = colors.top;
  diamondPath(ctx, tTop, tRight, tBottom, tLeft);
  ctx.fill();
  ctx.strokeStyle = colors.top;
  ctx.lineWidth = Math.max(0.8, 1.0 * Math.min(1.2, z));
  ctx.stroke();

  // Arêtes biseautées UNIQUEMENT sur les bords extérieurs exposés (zéro quadrillage interne !)
  if (z >= 0.48) {
    // Bord lumineux NW / SW exposé au soleil
    ctx.strokeStyle = isMarble ? 'rgba(255, 253, 245, 0.72)' : 'rgba(250, 242, 224, 0.44)';
    ctx.lineWidth = Math.max(0.75, 1.15 * z);
    ctx.beginPath();
    if (!hasW) {
      ctx.moveTo(tTop.sx, tTop.sy);
      ctx.lineTo(tLeft.sx, tLeft.sy);
    }
    if (!hasS) {
      ctx.moveTo(tLeft.sx, tLeft.sy);
      ctx.lineTo(tBottom.sx, tBottom.sy);
    }
    ctx.stroke();

    // Rebord d'ombre crête SE / NE exposé
    ctx.strokeStyle = isMarble ? 'rgba(98, 112, 132, 0.42)' : 'rgba(84, 76, 62, 0.36)';
    ctx.lineWidth = Math.max(0.65, 0.95 * z);
    ctx.beginPath();
    if (!hasE) {
      ctx.moveTo(tBottom.sx, tBottom.sy);
      ctx.lineTo(tRight.sx, tRight.sy);
    }
    if (!hasN) {
      ctx.moveTo(tTop.sx, tTop.sy);
      ctx.lineTo(tRight.sx, tRight.sy);
    }
    ctx.stroke();
  }

  return { tTop, tRight, tBottom, tLeft, hasS, hasE };
}

export function drawTerrainProp(ctx, tile, cam, sim = null) {
  const z = cam.zoom;
  const center = gridToScreen(tile.gx, tile.gy, cam);
  const seed = tile.detailSeed ?? (tile.gx * 73856093) ^ (tile.gy * 19349663);

  // --- MASSIFS CALCAIRES & CRÊTES DU PENTÉLIQUE SCULPTÉS (~1.35× PLUS HAUTS, VEINES CONTINUES) ---
  if (tile.terrain === TERRAIN.ROCK || tile.terrain === TERRAIN.MARBLE) {
    const isMarble = tile.terrain === TERRAIN.MARBLE;
    const elev = Math.max(1, Math.min(3, tile.elevation || 1));
    const wave = worldSmoothWave(tile.gx || 0, tile.gy || 0);
    const wave2 = worldSmoothWave((tile.gx || 0) * 1.3 + 9, (tile.gy || 0) * 1.1 - 5);

    const m1 = getRockLevelMask(sim, tile, 1);
    const padN1 = m1 & 1 ? -0.025 : 0.07;
    const padE1 = m1 & 2 ? -0.025 : 0.07;
    const padS1 = m1 & 4 ? -0.025 : 0.07;
    const padW1 = m1 & 8 ? -0.025 : 0.07;

    const baseD = getFootprintDiamond(
      tile.gx + padW1,
      tile.gy + padN1,
      1 - padW1 - padE1,
      1 - padN1 - padS1,
      cam
    );

    // Ombre portée dramatique bleu-ardoise vers le Sud-Est sur l'herbe adjacente
    if (!(m1 & 2) || !(m1 & 4)) {
      const shOff = (7.5 + elev * 4.4) * z;
      ctx.fillStyle = 'rgba(22, 36, 52, 0.26)';
      ctx.beginPath();
      ctx.moveTo(baseD.right.sx, baseD.right.sy);
      ctx.lineTo(baseD.right.sx + shOff * 1.24, baseD.right.sy + shOff * 0.48);
      ctx.lineTo(baseD.bottom.sx + shOff * 0.92, baseD.bottom.sy + shOff * 0.56);
      ctx.lineTo(baseD.bottom.sx, baseD.bottom.sy);
      ctx.closePath();
      ctx.fill();
    }

    // Palette géologique riche (crème Pentélique, ocre miel pâle & perle-ardoise fraîche)
    const mTop1 = wave2 > 0.62 ? lerpRgbStr([222, 214, 198], [234, 226, 210], wave) : lerpRgbStr([216, 220, 224], [234, 229, 218], wave);
    const rTop1 = lerpRgbStr([206, 194, 170], [224, 212, 188], wave);

    const h1 = 13.0 * z;
    const s1 = drawRockStratum(
      ctx,
      baseD.top,
      baseD.right,
      baseD.bottom,
      baseD.left,
      h1,
      isMarble
        ? { top: mTop1, left: PALETTE.marbleLeft, right: PALETTE.marbleRight }
        : { top: rTop1, left: PALETTE.rockLeft, right: PALETTE.rockRight },
      z,
      m1,
      isMarble,
      seed + 1
    );

    let topQuad = s1;
    let totalLift = h1;
    let topMask = m1;

    // Strate 2 : Escarpement intermédiaire massif (fusionne elev >= 2) + ombre projetée sur Strate 1
    if (elev >= 2) {
      const m2 = getRockLevelMask(sim, tile, 2);
      const padN2 = m2 & 1 ? -0.025 : 0.14;
      const padE2 = m2 & 2 ? -0.025 : 0.14;
      const padS2 = m2 & 4 ? -0.025 : 0.14;
      const padW2 = m2 & 8 ? -0.025 : 0.14;
      const midBase = getFootprintDiamond(
        tile.gx + padW2,
        tile.gy + padN2,
        1 - padW2 - padE2,
        1 - padN2 - padS2,
        cam
      );
      const liftShift = h1 * 0.94;
      const shiftPt = (p) => ({ sx: p.sx, sy: p.sy - liftShift });
      // Ombre portée du gradin 2 sur la terrasse 1 côté SE
      if (!(m2 & 2)) {
        const shR = shiftPt(midBase.right);
        const shB = shiftPt(midBase.bottom);
        ctx.fillStyle = 'rgba(26, 40, 58, 0.22)';
        ctx.beginPath();
        ctx.moveTo(shR.sx, shR.sy);
        ctx.lineTo(shR.sx + 7.5 * z, shR.sy + 3.0 * z);
        ctx.lineTo(shB.sx + 6.5 * z, shB.sy + 3.6 * z);
        ctx.lineTo(shB.sx, shB.sy);
        ctx.closePath();
        ctx.fill();
      }
      const h2 = 13.8 * z;
      const mTop2 = wave2 > 0.55 ? lerpRgbStr([230, 224, 210], [242, 236, 222], wave) : lerpRgbStr([222, 226, 232], [238, 234, 224], wave);
      const rTop2 = lerpRgbStr([216, 205, 182], [232, 220, 198], wave);
      topQuad = drawRockStratum(
        ctx,
        shiftPt(midBase.top),
        shiftPt(midBase.right),
        shiftPt(midBase.bottom),
        shiftPt(midBase.left),
        h2,
        isMarble
          ? { top: mTop2, left: '#dcd4c4', right: '#75859d' }
          : { top: rTop2, left: '#c8baa0', right: '#857d70' },
        z,
        m2,
        isMarble,
        seed + 2
      );
      totalLift = liftShift + h2;
      topMask = m2;
    }

    // Strate 3 : Crête sommitale sculptée (fusionne elev >= 3)
    if (elev >= 3) {
      const m3 = getRockLevelMask(sim, tile, 3);
      const padN3 = m3 & 1 ? -0.025 : 0.2;
      const padE3 = m3 & 2 ? -0.025 : 0.2;
      const padS3 = m3 & 4 ? -0.025 : 0.2;
      const padW3 = m3 & 8 ? -0.025 : 0.2;
      const cragBase = getFootprintDiamond(
        tile.gx + padW3,
        tile.gy + padN3,
        1 - padW3 - padE3,
        1 - padN3 - padS3,
        cam
      );
      const liftShift = totalLift * 0.96;
      const shiftPt = (p) => ({ sx: p.sx, sy: p.sy - liftShift });
      if (!(m3 & 2)) {
        const shR = shiftPt(cragBase.right);
        const shB = shiftPt(cragBase.bottom);
        ctx.fillStyle = 'rgba(26, 40, 58, 0.22)';
        ctx.beginPath();
        ctx.moveTo(shR.sx, shR.sy);
        ctx.lineTo(shR.sx + 6.8 * z, shR.sy + 2.8 * z);
        ctx.lineTo(shB.sx + 5.8 * z, shB.sy + 3.2 * z);
        ctx.lineTo(shB.sx, shB.sy);
        ctx.closePath();
        ctx.fill();
      }
      const h3 = 12.2 * z;
      const mTop3 = lerpRgbStr([236, 230, 218], [248, 244, 234], wave);
      const rTop3 = lerpRgbStr([224, 214, 194], [238, 228, 208], wave);
      topQuad = drawRockStratum(
        ctx,
        shiftPt(cragBase.top),
        shiftPt(cragBase.right),
        shiftPt(cragBase.bottom),
        shiftPt(cragBase.left),
        h3,
        isMarble
          ? { top: mTop3, left: '#e3dcd0', right: '#6b7c96' }
          : { top: rTop3, left: '#d0c4aa', right: '#8c8376' },
        z,
        m3,
        isMarble,
        seed + 3
      );
      totalLift = liftShift + h3;
      topMask = m3;
    }

    // Détails géologiques picturaux : veines minérales fluides multi-tuiles, fissures profondes, éboulis & romarin
    if (z >= 0.45) {
      const topCx = (topQuad.tLeft.sx + topQuad.tRight.sx) * 0.5;
      const topCy = (topQuad.tTop.sy + topQuad.tBottom.sy) * 0.5;
      const detailRoll = seedRand(seed, 80);

      if (isMarble) {
        // Fissures géologiques irrégulières sur le plateau (remplace les taches ovales répétitives)
        if (detailRoll < 0.42) {
          const fx = topCx + (seedRand(seed, 81) - 0.5) * 14 * z;
          const fy = topCy + (seedRand(seed, 82) - 0.5) * 5 * z;
          const dir = seedRand(seed, 83) > 0.5 ? 1 : -1;
          ctx.strokeStyle = 'rgba(84, 98, 122, 0.34)';
          ctx.lineWidth = Math.max(0.65, 1.0 * z);
          ctx.beginPath();
          ctx.moveTo(fx - 7.5 * z * dir, fy - 1.6 * z);
          ctx.lineTo(fx - 1.8 * z * dir, fy + 0.9 * z);
          ctx.lineTo(fx + 3.2 * z * dir, fy - 0.8 * z);
          ctx.lineTo(fx + 8.0 * z * dir, fy + 1.8 * z);
          ctx.stroke();

          ctx.strokeStyle = 'rgba(255, 252, 244, 0.48)';
          ctx.lineWidth = Math.max(0.45, 0.7 * z);
          ctx.beginPath();
          ctx.moveTo(fx - 7.5 * z * dir, fy - 2.3 * z);
          ctx.lineTo(fx - 1.8 * z * dir, fy + 0.2 * z);
          ctx.lineTo(fx + 3.2 * z * dir, fy - 1.5 * z);
          ctx.stroke();
        }

        // Veines continues de marbre du Pentélique alignées sur une onde géologique fluide (zéro tiret isolé !)
        const veinBand = Math.sin((tile.gx * 0.62 - tile.gy * 0.44) + wave * 1.4);
        if (Math.abs(veinBand) < 0.55) {
          const shiftY = veinBand * 6.5 * z;
          ctx.strokeStyle = veinBand > 0 ? PALETTE.marbleVeinBlue : PALETTE.marbleVeinGold;
          ctx.lineWidth = Math.max(0.9, 1.8 * z);
          ctx.beginPath();
          ctx.moveTo(topQuad.tLeft.sx + 2 * z, topQuad.tLeft.sy + shiftY * 0.5);
          ctx.quadraticCurveTo(topCx, topCy + shiftY - 2.2 * z, topQuad.tRight.sx - 2 * z, topQuad.tRight.sy + shiftY * 0.4);
          ctx.stroke();

          ctx.strokeStyle = 'rgba(255, 253, 246, 0.45)';
          ctx.lineWidth = Math.max(0.55, 0.9 * z);
          ctx.beginPath();
          ctx.moveTo(topQuad.tLeft.sx + 4 * z, topQuad.tLeft.sy + shiftY * 0.5 - 1.2 * z);
          ctx.quadraticCurveTo(topCx, topCy + shiftY - 3.4 * z, topQuad.tRight.sx - 4 * z, topQuad.tRight.sy + shiftY * 0.4 - 1.2 * z);
          ctx.stroke();
        }

        // Éclats d'éboulis anguleux épars près des bordures exposées
        if ((!(topMask & 2) || !(topMask & 4)) && detailRoll > 0.68) {
          const sx1 = topQuad.tBottom.sx + (seedRand(seed, 84) - 0.5) * 10 * z;
          const sy1 = topQuad.tBottom.sy - 2.8 * z;
          ctx.fillStyle = '#e9e2d2';
          ctx.beginPath();
          ctx.moveTo(sx1 - 2.2 * z, sy1);
          ctx.lineTo(sx1 + 0.4 * z, sy1 - 1.6 * z);
          ctx.lineTo(sx1 + 2.4 * z, sy1 + 0.3 * z);
          ctx.lineTo(sx1 - 0.6 * z, sy1 + 1.3 * z);
          ctx.closePath();
          ctx.fill();
        }

        // Fissures & veines descendant le long des falaises SE/SW exposées
        if (!(topMask & 2) && detailRoll < 0.65) {
          ctx.strokeStyle = 'rgba(54, 70, 96, 0.48)';
          ctx.lineWidth = Math.max(0.7, 1.15 * z);
          ctx.beginPath();
          ctx.moveTo(topQuad.tBottom.sx + 5 * z, topQuad.tBottom.sy - 0.5 * z);
          ctx.lineTo(topQuad.tBottom.sx + 7.2 * z, topQuad.tBottom.sy + 4.8 * z);
          ctx.lineTo(topQuad.tBottom.sx + 4.8 * z, topQuad.tBottom.sy + Math.min(11.5 * z, totalLift * 0.45));
          ctx.stroke();
        }
      } else {
        // Calcaire : fractures anguleuses naturelles + éclats d'éboulis + crevasses sombres
        if (detailRoll < 0.44) {
          const fx = topCx + (seedRand(seed, 85) - 0.5) * 13 * z;
          const fy = topCy + (seedRand(seed, 86) - 0.5) * 5 * z;
          ctx.strokeStyle = 'rgba(92, 82, 66, 0.38)';
          ctx.lineWidth = Math.max(0.65, 1.0 * z);
          ctx.beginPath();
          ctx.moveTo(fx - 6.8 * z, fy + 1.2 * z);
          ctx.lineTo(fx - 1.2 * z, fy - 1.0 * z);
          ctx.lineTo(fx + 4.5 * z, fy + 0.8 * z);
          ctx.lineTo(fx + 7.4 * z, fy - 0.6 * z);
          ctx.stroke();
        }
        if ((!(topMask & 2) || !(topMask & 4)) && detailRoll > 0.70) {
          const sx1 = topQuad.tBottom.sx + (seedRand(seed, 87) - 0.5) * 9 * z;
          const sy1 = topQuad.tBottom.sy - 2.6 * z;
          ctx.fillStyle = '#cfc2a6';
          ctx.beginPath();
          ctx.moveTo(sx1 - 2.0 * z, sy1 + 0.2 * z);
          ctx.lineTo(sx1 + 0.6 * z, sy1 - 1.5 * z);
          ctx.lineTo(sx1 + 2.2 * z, sy1 + 0.5 * z);
          ctx.lineTo(sx1 - 0.4 * z, sy1 + 1.4 * z);
          ctx.closePath();
          ctx.fill();
        }
        if (!(topMask & 2) && detailRoll < 0.62) {
          ctx.strokeStyle = PALETTE.rockCrevice;
          ctx.lineWidth = Math.max(0.75, 1.15 * z);
          ctx.beginPath();
          ctx.moveTo(topQuad.tBottom.sx + 4.5 * z, topQuad.tBottom.sy + 1.0 * z);
          ctx.lineTo(topQuad.tBottom.sx + 6.8 * z, topQuad.tBottom.sy + Math.min(6.0 * z, totalLift * 0.28));
          ctx.lineTo(topQuad.tBottom.sx + 4.8 * z, topQuad.tBottom.sy + Math.min(11.0 * z, totalLift * 0.52));
          ctx.stroke();
        }
      }

      // Éboulis de blocs rocheux & touffes de romarin/maquis cramponnés aux rebords extérieurs
      if ((!(m1 & 4) || !(m1 & 2)) && detailRoll < 0.68) {
        const bx = !(m1 & 4) ? baseD.bottom.sx - 5.5 * z : baseD.right.sx + 1.5 * z;
        const by = !(m1 & 4) ? baseD.bottom.sy + 1.8 * z : baseD.right.sy + 2.4 * z;
        ctx.fillStyle = PALETTE.shadowSoft;
        fillEllipse(ctx, bx + 2.2 * z, by + 1.0 * z, 4.6 * z, 1.8 * z, 0.15);
        ctx.fillStyle = isMarble ? PALETTE.marbleRight : PALETTE.rockRight;
        fillEllipse(ctx, bx, by, 3.8 * z, 1.8 * z, 0.15);
        ctx.fillStyle = isMarble ? PALETTE.marbleTop : PALETTE.rockTop;
        fillEllipse(ctx, bx - 0.7 * z, by - 0.6 * z, 2.6 * z, 1.15 * z, 0.15);
        // Second caillou d'éboulis
        ctx.fillStyle = isMarble ? '#b6c0ce' : '#948b7a';
        fillEllipse(ctx, bx + 4.4 * z, by + 0.9 * z, 2.2 * z, 1.1 * z, -0.1);
      }

      // Touffe de romarin / maquis sauvage sur les replats de falaise exposés
      if ((!(topMask & 4) || !(topMask & 2)) && detailRoll > 0.7 && z >= 0.55) {
        const tx = topCx + (seedRand(seed, 86) - 0.5) * 9 * z;
        const ty = topCy + (seedRand(seed, 87) - 0.5) * 4 * z;
        ctx.fillStyle = PALETTE.cypressDark;
        fillEllipse(ctx, tx + 0.8 * z, ty - 0.6 * z, 2.4 * z, 1.5 * z, 0.1);
        ctx.fillStyle = PALETTE.shrubMid;
        fillEllipse(ctx, tx - 0.6 * z, ty - 1.2 * z, 2.0 * z, 1.3 * z, -0.15);
      }
    }
    return;
  }

  // --- FORÊTS MÉDITERRANÉENNES DENSES AVEC SOUS-BOIS FONDU SANS LOSANGE SOMBRE ---
  if (tile.terrain === TERRAIN.TREES) {
    const simplified = z < 0.44;
    const count = Math.max(3, Math.min(5, tile.treeCount || 4));

    // Halo de sous-bois moussu & ombré surdimensionné et ultra-doux (dépasse les bords de tuile -> zéro escalier !)
    if (!simplified) {
      ctx.fillStyle = 'rgba(56, 82, 32, 0.13)';
      fillEllipse(ctx, center.sx + 2 * z, center.sy + 1 * z, 36 * z, 17 * z, 0.08);
      ctx.fillStyle = 'rgba(46, 70, 26, 0.14)';
      fillEllipse(ctx, center.sx - 5 * z, center.sy - 1 * z, 24 * z, 11.5 * z, -0.12);
      ctx.fillStyle = 'rgba(46, 70, 26, 0.12)';
      fillEllipse(ctx, center.sx + 9 * z, center.sy + 2.5 * z, 22 * z, 10.5 * z, 0.15);
      if ((seed & 1) === 0) {
        ctx.fillStyle = 'rgba(128, 104, 62, 0.10)';
        fillEllipse(ctx, center.sx + (seedRand(seed, 28) - 0.5) * 14 * z, center.sy + 2 * z, 13 * z, 5.8 * z, 0.1);
      }
    }

    // Sous-bois dense (maquis fleuri + cailloux calcaires)
    if (!simplified) {
      const shrubCount = (seed & 1) === 0 ? 2 : 1;
      for (let m = 0; m < shrubCount; m++) {
        const sx = center.sx + (seedRand(seed, 30 + m * 3) - 0.5) * 32 * z;
        const sy = center.sy + (seedRand(seed, 31 + m * 3) - 0.5) * 14 * z;
        drawMaquisShrub(ctx, sx, sy, 0.88 + seedRand(seed, 32 + m * 3) * 0.36, z, seed + m);
      }
      if (seedRand(seed, 37) > 0.55) {
        const px = center.sx + (seedRand(seed, 38) - 0.5) * 26 * z;
        const py = center.sy + (seedRand(seed, 39) - 0.5) * 10 * z;
        ctx.fillStyle = PALETTE.pebbleDark;
        fillEllipse(ctx, px + 0.5 * z, py + 0.4 * z, 2.2 * z, 1.1 * z, 0.2);
        ctx.fillStyle = PALETTE.pebbleLight;
        fillEllipse(ctx, px, py, 1.8 * z, 0.9 * z, 0.2);
      }
    }

    // Arbres héros + compagnons plus grands et serrés pour former de vrais bois continus
    const trees = [];
    for (let i = 0; i < count; i++) {
      const rx = (seedRand(seed, 40 + i * 5) - 0.5) * 36;
      const ry = (seedRand(seed, 41 + i * 5) - 0.5) * 18;
      // 1 arbre "héros" majestueux + compagnons variés
      const sc = i === 0 ? 1.24 + seedRand(seed, 42) * 0.28 : 1.02 + seedRand(seed, 42 + i * 5) * 0.34;
      const spRand = seedRand(seed, 43 + i * 5);
      let species;
      if (tile.treeKind === 'cypress') {
        species = spRand < 0.54 ? 'cypress' : spRand < 0.84 ? 'pine' : 'olive';
      } else {
        species = spRand < 0.54 ? 'olive' : spRand < 0.84 ? 'pine' : 'cypress';
      }
      const treeSeed = (seed ^ (i * 2654435761)) >>> 0;
      trees.push({ dx: rx, dy: ry, s: sc, species, treeSeed });
    }
    trees.sort((a, b) => a.dy - b.dy);

    for (const tr of trees) {
      const px = center.sx + tr.dx * z;
      const py = center.sy + tr.dy * z;
      if (tr.species === 'cypress') {
        drawCypress(ctx, px, py, tr.s, z, simplified, tr.treeSeed);
      } else if (tr.species === 'pine') {
        drawStonePine(ctx, px, py, tr.s, z, simplified, tr.treeSeed);
      } else {
        drawOliveTree(ctx, px, py, tr.s, z, simplified, tr.treeSeed);
      }
    }
  }

  if (tile.hasGame && (!sim || !sim.getBuildingAt(tile.gx, tile.gy))) {
    drawWildGameHerd(ctx, tile, cam);
  }
}

/**
 * Harde de gibier méditerranéen (sangliers sauvages & daims) paissant sur les tuiles `tile.hasGame`.
 */
export function drawWildGameHerd(ctx, tile, cam) {
  const z = cam.zoom;
  const center = gridToScreen(tile.gx, tile.gy, cam);
  const seed = tile.detailSeed ?? ((tile.gx * 73856093) ^ (tile.gy * 19349663));
  const isDeer = seedRand(seed, 191) > 0.48;
  const count = 2 + (seedRand(seed, 192) > 0.55 ? 1 : 0);

  ctx.save();
  for (let i = 0; i < count; i++) {
    const ox = (seedRand(seed, 200 + i * 7) - 0.5) * 22 * z;
    const oy = (seedRand(seed, 201 + i * 7) - 0.5) * 9 * z;
    const dir = seedRand(seed, 202 + i * 7) > 0.5 ? 1 : -1;
    const sc = (0.85 + seedRand(seed, 203 + i * 7) * 0.25) * z;
    const px = center.sx + ox;
    const py = center.sy + oy;

    // Ombre douce au sol
    ctx.fillStyle = 'rgba(20, 34, 44, 0.28)';
    ctx.beginPath();
    ctx.ellipse(px + 0.8 * sc, py + 1.4 * sc, 4.4 * sc, 1.9 * sc, 0, 0, Math.PI * 2);
    ctx.fill();

    // Pattes
    ctx.strokeStyle = isDeer ? '#5a3d24' : '#3a2b20';
    ctx.lineWidth = Math.max(0.7, 1.05 * sc);
    ctx.beginPath();
    ctx.moveTo(px - 2.2 * sc, py - 0.8 * sc);
    ctx.lineTo(px - 2.4 * sc, py + 1.6 * sc);
    ctx.moveTo(px + 1.8 * sc, py - 0.8 * sc);
    ctx.lineTo(px + 2.0 * sc, py + 1.6 * sc);
    ctx.stroke();

    if (isDeer) {
      // Daim méditerranéen (pelage fauve-doré, cou fin, bois ramifiés)
      ctx.fillStyle = '#a87442';
      ctx.beginPath();
      ctx.ellipse(px, py - 1.8 * sc, 3.8 * sc, 2.0 * sc, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#c99762';
      ctx.beginPath();
      ctx.ellipse(px - dir * 0.4 * sc, py - 2.3 * sc, 2.4 * sc, 1.0 * sc, 0, 0, Math.PI * 2);
      ctx.fill();
      // Cou & tête
      const hx = px + dir * 3.6 * sc;
      const hy = py - 4.4 * sc;
      ctx.strokeStyle = '#9b6838';
      ctx.lineWidth = Math.max(1.1, 1.7 * sc);
      ctx.beginPath();
      ctx.moveTo(px + dir * 2.4 * sc, py - 2.2 * sc);
      ctx.lineTo(hx, hy);
      ctx.stroke();
      ctx.fillStyle = '#9b6838';
      ctx.beginPath();
      ctx.ellipse(hx + dir * 0.6 * sc, hy, 1.6 * sc, 1.1 * sc, 0, 0, Math.PI * 2);
      ctx.fill();
      // Petits bois sur le mâle (i === 0)
      if (i === 0 && z >= 0.55) {
        ctx.strokeStyle = '#6b4c2d';
        ctx.lineWidth = Math.max(0.55, 0.8 * sc);
        ctx.beginPath();
        ctx.moveTo(hx, hy - 0.8 * sc);
        ctx.lineTo(hx - dir * 0.6 * sc, hy - 3.0 * sc);
        ctx.moveTo(hx, hy - 1.5 * sc);
        ctx.lineTo(hx + dir * 1.1 * sc, hy - 2.8 * sc);
        ctx.stroke();
      }
    } else {
      // Sanglier sauvage (pelage brun-châtaigne, crinière sombre, petites défenses ivoire)
      ctx.fillStyle = '#684a34';
      ctx.beginPath();
      ctx.ellipse(px, py - 1.6 * sc, 4.0 * sc, 2.4 * sc, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#4c3424';
      ctx.beginPath();
      ctx.ellipse(px + dir * 0.4 * sc, py - 2.6 * sc, 2.8 * sc, 1.0 * sc, 0, 0, Math.PI * 2);
      ctx.fill();
      // Groin & tête
      const hx = px + dir * 3.5 * sc;
      const hy = py - 1.4 * sc;
      ctx.fillStyle = '#5c402c';
      ctx.beginPath();
      ctx.ellipse(hx, hy, 1.8 * sc, 1.4 * sc, 0, 0, Math.PI * 2);
      ctx.fill();
      // Défense ivoire
      ctx.strokeStyle = '#f2ead4';
      ctx.lineWidth = Math.max(0.55, 0.85 * sc);
      ctx.beginPath();
      ctx.moveTo(hx + dir * 1.1 * sc, hy + 0.3 * sc);
      ctx.lineTo(hx + dir * 2.1 * sc, hy - 0.7 * sc);
      ctx.stroke();
    }
  }
  ctx.restore();
}

// ============================================================================
// ROUTES ANTIQUES PAVÉES DE DALLES CALCAIRES, ACCOTEMENT DOUX & BARRAGES GRECS
// ============================================================================

function drawRoadSlabQuad(ctx, cx, cy, rx, ry, fill, z, bevel = true) {
  ctx.fillStyle = fill;
  ctx.beginPath();
  ctx.moveTo(cx, cy - ry);
  ctx.lineTo(cx + rx, cy);
  ctx.lineTo(cx, cy + ry);
  ctx.lineTo(cx - rx, cy);
  ctx.closePath();
  ctx.fill();

  ctx.strokeStyle = 'rgba(116, 102, 82, 0.42)';
  ctx.lineWidth = Math.max(0.45, 0.7 * z);
  ctx.stroke();

  if (bevel && z >= 0.72) {
    ctx.strokeStyle = 'rgba(255, 252, 242, 0.56)';
    ctx.lineWidth = Math.max(0.45, 0.65 * z);
    ctx.beginPath();
    ctx.moveTo(cx - rx * 0.82, cy - ry * 0.08);
    ctx.lineTo(cx, cy - ry * 0.84);
    ctx.lineTo(cx + rx * 0.45, cy - ry * 0.42);
    ctx.stroke();
  }
}

export function drawRoadTile(ctx, gx, gy, mask, isEntry, hasBlock, cam) {
  const z = cam.zoom;
  const d = getFootprintDiamond(gx, gy, 1, 1, cam);
  const c = gridToScreen(gx, gy, cam);

  const arms = [];
  if (mask & 1) arms.push({ dir: 1, sx: (d.top.sx + d.right.sx) * 0.5, sy: (d.top.sy + d.right.sy) * 0.5 });
  if (mask & 2) arms.push({ dir: 2, sx: (d.right.sx + d.bottom.sx) * 0.5, sy: (d.right.sy + d.bottom.sy) * 0.5 });
  if (mask & 4) arms.push({ dir: 4, sx: (d.bottom.sx + d.left.sx) * 0.5, sy: (d.bottom.sy + d.left.sy) * 0.5 });
  if (mask & 8) arms.push({ dir: 8, sx: (d.left.sx + d.top.sx) * 0.5, sy: (d.left.sy + d.top.sy) * 0.5 });

  const isPlaza = arms.length >= 3;
  const halfFrac = isPlaza ? 0.34 : 0.28;

  const innerDiamond = (f) => {
    const lp = (p) => ({ sx: c.sx + (p.sx - c.sx) * f, sy: c.sy + (p.sy - c.sy) * f });
    return { top: lp(d.top), right: lp(d.right), bottom: lp(d.bottom), left: lp(d.left) };
  };

  const fillBranchStrip = (arm, widthFrac, fillColor) => {
    let eA;
    let eB;
    if (arm.dir === 1) {
      eA = d.top;
      eB = d.right;
    } else if (arm.dir === 2) {
      eA = d.right;
      eB = d.bottom;
    } else if (arm.dir === 4) {
      eA = d.bottom;
      eB = d.left;
    } else {
      eA = d.left;
      eB = d.top;
    }
    const ex = (eB.sx - eA.sx) * widthFrac * 0.5;
    const ey = (eB.sy - eA.sy) * widthFrac * 0.5;
    ctx.fillStyle = fillColor;
    ctx.beginPath();
    ctx.moveTo(c.sx - ex, c.sy - ey);
    ctx.lineTo(arm.sx - ex, arm.sy - ey);
    ctx.lineTo(arm.sx + ex, arm.sy + ey);
    ctx.lineTo(c.sx + ex, c.sy + ey);
    ctx.closePath();
    ctx.fill();
  };

  const isDeadEnd = arms.length === 1;
  const drawHub = (frac, fillCol) => {
    ctx.fillStyle = fillCol;
    if (isDeadEnd) {
      // Terminaison en cul-de-sac pavé arrondi doux (zéro coupure brute rectangulaire)
      fillEllipse(ctx, c.sx, c.sy, frac * 31 * z, frac * 15.8 * z, 0);
    } else {
      const hd = innerDiamond(frac);
      diamondPath(ctx, hd.top, hd.right, hd.bottom, hd.left);
      ctx.fill();
    }
  };

  // 0. Bas-côté herbeux-terreux fondu dans la prairie
  drawHub(halfFrac + 0.24, PALETTE.roadVerge);
  for (const a of arms) fillBranchStrip(a, halfFrac * 2 + 0.36, PALETTE.roadVerge);

  // 1. Accotement de poussière calcaire chaude
  drawHub(halfFrac + 0.14, PALETTE.roadShoulder);
  for (const a of arms) fillBranchStrip(a, halfFrac * 2 + 0.22, PALETTE.roadShoulder);

  // 2. Bordure de pierres de taille
  const bdD = innerDiamond(halfFrac + 0.06);
  drawHub(halfFrac + 0.06, PALETTE.roadCurbShade);
  for (const a of arms) fillBranchStrip(a, halfFrac * 2 + 0.1, PALETTE.roadCurbShade);

  // 3. Lit de mortier & chaussée dallée calcaire
  drawHub(halfFrac, PALETTE.roadMortar);
  for (const a of arms) fillBranchStrip(a, halfFrac * 2, PALETTE.roadMortar);

  drawHub(halfFrac - 0.045, PALETTE.roadBase);
  for (const a of arms) fillBranchStrip(a, halfFrac * 2 - 0.07, PALETTE.roadBase);

  // 4. Dalles polygonales isométriques ajustées + pavés dispersés en bout d'impasse
  if (z >= 0.45) {
    const stonePalette = [PALETTE.roadStoneA, PALETTE.roadStoneB, PALETTE.roadStoneC, PALETTE.roadStoneD];
    const hash = Math.imul(gx + 17, 374761393) ^ Math.imul(gy + 31, 668265263);

    const slabRx = (isPlaza ? 4.4 : 3.9) * z;
    const slabRy = (isPlaza ? 2.2 : 1.95) * z;
    drawRoadSlabQuad(ctx, c.sx - 3.4 * z, c.sy - 0.2 * z, slabRx, slabRy, stonePalette[(hash + 0) & 3], z);
    drawRoadSlabQuad(ctx, c.sx + 3.4 * z, c.sy + 0.2 * z, slabRx, slabRy, stonePalette[(hash + 1) & 3], z);
    drawRoadSlabQuad(ctx, c.sx, c.sy - 2.0 * z, slabRx * 0.9, slabRy * 0.9, stonePalette[(hash + 2) & 3], z);
    drawRoadSlabQuad(ctx, c.sx, c.sy + 2.0 * z, slabRx * 0.9, slabRy * 0.9, stonePalette[(hash + 3) & 3], z);

    for (let i = 0; i < arms.length; i++) {
      const a = arms[i];
      for (const f of [0.46, 0.82]) {
        const bx = c.sx + (a.sx - c.sx) * f;
        const by = c.sy + (a.sy - c.sy) * f;
        const idx = (hash + i * 3 + (f > 0.6 ? 1 : 0)) & 3;
        drawRoadSlabQuad(ctx, bx - 1.8 * z, by - 0.7 * z, 3.2 * z, 1.6 * z, stonePalette[idx], z);
        drawRoadSlabQuad(ctx, bx + 1.8 * z, by + 0.7 * z, 3.2 * z, 1.6 * z, stonePalette[(idx + 2) & 3], z);
      }
    }

    // Quelques petits pavés épars sur le rebord d'impasse pour un fondu usé naturel
    if (isDeadEnd) {
      const a = arms[0];
      const ox = c.sx - (a.sx - c.sx) * 0.62;
      const oy = c.sy - (a.sy - c.sy) * 0.62;
      ctx.fillStyle = stonePalette[(hash + 1) & 3];
      fillEllipse(ctx, ox - 1.6 * z, oy + 0.4 * z, 2.2 * z, 1.1 * z, 0.15);
      ctx.fillStyle = stonePalette[(hash + 3) & 3];
      fillEllipse(ctx, ox + 2.2 * z, oy - 0.6 * z, 1.7 * z, 0.85 * z, -0.1);
    }

    if (z >= 0.6 && !isDeadEnd) {
      ctx.strokeStyle = PALETTE.roadCurb;
      ctx.lineWidth = Math.max(0.8, 1.25 * z);
      ctx.beginPath();
      if (!(mask & 8)) {
        ctx.moveTo(bdD.left.sx, bdD.left.sy);
        ctx.lineTo(bdD.top.sx, bdD.top.sy);
      }
      if (!(mask & 1)) {
        ctx.moveTo(bdD.top.sx, bdD.top.sy);
        ctx.lineTo(bdD.right.sx, bdD.right.sy);
      }
      ctx.stroke();
    }
  }

  // 5. Entrée Royale : propylée miniature d'accueil (chemins indépendants pour ombres/vasques/flammes)
  if (isEntry) {
    ctx.fillStyle = PALETTE.shadowCool;
    fillEllipse(ctx, c.sx - 8.8 * z, c.sy - 3.6 * z, 4.5 * z, 1.8 * z, 0.15);
    fillEllipse(ctx, c.sx + 12.0 * z, c.sy + 4.4 * z, 4.5 * z, 1.8 * z, 0.15);

    ctx.fillStyle = PALETTE.limeShade;
    ctx.fillRect(c.sx - 13.5 * z, c.sy - 5.2 * z, 6.2 * z, 2.4 * z);
    ctx.fillRect(c.sx + 7.3 * z, c.sy + 2.8 * z, 6.2 * z, 2.4 * z);

    drawDoricColumn(ctx, c.sx - 10.4 * z, c.sy - 4.5 * z, 16, 2.3, z);
    drawDoricColumn(ctx, c.sx + 10.4 * z, c.sy + 3.5 * z, 16, 2.3, z);

    ctx.fillStyle = PALETTE.goldBase;
    fillEllipse(ctx, c.sx - 10.4 * z, c.sy - 22.0 * z, 3.2 * z, 1.6 * z, 0);
    fillEllipse(ctx, c.sx + 10.4 * z, c.sy - 14.0 * z, 3.2 * z, 1.6 * z, 0);

    ctx.fillStyle = PALETTE.goldLight;
    fillCircle(ctx, c.sx - 10.4 * z, c.sy - 23.2 * z, 1.8 * z);
    fillCircle(ctx, c.sx + 10.4 * z, c.sy - 15.2 * z, 1.8 * z);
  }

  // 6. Barrage routier : colonnade miniature en marbre, balustrade terre cuite/bronze & bouclier solaire doré
  if (hasBlock) {
    drawDoricColumn(ctx, c.sx - 9.2 * z, c.sy - 1.2 * z, 11, 1.9, z);
    drawDoricColumn(ctx, c.sx + 9.2 * z, c.sy + 2.2 * z, 11, 1.9, z);

    ctx.strokeStyle = PALETTE.goldDark;
    ctx.lineWidth = Math.max(1.5, 2.2 * z);
    ctx.beginPath();
    ctx.moveTo(c.sx - 9.2 * z, c.sy - 4.2 * z);
    ctx.lineTo(c.sx + 9.2 * z, c.sy - 0.8 * z);
    ctx.stroke();

    ctx.strokeStyle = PALETTE.terracottaBase;
    ctx.lineWidth = Math.max(2.0, 3.0 * z);
    ctx.beginPath();
    ctx.moveTo(c.sx - 9.8 * z, c.sy - 8.2 * z);
    ctx.lineTo(c.sx + 9.8 * z, c.sy - 4.8 * z);
    ctx.stroke();

    ctx.fillStyle = PALETTE.goldLight;
    ctx.strokeStyle = PALETTE.goldDark;
    ctx.lineWidth = Math.max(0.8, 1.1 * z);
    ctx.beginPath();
    ctx.arc(c.sx, c.sy - 6.4 * z, 3.4 * z, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = PALETTE.terracottaDark;
    fillCircle(ctx, c.sx, c.sy - 6.4 * z, 1.2 * z);
  }
}

