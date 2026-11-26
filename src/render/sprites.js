import { TERRAIN } from '../data/constants.js';
import { GRASS_STOPS, PALETTE, SAND_STOPS, WATER_DEPTH_RGB } from './palette.js';
import { getFootprintDiamond, gridToScreen } from './iso.js';
import { diamondPath, drawDoricColumn, localToScreen } from './arch.js';
import { drawBuilding } from './buildingSprites.js';
import { drawWalker } from './walkerSprites.js';

export { drawBuilding, drawWalker, localToScreen };

// --- Helpers déterministes & interpolation chromatique continue (zéro damier) ---

function seedRand(seed, salt) {
  let h = Math.imul((seed | 0) ^ (salt * 374761393), 668265263);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

function lerpRgbStr(a, b, t) {
  const c = Math.max(0, Math.min(1, t));
  const r = Math.round(a[0] + (b[0] - a[0]) * c);
  const g = Math.round(a[1] + (b[1] - a[1]) * c);
  const bl = Math.round(a[2] + (b[2] - a[2]) * c);
  return `rgb(${r},${g},${bl})`;
}

function getContinuousGrassColor(tint, moisture) {
  const blend = Math.max(0, Math.min(1, moisture * 0.65 + (1 - tint) * 0.35));
  if (blend < 0.25) return lerpRgbStr(GRASS_STOPS.dry, GRASS_STOPS.warm, blend / 0.25);
  if (blend < 0.55) return lerpRgbStr(GRASS_STOPS.warm, GRASS_STOPS.mid, (blend - 0.25) / 0.3);
  if (blend < 0.8) return lerpRgbStr(GRASS_STOPS.mid, GRASS_STOPS.lush, (blend - 0.55) / 0.25);
  return lerpRgbStr(GRASS_STOPS.lush, GRASS_STOPS.rich, (blend - 0.8) / 0.2);
}

function getTileFillColor(tile) {
  if (tile._cachedTerrain === tile.terrain && tile._fillColor) {
    return tile._fillColor;
  }
  const tint = tile.tint ?? tile.variant ?? 0.5;
  const moisture = tile.moisture ?? 0.35;
  let fill = PALETTE.grassB;

  if (tile.terrain === TERRAIN.WATER || tile.terrain === TERRAIN.COAST) {
    const depth = Math.max(1, Math.min(4, tile.waterDepth || (tile.terrain === TERRAIN.COAST ? 1 : 4)));
    const base = WATER_DEPTH_RGB[depth];
    const delta = (tint - 0.5) * 14;
    const r = Math.max(0, Math.min(255, Math.round(base[0] + delta * 0.5)));
    const g = Math.max(0, Math.min(255, Math.round(base[1] + delta * 0.7)));
    const b = Math.max(0, Math.min(255, Math.round(base[2] + delta * 0.8)));
    fill = `rgb(${r},${g},${b})`;
  } else if (tile.terrain === TERRAIN.SAND) {
    fill =
      tint < 0.5
        ? lerpRgbStr(SAND_STOPS.warm, SAND_STOPS.base, tint * 2)
        : lerpRgbStr(SAND_STOPS.base, SAND_STOPS.light, (tint - 0.5) * 2);
  } else if (tile.terrain === TERRAIN.GRASS || tile.terrain === TERRAIN.TREES) {
    fill = getContinuousGrassColor(tint, moisture);
  } else if (tile.terrain === TERRAIN.FERTILE) {
    fill = lerpRgbStr([92, 138, 46], [116, 162, 58], tint);
  } else if (tile.terrain === TERRAIN.ROCK) {
    fill = lerpRgbStr([198, 188, 166], [216, 206, 184], tint);
  } else if (tile.terrain === TERRAIN.MARBLE) {
    fill = lerpRgbStr([218, 212, 198], [234, 229, 218], tint);
  }

  tile._cachedTerrain = tile.terrain;
  tile._fillColor = fill;
  return fill;
}

// --- Végétation méditerranéenne peinte (Cyprès multicouches, Oliviers sculptés, Maquis) ---

function drawMaquisShrub(ctx, sx, sy, scale, z) {
  const s = scale * z;
  ctx.fillStyle = PALETTE.shadowSoft;
  ctx.beginPath();
  ctx.ellipse(sx + 2.2 * s, sy + 0.8 * s, 4.2 * s, 1.8 * s, 0.1, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = PALETTE.shrubDark;
  ctx.beginPath();
  ctx.arc(sx + 1.2 * s, sy - 1.6 * s, 2.8 * s, 0, Math.PI * 2);
  ctx.arc(sx - 1.6 * s, sy - 1.4 * s, 2.5 * s, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = PALETTE.shrubLight;
  ctx.beginPath();
  ctx.arc(sx - 0.8 * s, sy - 2.6 * s, 2.1 * s, 0, Math.PI * 2);
  ctx.fill();
}

function drawCypress(ctx, sx, sy, scale, z, simplified = false) {
  const s = scale * z;

  // Ombre portée directionnelle (soleil NO -> ombre SE)
  ctx.fillStyle = PALETTE.shadow;
  ctx.beginPath();
  ctx.ellipse(sx + 5.8 * s, sy + 1.4 * s, 6.2 * s, 2.3 * s, 0.22, 0, Math.PI * 2);
  ctx.fill();

  if (simplified) {
    ctx.fillStyle = PALETTE.cypressDark;
    ctx.beginPath();
    ctx.moveTo(sx, sy - 23 * s);
    ctx.lineTo(sx + 3.6 * s, sy - 2.5 * s);
    ctx.lineTo(sx - 3.6 * s, sy - 2.5 * s);
    ctx.closePath();
    ctx.fill();
    return;
  }

  // Tronc fin chaud
  ctx.fillStyle = PALETTE.trunk;
  ctx.fillRect(sx - 1.0 * s, sy - 4.2 * s, 2.0 * s, 4.6 * s);

  // Strate 1 : silhouette globale sombre ombrée à droite
  ctx.fillStyle = PALETTE.cypressShadow;
  ctx.beginPath();
  ctx.moveTo(sx + 0.3 * s, sy - 25.5 * s);
  ctx.quadraticCurveTo(sx + 5.6 * s, sy - 14.5 * s, sx + 4.0 * s, sy - 4.2 * s);
  ctx.quadraticCurveTo(sx + 0.5 * s, sy - 2.0 * s, sx - 3.6 * s, sy - 4.0 * s);
  ctx.quadraticCurveTo(sx - 5.4 * s, sy - 14.0 * s, sx + 0.3 * s, sy - 25.5 * s);
  ctx.fill();

  // Strate 2 : cœur cyprès moyen
  ctx.fillStyle = PALETTE.cypressMid;
  ctx.beginPath();
  ctx.moveTo(sx - 0.1 * s, sy - 24.5 * s);
  ctx.quadraticCurveTo(sx + 3.4 * s, sy - 14.5 * s, sx + 1.9 * s, sy - 4.8 * s);
  ctx.quadraticCurveTo(sx - 0.8 * s, sy - 3.2 * s, sx - 3.4 * s, sy - 4.8 * s);
  ctx.quadraticCurveTo(sx - 4.8 * s, sy - 13.8 * s, sx - 0.1 * s, sy - 24.5 * s);
  ctx.fill();

  // Strate 3 : flanc gauche baigné de soleil
  ctx.fillStyle = PALETTE.cypressLight;
  ctx.beginPath();
  ctx.moveTo(sx - 0.4 * s, sy - 23.0 * s);
  ctx.quadraticCurveTo(sx - 4.2 * s, sy - 13.5 * s, sx - 2.4 * s, sy - 5.4 * s);
  ctx.quadraticCurveTo(sx - 0.2 * s, sy - 10.5 * s, sx - 0.4 * s, sy - 23.0 * s);
  ctx.fill();

  // Touches de cime lumineuse
  ctx.fillStyle = PALETTE.cypressTip;
  ctx.beginPath();
  ctx.moveTo(sx - 0.2 * s, sy - 25.0 * s);
  ctx.quadraticCurveTo(sx - 2.1 * s, sy - 18.5 * s, sx - 1.1 * s, sy - 13.5 * s);
  ctx.quadraticCurveTo(sx + 0.2 * s, sy - 17.5 * s, sx - 0.2 * s, sy - 25.0 * s);
  ctx.fill();
}

function drawOliveTree(ctx, sx, sy, scale, z, simplified = false) {
  const s = scale * z;

  // Ombre portée tachetée au sol
  ctx.fillStyle = PALETTE.shadow;
  ctx.beginPath();
  ctx.ellipse(sx + 4.8 * s, sy + 1.8 * s, 8.2 * s, 3.6 * s, 0.14, 0, Math.PI * 2);
  ctx.fill();

  if (simplified) {
    ctx.fillStyle = PALETTE.oliveMid;
    ctx.beginPath();
    ctx.ellipse(sx, sy - 9.5 * s, 6.8 * s, 4.8 * s, 0, 0, Math.PI * 2);
    ctx.fill();
    return;
  }

  // Tronc noueux légèrement tordu & bifurqué
  ctx.strokeStyle = PALETTE.trunk;
  ctx.lineWidth = Math.max(1.2, 2.5 * s);
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(sx - 0.4 * s, sy + 0.4 * s);
  ctx.quadraticCurveTo(sx - 2.2 * s, sy - 4.5 * s, sx + 0.4 * s, sy - 8.2 * s);
  ctx.stroke();

  ctx.strokeStyle = PALETTE.trunkLight;
  ctx.lineWidth = Math.max(0.8, 1.3 * s);
  ctx.beginPath();
  ctx.moveTo(sx - 0.8 * s, sy - 4.5 * s);
  ctx.lineTo(sx - 3.0 * s, sy - 8.0 * s);
  ctx.moveTo(sx + 0.2 * s, sy - 5.2 * s);
  ctx.lineTo(sx + 2.8 * s, sy - 8.2 * s);
  ctx.stroke();

  // Grappes de feuillage argenté multicouches (ombre -> cœur -> lumière)
  ctx.fillStyle = PALETTE.oliveShadow;
  ctx.beginPath();
  ctx.arc(sx + 3.6 * s, sy - 9.4 * s, 4.4 * s, 0, Math.PI * 2);
  ctx.arc(sx + 0.6 * s, sy - 8.6 * s, 4.2 * s, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = PALETTE.oliveDark;
  ctx.beginPath();
  ctx.arc(sx - 3.6 * s, sy - 9.6 * s, 4.3 * s, 0, Math.PI * 2);
  ctx.arc(sx + 2.4 * s, sy - 11.4 * s, 4.2 * s, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = PALETTE.oliveMid;
  ctx.beginPath();
  ctx.arc(sx - 1.8 * s, sy - 11.4 * s, 4.6 * s, 0, Math.PI * 2);
  ctx.arc(sx + 1.1 * s, sy - 13.0 * s, 4.0 * s, 0, Math.PI * 2);
  ctx.arc(sx - 4.2 * s, sy - 11.2 * s, 3.0 * s, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = PALETTE.oliveLight;
  ctx.beginPath();
  ctx.arc(sx - 2.6 * s, sy - 13.0 * s, 3.3 * s, 0, Math.PI * 2);
  ctx.arc(sx + 0.2 * s, sy - 14.3 * s, 2.7 * s, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = PALETTE.oliveHighlight;
  ctx.beginPath();
  ctx.arc(sx - 3.0 * s, sy - 14.0 * s, 1.8 * s, 0, Math.PI * 2);
  ctx.fill();
}

// --- Rendu Terrain Organique, Mer Égée & Transitions Côtières Auto-Tuilées ---

function drawCoastalEdge(ctx, p1, p2, center, z, animTime, phase, staticOnly = false) {
  const lerpPt = (a, b, t) => ({ sx: a.sx + (b.sx - a.sx) * t, sy: a.sy + (b.sy - a.sy) * t });

  // 1. Haut-fond de sable immergé turquoise clair qui arrondit le rivage
  const q1 = lerpPt(p1, center, 0.38);
  const q2 = lerpPt(p2, center, 0.38);
  ctx.fillStyle = 'rgba(138, 214, 202, 0.46)';
  ctx.beginPath();
  ctx.moveTo(p1.sx, p1.sy);
  ctx.lineTo(p2.sx, p2.sy);
  ctx.lineTo(q2.sx, q2.sy);
  ctx.lineTo(q1.sx, q1.sy);
  ctx.closePath();
  ctx.fill();

  // 2. Frange sablonneuse humide collée à la rive
  const s1 = lerpPt(p1, center, 0.14);
  const s2 = lerpPt(p2, center, 0.14);
  ctx.fillStyle = 'rgba(226, 206, 152, 0.42)';
  ctx.beginPath();
  ctx.moveTo(p1.sx, p1.sy);
  ctx.lineTo(p2.sx, p2.sy);
  ctx.lineTo(s2.sx, s2.sy);
  ctx.lineTo(s1.sx, s1.sy);
  ctx.closePath();
  ctx.fill();

  if (staticOnly) return;

  // 3. Vague d'écume blanche animée avançant et reculant doucement
  const wave = Math.sin(animTime * 1.8 + phase);
  const fDepth = 0.17 + wave * 0.065;
  const f1 = lerpPt(p1, center, fDepth);
  const f2 = lerpPt(p2, center, fDepth);
  const fMid = lerpPt(lerpPt(p1, p2, 0.5), center, fDepth + 0.055 + Math.cos(animTime * 1.4 + phase) * 0.025);

  ctx.strokeStyle = `rgba(244, 251, 255, ${(0.56 + 0.24 * (wave * 0.5 + 0.5)).toFixed(2)})`;
  ctx.lineWidth = Math.max(1.0, 2.0 * z);
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(f1.sx, f1.sy);
  ctx.quadraticCurveTo(fMid.sx, fMid.sy, f2.sx, f2.sy);
  ctx.stroke();
}

export function drawTerrainTile(ctx, tile, cam, animTime, staticOnly = false) {
  const z = cam.zoom;
  const d = getFootprintDiamond(tile.gx, tile.gy, 1, 1, cam);
  const center = gridToScreen(tile.gx, tile.gy, cam);
  const fill = getTileFillColor(tile);

  // E3 : Remplissage sans quadrillage visible avec lineJoin='round' pour éviter les pointes miter aux sommets
  ctx.fillStyle = fill;
  diamondPath(ctx, d.top, d.right, d.bottom, d.left);
  ctx.fill();
  ctx.strokeStyle = fill;
  ctx.lineJoin = 'round';
  ctx.lineWidth = Math.max(0.85, 0.9 * Math.min(1.2, z));
  ctx.stroke();

  const seed = tile.detailSeed ?? (tile.gx * 73856093) ^ (tile.gy * 19349663);

  // --- MER ÉGÉE & RIVAGES AUTO-TUILÉS ---
  if (tile.terrain === TERRAIN.WATER || tile.terrain === TERRAIN.COAST) {
    const cm = tile.coastMask || 0;
    const phase = tile.gx * 0.62 + tile.gy * 0.51;
    if (cm & 1) drawCoastalEdge(ctx, d.top, d.right, center, z, animTime, phase, staticOnly);
    if (cm & 2) drawCoastalEdge(ctx, d.right, d.bottom, center, z, animTime, phase + 1.1, staticOnly);
    if (cm & 4) drawCoastalEdge(ctx, d.bottom, d.left, center, z, animTime, phase + 2.2, staticOnly);
    if (cm & 8) drawCoastalEdge(ctx, d.left, d.top, center, z, animTime, phase + 3.3, staticOnly);

    if (staticOnly) return;

    // Houle douce & scintillements solaires
    if (z >= 0.42) {
      const depth = tile.waterDepth || 4;
      const wavePhase = animTime * 1.9 + tile.gx * 0.55 + tile.gy * 0.48;
      const waveShift = Math.sin(wavePhase) * 3.0 * z;
      const waveAlpha = 0.16 + 0.14 * Math.sin(wavePhase * 0.85 + (tile.variant || 0.5) * 6.28);

      ctx.strokeStyle =
        depth <= 2
          ? `rgba(196, 242, 250, ${(waveAlpha + 0.12).toFixed(2)})`
          : `rgba(116, 194, 232, ${waveAlpha.toFixed(2)})`;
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

      if (depth >= 3 && (seed & 3) === 0) {
        ctx.strokeStyle = `rgba(16, 56, 92, 0.22)`;
        ctx.beginPath();
        ctx.moveTo(center.sx - 5 * z - waveShift * 0.5, center.sy + 3.5 * z);
        ctx.quadraticCurveTo(
          center.sx + 1 * z - waveShift * 0.5,
          center.sy + 2.2 * z,
          center.sx + 7 * z - waveShift * 0.5,
          center.sy + 4.0 * z
        );
        ctx.stroke();
      }

      // Éclats solaires scintillants sur la mer
      const glintPhase = Math.sin(animTime * 2.6 + (seed % 97) * 0.37);
      if (glintPhase > 0.76) {
        const gAlpha = ((glintPhase - 0.76) / 0.24) * 0.75;
        const gxOff = (seedRand(seed, 1) - 0.5) * 18 * z;
        const gyOff = (seedRand(seed, 2) - 0.5) * 8 * z;
        ctx.fillStyle = `rgba(255, 252, 236, ${gAlpha.toFixed(2)})`;
        ctx.beginPath();
        ctx.ellipse(center.sx + gxOff, center.sy + gyOff, 2.2 * z, 0.85 * z, 0, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    return;
  }

  // --- PLAGES DE SABLE & SABLE HUMIDE ---
  if (tile.terrain === TERRAIN.SAND) {
    const lwm = tile.landWaterMask || 0;
    if (lwm) {
      const drawWetBand = (p1, p2) => {
        const q1 = { sx: p1.sx + (center.sx - p1.sx) * 0.28, sy: p1.sy + (center.sy - p1.sy) * 0.28 };
        const q2 = { sx: p2.sx + (center.sx - p2.sx) * 0.28, sy: p2.sy + (center.sy - p2.sy) * 0.28 };
        ctx.fillStyle = 'rgba(192, 162, 106, 0.48)';
        ctx.beginPath();
        ctx.moveTo(p1.sx, p1.sy);
        ctx.lineTo(p2.sx, p2.sy);
        ctx.lineTo(q2.sx, q2.sy);
        ctx.lineTo(q1.sx, q1.sy);
        ctx.closePath();
        ctx.fill();
      };
      if (lwm & 1) drawWetBand(d.top, d.right);
      if (lwm & 2) drawWetBand(d.right, d.bottom);
      if (lwm & 4) drawWetBand(d.bottom, d.left);
      if (lwm & 8) drawWetBand(d.left, d.top);
    }

    if (z >= 0.52) {
      const r1 = seedRand(seed, 3);
      if (r1 > 0.48) {
        const ox = (seedRand(seed, 4) - 0.5) * 18 * z;
        const oy = (seedRand(seed, 5) - 0.5) * 8 * z;
        ctx.fillStyle = PALETTE.pebbleDark;
        ctx.beginPath();
        ctx.ellipse(center.sx + ox, center.sy + oy, 2.1 * z, 1.0 * z, 0.2, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = PALETTE.pebbleLight;
        ctx.beginPath();
        ctx.ellipse(center.sx + ox + 3.2 * z, center.sy + oy + 1.1 * z, 1.3 * z, 0.7 * z, -0.1, 0, Math.PI * 2);
        ctx.fill();
      }
      // Oyats / herbes dunaires sur sable sec
      if (!lwm && r1 < 0.22) {
        const ox = (seedRand(seed, 6) - 0.5) * 14 * z;
        const oy = (seedRand(seed, 7) - 0.5) * 6 * z;
        ctx.strokeStyle = '#9aa85a';
        ctx.lineWidth = Math.max(0.7, 1.0 * z);
        ctx.beginPath();
        ctx.moveTo(center.sx + ox, center.sy + oy);
        ctx.quadraticCurveTo(center.sx + ox - 2 * z, center.sy + oy - 3 * z, center.sx + ox - 3.5 * z, center.sy + oy - 4.2 * z);
        ctx.moveTo(center.sx + ox, center.sy + oy);
        ctx.quadraticCurveTo(center.sx + ox + 1.5 * z, center.sy + oy - 3.2 * z, center.sx + ox + 2.8 * z, center.sy + oy - 4.5 * z);
        ctx.stroke();
      }
    }
    return;
  }

  // --- TERRES FERTILES ALLUVIALES ---
  if (tile.terrain === TERRAIN.FERTILE) {
    if (z >= 0.46) {
      ctx.lineCap = 'round';
      for (let i = -1.5; i <= 1.5; i += 1) {
        const off = i * 4.4 * z;
        const x0 = center.sx - 12 * z + off * 0.52;
        const y0 = center.sy + 3.0 * z + off * 0.52;
        const x1 = center.sx + 10.5 * z + off * 0.52;
        const y1 = center.sy - 5.2 * z + off * 0.52;

        ctx.strokeStyle = 'rgba(110, 92, 55, 0.38)';
        ctx.lineWidth = Math.max(0.8, 1.45 * z);
        ctx.beginPath();
        ctx.moveTo(x0, y0);
        ctx.lineTo(x1, y1);
        ctx.stroke();

        ctx.strokeStyle = 'rgba(136, 182, 74, 0.34)';
        ctx.lineWidth = Math.max(0.5, 0.9 * z);
        ctx.beginPath();
        ctx.moveTo(x0, y0 - 1.2 * z);
        ctx.lineTo(x1, y1 - 1.2 * z);
        ctx.stroke();
      }
    }
    return;
  }

  // --- MICRO-TEXTURES DES PRAIRIES MÉDITERRANÉENNES (LOD zoom >= 0.52) ---
  if (tile.terrain === TERRAIN.GRASS && z >= 0.52) {
    const r = seedRand(seed, 10);
    // Touffes d'herbe dorée / olive (32 % des tuiles)
    if (r < 0.32) {
      const ox = (seedRand(seed, 11) - 0.5) * 20 * z;
      const oy = (seedRand(seed, 12) - 0.5) * 8 * z;
      const bx = center.sx + ox;
      const by = center.sy + oy;
      ctx.strokeStyle = r < 0.16 ? PALETTE.grassTuftLight : PALETTE.grassTuftDark;
      ctx.lineWidth = Math.max(0.6, 0.95 * z);
      ctx.beginPath();
      ctx.moveTo(bx, by);
      ctx.quadraticCurveTo(bx - 1.6 * z, by - 2.6 * z, bx - 2.8 * z, by - 3.6 * z);
      ctx.moveTo(bx, by);
      ctx.quadraticCurveTo(bx + 0.3 * z, by - 3.0 * z, bx + 0.8 * z, by - 4.2 * z);
      ctx.moveTo(bx, by);
      ctx.quadraticCurveTo(bx + 1.8 * z, by - 2.2 * z, bx + 3.0 * z, by - 3.0 * z);
      ctx.stroke();
    } else if (r > 0.87) {
      // Fleurs sauvages méditerranéennes (camomille, genêt, thym-lavande, coquelicot)
      const ox = (seedRand(seed, 13) - 0.5) * 18 * z;
      const oy = (seedRand(seed, 14) - 0.5) * 7 * z;
      const flowerColors = ['#fbf7e6', '#eed15b', '#c09cd0', '#dc6a4b'];
      ctx.fillStyle = flowerColors[seed & 3];
      ctx.beginPath();
      ctx.arc(center.sx + ox, center.sy + oy, 1.25 * z, 0, Math.PI * 2);
      ctx.arc(center.sx + ox + 2.6 * z, center.sy + oy - 0.9 * z, 0.95 * z, 0, Math.PI * 2);
      ctx.fill();
    } else if (r > 0.78 && (tile.moisture ?? 0.4) < 0.32) {
      // Petits cailloux calcaires en zone sèche
      const ox = (seedRand(seed, 15) - 0.5) * 18 * z;
      const oy = (seedRand(seed, 16) - 0.5) * 7 * z;
      ctx.fillStyle = PALETTE.pebbleLight;
      ctx.beginPath();
      ctx.ellipse(center.sx + ox, center.sy + oy, 1.8 * z, 0.95 * z, 0.2, 0, Math.PI * 2);
      ctx.fill();
    }
  }
}

// --- Relief 3D Isométrique Naturel (Falaises Calcaires & Marbre du Pentélique fusionnés) ---

function drawRockStratum(ctx, top, right, bottom, left, liftPx, colors, z, strokeCol) {
  const tTop = { sx: top.sx, sy: top.sy - liftPx };
  const tRight = { sx: right.sx, sy: right.sy - liftPx };
  const tBottom = { sx: bottom.sx, sy: bottom.sy - liftPx };
  const tLeft = { sx: left.sx, sy: left.sy - liftPx };

  // Versant Ouest (gauche) éclairé par le soleil du Nord-Ouest
  ctx.fillStyle = colors.left;
  ctx.beginPath();
  ctx.moveTo(tLeft.sx, tLeft.sy);
  ctx.lineTo(tBottom.sx, tBottom.sy);
  ctx.lineTo(bottom.sx, bottom.sy);
  ctx.lineTo(left.sx, left.sy);
  ctx.closePath();
  ctx.fill();
  if (strokeCol) {
    ctx.strokeStyle = strokeCol;
    ctx.lineWidth = Math.max(0.5, 0.75 * z);
    ctx.stroke();
  }

  // Versant Est (droit) dans l'ombre fraîche
  ctx.fillStyle = colors.right;
  ctx.beginPath();
  ctx.moveTo(tBottom.sx, tBottom.sy);
  ctx.lineTo(tRight.sx, tRight.sy);
  ctx.lineTo(right.sx, right.sy);
  ctx.lineTo(bottom.sx, bottom.sy);
  ctx.closePath();
  ctx.fill();
  if (strokeCol) ctx.stroke();

  // Plateau supérieur ensoleillé
  ctx.fillStyle = colors.top;
  diamondPath(ctx, tTop, tRight, tBottom, tLeft);
  ctx.fill();
  if (strokeCol) ctx.stroke();

  return { tTop, tRight, tBottom, tLeft };
}

export function drawTerrainProp(ctx, tile, cam) {
  const z = cam.zoom;
  const center = gridToScreen(tile.gx, tile.gy, cam);
  const seed = tile.detailSeed ?? (tile.gx * 73856093) ^ (tile.gy * 19349663);

  // --- COLLINES CALCAIRES & GISEMENTS DE MARBRE EN GRADINS 3D ---
  if (tile.terrain === TERRAIN.ROCK || tile.terrain === TERRAIN.MARBLE) {
    const isMarble = tile.terrain === TERRAIN.MARBLE;
    const elev = Math.max(1, Math.min(3, tile.elevation || 1));
    const conn = tile.rockConnMask || 0;
    const sameOrHigher = tile.rockMask || 0;

    // Extension des bords connectés pour fusionner les falaises en vrais massifs continus
    const padN = conn & 1 ? -0.02 : 0.12;
    const padE = conn & 2 ? -0.02 : 0.12;
    const padS = conn & 4 ? -0.02 : 0.12;
    const padW = conn & 8 ? -0.02 : 0.12;

    const baseD = getFootprintDiamond(
      tile.gx + padW,
      tile.gy + padN,
      1 - padW - padE,
      1 - padN - padS,
      cam
    );

    // Ombre portée douce vers le Sud-Est uniquement sur les flancs exposés
    if (!(sameOrHigher & 2) || !(sameOrHigher & 4)) {
      const shOff = (4.5 + elev * 2.8) * z;
      ctx.fillStyle = PALETTE.shadowSoft;
      ctx.beginPath();
      ctx.moveTo(baseD.right.sx, baseD.right.sy);
      ctx.lineTo(baseD.right.sx + shOff * 1.15, baseD.right.sy + shOff * 0.45);
      ctx.lineTo(baseD.bottom.sx + shOff * 0.85, baseD.bottom.sy + shOff * 0.5);
      ctx.lineTo(baseD.bottom.sx, baseD.bottom.sy);
      ctx.closePath();
      ctx.fill();
    }

    const jitter = (seedRand(seed, 20) - 0.5) * 3.0;
    const baseColors = isMarble
      ? { top: PALETTE.marbleTop, left: PALETTE.marbleLeft, right: PALETTE.marbleRight }
      : { top: PALETTE.rockTop, left: PALETTE.rockLeft, right: PALETTE.rockRight };
    const strokeCol = isMarble ? 'rgba(155, 148, 134, 0.34)' : 'rgba(92, 84, 70, 0.32)';

    // Strate 1 : assise calcaire large
    const h1 = (9.5 + jitter * 0.7) * z;
    const s1 = drawRockStratum(
      ctx,
      baseD.top,
      baseD.right,
      baseD.bottom,
      baseD.left,
      h1,
      baseColors,
      z,
      strokeCol
    );

    let topQuad = s1;
    let totalLift = h1;

    // Strate 2 : gradin intermédiaire (élévation >= 2)
    if (elev >= 2) {
      const mN = sameOrHigher & 1 ? 0.0 : 0.16;
      const mE = sameOrHigher & 2 ? 0.0 : 0.16;
      const mS = sameOrHigher & 4 ? 0.0 : 0.16;
      const mW = sameOrHigher & 8 ? 0.0 : 0.16;
      const midBase = getFootprintDiamond(
        tile.gx + mW,
        tile.gy + mN,
        1 - mW - mE,
        1 - mN - mS,
        cam
      );
      const liftShift = h1 * 0.92;
      const shiftPt = (p) => ({ sx: p.sx, sy: p.sy - liftShift });
      const h2 = (10.5 + jitter * 0.6) * z;
      topQuad = drawRockStratum(
        ctx,
        shiftPt(midBase.top),
        shiftPt(midBase.right),
        shiftPt(midBase.bottom),
        shiftPt(midBase.left),
        h2,
        {
          top: isMarble ? '#fdfbf5' : '#eae1ce',
          left: isMarble ? '#f0eae0' : '#d2c7b0',
          right: isMarble ? '#cec7b9' : '#9f9582',
        },
        z,
        strokeCol
      );
      totalLift = liftShift + h2;
    }

    // Strate 3 : crête sommitale (élévation === 3)
    if (elev >= 3) {
      const cPad = 0.24;
      const cragBase = getFootprintDiamond(
        tile.gx + cPad,
        tile.gy + cPad,
        1 - cPad * 2,
        1 - cPad * 2,
        cam
      );
      const liftShift = totalLift * 0.95;
      const shiftPt = (p) => ({ sx: p.sx, sy: p.sy - liftShift });
      const h3 = (9.0 + seedRand(seed, 21) * 3.5) * z;
      topQuad = drawRockStratum(
        ctx,
        shiftPt(cragBase.top),
        shiftPt(cragBase.right),
        shiftPt(cragBase.bottom),
        shiftPt(cragBase.left),
        h3,
        {
          top: isMarble ? '#ffffff' : '#efe7d6',
          left: isMarble ? '#f4efe6' : '#dad0ba',
          right: isMarble ? '#d5cec0' : '#a89e8b',
        },
        z,
        strokeCol
      );
      totalLift = liftShift + h3;
    }

    // Détails géologiques (veines de marbre, fissures calcaires, herbes sèches sur replats)
    if (z >= 0.48) {
      const topCx = (topQuad.tLeft.sx + topQuad.tRight.sx) * 0.5;
      const topCy = (topQuad.tTop.sy + topQuad.tBottom.sy) * 0.5;

      if (isMarble) {
        // Veines cristallines grises-dorées et éclats blancs nacrés
        ctx.strokeStyle = PALETTE.marbleVein;
        ctx.lineWidth = Math.max(0.8, 1.3 * z);
        ctx.beginPath();
        ctx.moveTo(topCx - 8 * z, topCy - 1.2 * z);
        ctx.lineTo(topCx + 7 * z, topCy + 2.2 * z);
        ctx.moveTo(topCx - 4 * z, topCy + 2.5 * z);
        ctx.lineTo(topCx + 5 * z, topCy - 1.8 * z);
        ctx.stroke();

        ctx.strokeStyle = PALETTE.marbleGlint;
        ctx.lineWidth = Math.max(0.9, 1.5 * z);
        ctx.beginPath();
        ctx.moveTo(topQuad.tTop.sx - 2 * z, topQuad.tTop.sy + 1.5 * z);
        ctx.lineTo(topQuad.tLeft.sx + 4 * z, topQuad.tLeft.sy - 0.5 * z);
        ctx.stroke();
      } else {
        // Fissure calcaire sur le versant ombré
        ctx.strokeStyle = PALETTE.rockCrevice;
        ctx.lineWidth = Math.max(0.6, 0.9 * z);
        ctx.beginPath();
        ctx.moveTo(topQuad.tBottom.sx + 3 * z, topQuad.tBottom.sy + 2 * z);
        ctx.lineTo(topQuad.tBottom.sx + 5 * z, topQuad.tBottom.sy + Math.min(7 * z, totalLift * 0.45));
        ctx.stroke();

        // Petite touffe d'herbe sèche sur certains replats
        if ((seed & 3) === 1 && z >= 0.6) {
          ctx.strokeStyle = '#9aa656';
          ctx.lineWidth = Math.max(0.7, 1.0 * z);
          ctx.beginPath();
          ctx.moveTo(topCx - 2 * z, topCy);
          ctx.lineTo(topCx - 3.5 * z, topCy - 2.8 * z);
          ctx.moveTo(topCx - 2 * z, topCy);
          ctx.lineTo(topCx - 0.8 * z, topCy - 3.2 * z);
          ctx.stroke();
        }
      }
    }
    return;
  }

  // --- BOSQUETS MÉDITERRANÉENS VARIÉS (CYPRÈS, OLIVIERS, MAQUIS) ---
  if (tile.terrain === TERRAIN.TREES) {
    const simplified = z < 0.5;
    const count = Math.max(2, Math.min(4, tile.treeCount || 2));

    // Sous-bois léger (buisson de maquis) sur la moitié des tuiles boisées
    if (!simplified && (seed & 1) === 0) {
      const sx = center.sx + (seedRand(seed, 30) - 0.5) * 20 * z;
      const sy = center.sy + (seedRand(seed, 31) - 0.5) * 9 * z;
      drawMaquisShrub(ctx, sx, sy, 0.78 + seedRand(seed, 32) * 0.35, z);
    }

    // Positions, échelles et espèces tirées de detailSeed (jamais 3 offsets identiques)
    const trees = [];
    for (let i = 0; i < count; i++) {
      const rx = (seedRand(seed, 40 + i * 4) - 0.5) * 24;
      const ry = (seedRand(seed, 41 + i * 4) - 0.5) * 11;
      const sc = 0.74 + seedRand(seed, 42 + i * 4) * 0.38;
      const spRand = seedRand(seed, 43 + i * 4);
      const isCypress = tile.treeKind === 'cypress' ? spRand < 0.72 : spRand < 0.28;
      trees.push({ dx: rx, dy: ry, s: sc, isCypress });
    }
    // Tri par profondeur écran (dy croissant) pour un recouvrement naturel
    trees.sort((a, b) => a.dy - b.dy);

    for (const tr of trees) {
      const px = center.sx + tr.dx * z;
      const py = center.sy + tr.dy * z;
      if (tr.isCypress) {
        drawCypress(ctx, px, py, tr.s, z, simplified);
      } else {
        drawOliveTree(ctx, px, py, tr.s, z, simplified);
      }
    }
  }
}

// --- Routes Antiques Pavées & Barrages Grecs (finit le losange gris plein !) ---

export function drawRoadTile(ctx, gx, gy, mask, isEntry, hasBlock, cam) {
  const z = cam.zoom;
  const d = getFootprintDiamond(gx, gy, 1, 1, cam);
  const c = gridToScreen(gx, gy, cam);

  const arms = [];
  if (mask & 1) arms.push({ sx: (d.top.sx + d.right.sx) * 0.5, sy: (d.top.sy + d.right.sy) * 0.5 });
  if (mask & 2) arms.push({ sx: (d.right.sx + d.bottom.sx) * 0.5, sy: (d.right.sy + d.bottom.sy) * 0.5 });
  if (mask & 4) arms.push({ sx: (d.bottom.sx + d.left.sx) * 0.5, sy: (d.bottom.sy + d.left.sy) * 0.5 });
  if (mask & 8) arms.push({ sx: (d.left.sx + d.top.sx) * 0.5, sy: (d.left.sy + d.top.sy) * 0.5 });

  const isPlaza = arms.length >= 3;
  const hubRx = (isPlaza ? 12.2 : 9.4) * z;
  const hubRy = (isPlaza ? 6.4 : 4.9) * z;

  const strokeRoadBranches = (color, widthPx) => {
    ctx.strokeStyle = color;
    ctx.lineWidth = Math.max(1.5, widthPx * z);
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    for (const p of arms) {
      ctx.beginPath();
      ctx.moveTo(c.sx, c.sy);
      ctx.lineTo(p.sx, p.sy);
      ctx.stroke();
    }
  };

  // 1. Accotement de poussière/terre chaude méditerranéenne (laisse respirer l'herbe autour)
  ctx.fillStyle = PALETTE.roadShoulder;
  ctx.beginPath();
  ctx.ellipse(c.sx, c.sy, hubRx * 1.24, hubRy * 1.24, 0, 0, Math.PI * 2);
  ctx.fill();
  strokeRoadBranches(PALETTE.roadShoulder, 19.5);

  // 2. Bordure de pierres de taille & lit de mortier
  ctx.fillStyle = PALETTE.roadBorder;
  ctx.beginPath();
  ctx.ellipse(c.sx, c.sy, hubRx * 1.05, hubRy * 1.05, 0, 0, Math.PI * 2);
  ctx.fill();
  strokeRoadBranches(PALETTE.roadBorder, 15.2);

  // 3. Chaussée calcaire lumineuse (~56 % de la tuile)
  ctx.fillStyle = PALETTE.roadMortar;
  ctx.beginPath();
  ctx.ellipse(c.sx, c.sy, hubRx * 0.94, hubRy * 0.94, 0, 0, Math.PI * 2);
  ctx.fill();
  strokeRoadBranches(PALETTE.roadMortar, 13.4);

  ctx.fillStyle = PALETTE.roadBase;
  ctx.beginPath();
  ctx.ellipse(c.sx, c.sy, hubRx * 0.85, hubRy * 0.85, 0, 0, Math.PI * 2);
  ctx.fill();
  strokeRoadBranches(PALETTE.roadBase, 11.6);

  // 4. Dalles de pierre chaude irrégulières & joints subtils (LOD zoom >= 0.48)
  if (z >= 0.48) {
    const stonePalette = [PALETTE.roadStoneA, PALETTE.roadStoneB, PALETTE.roadStoneC, PALETTE.roadStoneD];
    const hash = Math.imul(gx + 13, 374761393) ^ Math.imul(gy + 29, 668265263);

    const drawFlagstone = (px, py, rx, ry, idx) => {
      ctx.fillStyle = stonePalette[(hash + idx) & 3];
      ctx.beginPath();
      ctx.ellipse(px, py, rx * z, ry * z, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = 'rgba(154, 140, 116, 0.45)';
      ctx.lineWidth = Math.max(0.45, 0.65 * z);
      ctx.stroke();
    };

    // Pavés au centre / placette
    drawFlagstone(c.sx - 2.6 * z, c.sy - 0.8 * z, 3.0, 1.55, 0);
    drawFlagstone(c.sx + 2.8 * z, c.sy + 0.9 * z, 2.9, 1.5, 1);
    if (isPlaza) {
      drawFlagstone(c.sx + 0.2 * z, c.sy - 2.3 * z, 2.6, 1.3, 2);
      drawFlagstone(c.sx - 0.4 * z, c.sy + 2.4 * z, 2.6, 1.3, 3);
    }

    // Pavés le long des branches connectées
    for (let i = 0; i < arms.length; i++) {
      const p = arms[i];
      const mx = c.sx + (p.sx - c.sx) * 0.58;
      const my = c.sy + (p.sy - c.sy) * 0.58;
      drawFlagstone(mx, my, 2.7, 1.4, i + 4);
    }
  }

  // 5. Entrée Royale : propylée miniature d'accueil (colonnes doriques + vasques de bronze doré)
  if (isEntry) {
    // Socles de marbre
    ctx.fillStyle = PALETTE.limeShade;
    ctx.fillRect(c.sx - 13.5 * z, c.sy - 5.2 * z, 6.2 * z, 2.4 * z);
    ctx.fillRect(c.sx + 7.3 * z, c.sy + 2.8 * z, 6.2 * z, 2.4 * z);

    drawDoricColumn(ctx, c.sx - 10.4 * z, c.sy - 4.5 * z, 16, 2.3, z);
    drawDoricColumn(ctx, c.sx + 10.4 * z, c.sy + 3.5 * z, 16, 2.3, z);

    // Vasques de bronze doré + lueur chaude
    ctx.fillStyle = PALETTE.goldBase;
    ctx.beginPath();
    ctx.ellipse(c.sx - 10.4 * z, c.sy - 22.0 * z, 3.2 * z, 1.6 * z, 0, 0, Math.PI * 2);
    ctx.ellipse(c.sx + 10.4 * z, c.sy - 14.0 * z, 3.2 * z, 1.6 * z, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = PALETTE.goldLight;
    ctx.beginPath();
    ctx.arc(c.sx - 10.4 * z, c.sy - 23.2 * z, 1.8 * z, 0, Math.PI * 2);
    ctx.arc(c.sx + 10.4 * z, c.sy - 15.2 * z, 1.8 * z, 0, Math.PI * 2);
    ctx.fill();
  }

  // 6. Barrage routier : colonnade miniature en marbre, balustrade terre cuite/bronze & bouclier solaire doré
  if (hasBlock) {
    drawDoricColumn(ctx, c.sx - 9.2 * z, c.sy - 1.2 * z, 11, 1.9, z);
    drawDoricColumn(ctx, c.sx + 9.2 * z, c.sy + 2.2 * z, 11, 1.9, z);

    // Double lisse de balustrade en bronze & terre cuite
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

    // Bouclier solaire doré central
    ctx.fillStyle = PALETTE.goldLight;
    ctx.strokeStyle = PALETTE.goldDark;
    ctx.lineWidth = Math.max(0.8, 1.1 * z);
    ctx.beginPath();
    ctx.arc(c.sx, c.sy - 6.4 * z, 3.4 * z, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = PALETTE.terracottaDark;
    ctx.beginPath();
    ctx.arc(c.sx, c.sy - 6.4 * z, 1.2 * z, 0, Math.PI * 2);
    ctx.fill();
  }
}

