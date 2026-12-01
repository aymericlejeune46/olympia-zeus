import { RESOURCE } from '../data/constants.js';
import { getFootprintDiamond } from './iso.js';
import { PALETTE } from './palette.js';
import {
  diamondPath,
  drawAmphora,
  drawBrazier,
  drawCastShadow,
  drawCourtyard,
  drawDoricColumn,
  drawGabledRoof,
  drawIsoBox,
  drawMiniCypress,
  drawMiniOlive,
  drawPlinth,
  drawTerracottaRoof,
  drawWindowDoor,
  localToScreen,
} from './arch.js';

const STATIC_BUILDING_TYPES = new Set([
  'olive_grove',
  'agora_food',
  'agora_wool',
  'agora_oil',
  'maintenance_office',
  'infirmary',
  'tax_office',
  'college',
  'theater',
  'garden',
  'statue',
]);

export function getStaticBuildingCacheKey(b) {
  if (b.ruined) return `ruined_${b.w}x${b.h}`;
  if (b.type === 'common_house') {
    const lvl = b.level || 0;
    // Niveaux 0, 2, 3, 4, 5 sont 100 % statiques (Niv. 1 = feu animé, Niv. 6 = fontaine animée)
    return lvl !== 1 && lvl !== 6 ? `house_${lvl}` : null;
  }
  return STATIC_BUILDING_TYPES.has(b.type) ? b.type : null;
}

function drawMiniPerson(ctx, sx, sy, z, tunic, hair, phase, action = 'idle') {
  const bob = Math.abs(Math.sin(phase * 2.2)) * 1.15 * z;
  const lean = action === 'work' ? Math.sin(phase * 3.4) * 1.6 * z : 0;

  // Ombre fraîche au sol
  ctx.fillStyle = 'rgba(20, 32, 46, 0.28)';
  ctx.beginPath();
  ctx.arc(sx + 0.5 * z, sy + 0.6 * z, 2.35 * z, 0, Math.PI * 2);
  ctx.fill();

  // Chiton drapé (silhouette trapézoïdale + reflet NO + ombre SE)
  const topY = sy - 5.3 * z - bob;
  const botY = sy - 0.8 * z - bob;
  const cx = sx + lean * 0.35;
  ctx.fillStyle = tunic;
  ctx.beginPath();
  ctx.moveTo(cx - 1.45 * z, topY);
  ctx.lineTo(cx + 1.45 * z, topY);
  ctx.lineTo(cx + 1.95 * z, botY);
  ctx.lineTo(cx - 1.95 * z, botY);
  ctx.closePath();
  ctx.fill();

  ctx.fillStyle = 'rgba(255, 248, 224, 0.22)';
  ctx.fillRect(cx - 1.4 * z, topY, 1.1 * z, 4.3 * z);
  ctx.fillStyle = 'rgba(22, 36, 56, 0.20)';
  ctx.fillRect(cx + 0.35 * z, topY, 1.2 * z, 4.3 * z);

  // Tête (teint méditerranéen unifié)
  ctx.fillStyle = '#e8ba8c';
  ctx.beginPath();
  ctx.arc(sx + lean * 0.5, sy - 6.6 * z - bob, 1.55 * z, 0, Math.PI * 2);
  ctx.fill();

  // Cheveux / coiffe
  ctx.fillStyle = hair;
  ctx.beginPath();
  ctx.arc(sx + lean * 0.5, sy - 7.0 * z - bob, 1.55 * z, Math.PI, Math.PI * 2);
  ctx.fill();

  // Bras / outil animé pour les travailleurs
  if (action === 'work') {
    const swing = Math.sin(phase * 3.8) * 3.2 * z;
    ctx.strokeStyle = '#6c4926';
    ctx.lineWidth = Math.max(0.8, 1.05 * z);
    ctx.beginPath();
    ctx.moveTo(sx + 1.1 * z + lean * 0.4, sy - 4.2 * z - bob);
    ctx.lineTo(sx + 3.4 * z + swing * 0.5, sy - 2.6 * z + Math.abs(swing) * 0.35);
    ctx.stroke();
  } else if (action === 'fish') {
    ctx.strokeStyle = '#7c552e';
    ctx.lineWidth = Math.max(0.75, 0.95 * z);
    ctx.beginPath();
    ctx.moveTo(sx + 1.2 * z, sy - 4.0 * z - bob);
    ctx.lineTo(sx + 6.4 * z, sy - 7.0 * z + Math.sin(phase * 1.8) * 1.2 * z);
    ctx.stroke();
  } else if (action === 'carry') {
    ctx.fillStyle = '#d9b574';
    ctx.fillRect(sx - 2.2 * z, sy - 4.8 * z - bob, 2.4 * z, 2.0 * z);
  }
}

function drawBuildingLife(ctx, b, cam, animTime) {
  const z = cam.zoom;
  if (z < 0.58 || b.ruined) return;

  const t = animTime || 0;
  const seed = (b.id || 1) * 1.37;
  const type = b.type;

  if (type === 'common_house') {
    if (!b.inhabitants || b.inhabitants <= 0) return;
    const lv = b.level || 1;
    // 1 habitant en Niv.1-2, 2 en Niv.3-4, 3 en Niv.5-6
    const p1 = localToScreen(
      b,
      1.35 + Math.sin(t * 0.55 + seed) * 0.22,
      1.42 + Math.cos(t * 0.48 + seed) * 0.16,
      cam
    );
    drawMiniPerson(ctx, p1.sx, p1.sy, z, lv >= 5 ? '#f5efe2' : '#c8734b', '#3e2d20', t * 1.1 + seed, 'idle');
    if (lv >= 3) {
      const p2 = localToScreen(
        b,
        0.82 + Math.cos(t * 0.42 + seed * 1.7) * 0.18,
        1.52 + Math.sin(t * 0.5 + seed) * 0.14,
        cam
      );
      drawMiniPerson(ctx, p2.sx, p2.sy, z, lv >= 5 ? '#2f72a8' : '#d8a652', '#523b28', t * 0.9 + seed + 2.1, 'idle');
    }
    if (lv >= 5) {
      const p3 = localToScreen(
        b,
        1.52 + Math.sin(t * 0.35 + seed * 2.3) * 0.14,
        0.92 + Math.cos(t * 0.4 + seed) * 0.14,
        cam
      );
      drawMiniPerson(ctx, p3.sx, p3.sy, z, '#9e3b4a', '#2e2218', t * 0.8 + seed + 4.0, 'idle');
    }
    return;
  }

  // Bâtiments actifs : ouvriers au travail
  const hasWorkers =
    type === 'olive_grove' ||
    type === 'garden' ||
    (type.startsWith('sanctuary_') && b.completed) ||
    b.workersAssigned > 0 ||
    b.efficiency > 0;
  if (!hasWorkers) return;

  if (type === 'wheat_farm') {
    const f1 = localToScreen(b, 0.72 + Math.sin(t * 0.45 + seed) * 0.26, 2.05, cam);
    const f2 = localToScreen(b, 2.12, 1.15 + Math.cos(t * 0.4 + seed) * 0.24, cam);
    drawMiniPerson(ctx, f1.sx, f1.sy, z, '#d4a146', '#4a3522', t * 1.3 + seed, 'work');
    drawMiniPerson(ctx, f2.sx, f2.sy, z, '#b97b3c', '#3b291a', t * 1.15 + seed + 1.8, 'work');
  } else if (type === 'fishery') {
    const f1 = localToScreen(b, 1.62, 1.52, cam);
    const f2 = localToScreen(b, 0.85 + Math.sin(t * 0.5 + seed) * 0.16, 1.48, cam);
    drawMiniPerson(ctx, f1.sx, f1.sy, z, '#2c76a3', '#3d2c1e', t * 1.0 + seed, 'fish');
    drawMiniPerson(ctx, f2.sx, f2.sy, z, '#e3d9c3', '#523c28', t * 1.2 + seed + 1.5, 'carry');
  } else if (type === 'hunting_lodge') {
    const h1 = localToScreen(b, 1.48 + Math.sin(t * 0.48 + seed) * 0.15, 1.38, cam);
    const h2 = localToScreen(b, 0.65, 1.58 + Math.cos(t * 0.42 + seed) * 0.12, cam);
    drawMiniPerson(ctx, h1.sx, h1.sy, z, '#5a6e3f', '#3b2b1d', t * 1.2 + seed, 'work');
    drawMiniPerson(ctx, h2.sx, h2.sy, z, '#7d5b38', '#4a3623', t * 0.95 + seed + 2.0, 'idle');
  } else if (type === 'sheep_farm') {
    const s1 = localToScreen(
      b,
      1.45 + Math.sin(t * 0.42 + seed) * 0.45,
      1.65 + Math.cos(t * 0.36 + seed) * 0.32,
      cam
    );
    drawMiniPerson(ctx, s1.sx, s1.sy, z, '#b8834d', '#3e2d20', t * 1.25 + seed, 'work');
  } else if (type === 'olive_grove') {
    const o1 = localToScreen(b, 0.95 + Math.sin(t * 0.4 + seed) * 0.25, 1.25, cam);
    drawMiniPerson(ctx, o1.sx, o1.sy, z, '#7a944a', '#423020', t * 1.1 + seed, 'work');
  } else if (type === 'olive_press') {
    const ang = t * 1.1 + seed;
    const p1 = localToScreen(b, 1.82 + Math.cos(ang) * 0.28, 1.72 + Math.sin(ang) * 0.28, cam);
    const p2 = localToScreen(b, 1.15, 2.25 + Math.sin(t * 0.5 + seed) * 0.12, cam);
    drawMiniPerson(ctx, p1.sx, p1.sy, z, '#6e8c42', '#3d2c1e', t * 1.5 + seed, 'work');
    drawMiniPerson(ctx, p2.sx, p2.sy, z, '#d8c9a8', '#523b28', t * 1.1 + seed + 2.0, 'carry');
  } else if (type === 'marble_quarry') {
    const m1 = localToScreen(b, 1.42, 1.62, cam);
    const m2 = localToScreen(b, 1.98, 1.48, cam);
    drawMiniPerson(ctx, m1.sx, m1.sy + 4 * z, z, '#d9d2c3', '#3b2b1d', t * 1.8 + seed, 'work');
    drawMiniPerson(ctx, m2.sx, m2.sy + 3 * z, z, '#c49b6c', '#4a3623', t * 1.6 + seed + 1.4, 'work');
    // Poussière de burin
    const spark = (Math.sin(t * 7.2 + seed) + 1) * 0.5;
    if (spark > 0.65) {
      ctx.fillStyle = 'rgba(255, 252, 240, 0.85)';
      ctx.fillRect(m1.sx + 2.5 * z, m1.sy + 0.5 * z, 1.5 * z, 1.5 * z);
    }
  } else if (type === 'granary' || type === 'storehouse' || type === 'trading_post') {
    const d1 = localToScreen(b, 1.2 + Math.sin(t * 0.6 + seed) * 0.45, 2.45, cam);
    const d2 = localToScreen(b, 2.38, 1.35 + Math.cos(t * 0.52 + seed) * 0.35, cam);
    drawMiniPerson(ctx, d1.sx, d1.sy, z, '#b88244', '#3e2d20', t * 1.5 + seed, 'carry');
    drawMiniPerson(ctx, d2.sx, d2.sy, z, '#356c96', '#4a3522', t * 1.3 + seed + 1.7, 'idle');
  } else if (type === 'agora_food' || type === 'agora_wool' || type === 'agora_oil') {
    const merchantCol = type === 'agora_food' ? '#d9962b' : type === 'agora_wool' ? '#c96f60' : '#6f8f43';
    const m = localToScreen(b, 1.05, 1.35, cam);
    const c1 = localToScreen(b, 1.48 + Math.sin(t * 0.55 + seed) * 0.16, 1.62, cam);
    drawMiniPerson(ctx, m.sx, m.sy, z, merchantCol, '#3e2d20', t * 0.9 + seed, 'idle');
    drawMiniPerson(ctx, c1.sx, c1.sy, z, '#e8dfd0', '#543c28', t * 1.2 + seed + 2.2, 'carry');
  } else if (type === 'fountain') {
    const w1 = localToScreen(b, 1.45 + Math.sin(t * 0.4 + seed) * 0.14, 1.52, cam);
    drawMiniPerson(ctx, w1.sx, w1.sy, z, '#3d86b8', '#453120', t * 0.95 + seed, 'carry');
  } else if (type === 'college' || type === 'theater' || type === 'infirmary' || type === 'tax_office' || type === 'maintenance_office') {
    const p1 = localToScreen(b, b.w * 0.5 + Math.sin(t * 0.5 + seed) * 0.25, b.h * 0.72, cam);
    const col =
      type === 'college'
        ? '#384c82'
        : type === 'theater'
          ? '#822f5e'
          : type === 'infirmary'
            ? '#f4f0e6'
            : type === 'tax_office'
              ? '#7b3554'
              : '#9a4f30';
    drawMiniPerson(ctx, p1.sx, p1.sy, z, col, '#3e2d20', t * 1.1 + seed, 'idle');
    if (type === 'college' || type === 'theater') {
      const p2 = localToScreen(b, b.w * 0.34, b.h * 0.76, cam);
      drawMiniPerson(ctx, p2.sx, p2.sy, z, '#e8dfd0', '#523c28', t * 0.8 + seed + 1.9, 'idle');
    }
  } else if (type === 'sanctuary_zeus' || type === 'sanctuary_athena') {
    const p1 = localToScreen(b, b.w * 0.35, b.h * 0.88, cam);
    const p2 = localToScreen(b, b.w * 0.65, b.h * 0.88, cam);
    const robe = b.completed ? '#f8f4ea' : '#b8834d';
    const act = b.completed ? 'idle' : 'work';
    drawMiniPerson(ctx, p1.sx, p1.sy, z, robe, '#4a3522', t * 1.0 + seed, act);
    drawMiniPerson(ctx, p2.sx, p2.sy, z, robe, '#3e2d20', t * 1.15 + seed + 1.6, act);
  }
}

export function drawBuildingOverlays(ctx, b, cam, animTime, sim, centerPt = null) {
  if (b.ruined) return;

  // Habitants & travailleurs animés dans les bâtiments actifs
  drawBuildingLife(ctx, b, cam, animTime);

  const needBless = b.blessedTimer > 0;
  const needCrack = b.damage > 60;
  const needBadge =
    sim && b.workersNeeded > 0 && (!b.hasRoadAccess || b.workersAssigned === 0);
  if (!needBless && !needCrack && !needBadge) return;

  const z = cam.zoom;
  const center = centerPt || localToScreen(b, b.w * 0.5, b.h * 0.5, cam);

  // Étincelles animées sur les bâtiments bénis par Zeus ou Athéna
  if (needBless) {
    const phase = animTime * 3.5 + (b.id || 1) * 1.1;
    const isZeus = b.blessedBy === 'zeus';
    for (let i = 0; i < 3; i++) {
      const ang = phase + i * 2.1;
      const sx = center.sx + Math.cos(ang) * (12 + b.w * 2) * z;
      const sy = center.sy - (24 + Math.sin(ang * 1.6) * 6 + i * 5) * z;
      ctx.fillStyle = isZeus ? 'rgba(255, 224, 102, 0.92)' : 'rgba(130, 206, 255, 0.92)';
      ctx.beginPath();
      ctx.arc(sx, sy, (2.1 + 0.7 * Math.sin(phase * 2 + i)) * z, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  if (needCrack) {
    ctx.strokeStyle = 'rgba(72, 46, 30, 0.72)';
    ctx.lineWidth = Math.max(1, 1.5 * z);
    ctx.beginPath();
    ctx.moveTo(center.sx - 6 * z, center.sy - 14 * z);
    ctx.lineTo(center.sx - 2 * z, center.sy - 9 * z);
    ctx.lineTo(center.sx - 5 * z, center.sy - 4 * z);
    ctx.stroke();
  }

  // E4 & F2 : Hauteur dynamique du badge selon la taille/hauteur réelle du bâtiment
  if (needBadge) {
    const badgeLift =
      b.type === 'sanctuary_zeus'
        ? 78 * z
        : b.type === 'sanctuary_athena'
          ? 66 * z
          : (28 + Math.max(b.w, b.h) * 8) * z;
    if (!b.hasRoadAccess) {
      drawMiniBadge(ctx, center.sx, center.sy - badgeLift, '⊘', '#c77c1e', z);
    } else if (b.workersAssigned === 0) {
      drawMiniBadge(ctx, center.sx, center.sy - badgeLift, '!', '#c0442c', z);
    }
  }
}

export function drawBuilding(ctx, b, cam, animTime, sim) {
  if (b.ruined) {
    drawRuinedBuilding(ctx, b, cam);
    return;
  }

  switch (b.type) {
    case 'common_house':
      drawCommonHouse(ctx, b, cam, animTime);
      break;
    case 'wheat_farm':
      drawWheatFarm(ctx, b, cam, animTime);
      break;
    case 'fishery':
      drawFishery(ctx, b, cam, animTime);
      break;
    case 'hunting_lodge':
      drawHuntingLodge(ctx, b, cam, animTime);
      break;
    case 'granary':
      drawGranary(ctx, b, cam);
      break;
    case 'agora_food':
      drawAgoraStall(ctx, b, cam, '#c85c38', '#f6efe0', RESOURCE.WHEAT);
      break;
    case 'agora_wool':
      drawAgoraStall(ctx, b, cam, '#9e3848', '#f5ead6', RESOURCE.WOOL);
      break;
    case 'agora_oil':
      drawAgoraStall(ctx, b, cam, '#587c34', '#e8c454', RESOURCE.OLIVE_OIL);
      break;
    case 'sheep_farm':
      drawSheepFarm(ctx, b, cam, animTime);
      break;
    case 'olive_grove':
      drawOliveGrove(ctx, b, cam);
      break;
    case 'olive_press':
      drawOlivePress(ctx, b, cam, animTime);
      break;
    case 'marble_quarry':
      drawMarbleQuarry(ctx, b, cam, animTime);
      break;
    case 'storehouse':
      drawStorehouse(ctx, b, cam);
      break;
    case 'trading_post':
      drawTradingPost(ctx, b, cam, animTime);
      break;
    case 'fountain':
      drawFountain(ctx, b, cam, animTime);
      break;
    case 'maintenance_office':
      drawMaintenanceOffice(ctx, b, cam);
      break;
    case 'infirmary':
      drawInfirmary(ctx, b, cam);
      break;
    case 'tax_office':
      drawTaxOffice(ctx, b, cam);
      break;
    case 'college':
      drawCollege(ctx, b, cam);
      break;
    case 'gymnasium':
      drawGymnasium(ctx, b, cam, animTime);
      break;
    case 'theater':
      drawTheater(ctx, b, cam);
      break;
    case 'garden':
      drawGarden(ctx, b, cam);
      break;
    case 'statue':
      drawStatue(ctx, b, cam);
      break;
    case 'sanctuary_zeus':
    case 'sanctuary_athena':
      drawSanctuary(ctx, b, cam, animTime);
      break;
    default:
      drawIsoBox(ctx, b.gx, b.gy, b.w, b.h, 0, 16, cam);
  }

  drawBuildingOverlays(ctx, b, cam, animTime, sim);
}

function drawMiniBadge(ctx, sx, sy, symbol, bg, z) {
  ctx.save();
  const r = Math.max(5.5, 7 * z);
  ctx.fillStyle = bg;
  ctx.strokeStyle = '#fbf7ee';
  ctx.lineWidth = Math.max(1, 1.4 * z);
  ctx.beginPath();
  ctx.arc(sx, sy, r, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = '#ffffff';
  ctx.font = `bold ${Math.max(8, Math.round(9.5 * z))}px sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(symbol, sx, sy + 0.5);
  ctx.restore();
}

// ============================================================================
// RUINES RÉALISTES (gravats, murs brisés, colonne tombée, poutres calcinées)
// ============================================================================
function drawRuinedBuilding(ctx, b, cam) {
  const z = cam.zoom;
  const d = getFootprintDiamond(b.gx + 0.05, b.gy + 0.05, b.w - 0.1, b.h - 0.1, cam);

  // Sol cendre & gravats
  ctx.fillStyle = '#867a6c';
  diamondPath(ctx, d.top, d.right, d.bottom, d.left);
  ctx.fill();
  ctx.strokeStyle = 'rgba(54, 46, 38, 0.45)';
  ctx.lineWidth = Math.max(0.7, 1.0 * z);
  ctx.stroke();

  // Pan de mur arrière effondré
  drawIsoBox(ctx, b.gx + 0.16, b.gy + 0.16, b.w * 0.48, 0.24, 0, 8.5, cam, {
    topColor: '#b4a998',
    leftColor: '#9c9180',
    rightColor: '#786e60',
  });
  // Pan de mur latéral cassé
  drawIsoBox(ctx, b.gx + 0.16, b.gy + 0.4, 0.22, b.h * 0.36, 0, 6.0, cam, {
    topColor: '#aba08e',
    leftColor: '#948978',
    rightColor: '#70675a',
  });

  // Fût de colonne dorique cassé au sol
  const colP = localToScreen(b, b.w * 0.62, b.h * 0.62, cam);
  ctx.fillStyle = '#d5ccbc';
  ctx.beginPath();
  ctx.ellipse(colP.sx, colP.sy, 6.2 * z, 2.5 * z, 0.35, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#9c9282';
  ctx.lineWidth = Math.max(0.6, 0.8 * z);
  ctx.stroke();

  // Poutres calcinées & éclats de tuiles terre cuite
  const c = localToScreen(b, b.w * 0.48, b.h * 0.52, cam);
  ctx.strokeStyle = '#473628';
  ctx.lineWidth = Math.max(1.2, 2.0 * z);
  ctx.beginPath();
  ctx.moveTo(c.sx - 10 * z, c.sy + 2 * z);
  ctx.lineTo(c.sx + 7 * z, c.sy - 5 * z);
  ctx.stroke();

  ctx.fillStyle = '#a84e30';
  ctx.beginPath();
  ctx.arc(c.sx - 4 * z, c.sy + 3 * z, 1.8 * z, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.arc(c.sx + 6 * z, c.sy + 1 * z, 1.5 * z, 0, Math.PI * 2);
  ctx.fill();
}

// ============================================================================
// HABITATIONS NIVEAUX 0 À 6 (Ascension sociale de la Polis)
// ============================================================================
function drawCommonHouse(ctx, b, cam, animTime) {
  const z = cam.zoom;
  const lvl = b.level || 0;

  // --- Niv. 0 : Terrain réservé (piquets de géomètre, cordeau, pierres & planches) ---
  if (lvl === 0) {
    drawCourtyard(ctx, b.gx + 0.08, b.gy + 0.08, 1.84, 1.84, 0, cam, 'earth');
    const corners = [
      localToScreen(b, 0.25, 0.25, cam),
      localToScreen(b, 1.75, 0.25, cam),
      localToScreen(b, 1.75, 1.75, cam),
      localToScreen(b, 0.25, 1.75, cam),
    ];
    // Cordeau tendu
    ctx.strokeStyle = '#e8dcc0';
    ctx.lineWidth = Math.max(0.7, 1.0 * z);
    ctx.beginPath();
    ctx.moveTo(corners[0].sx, corners[0].sy - 4 * z);
    ctx.lineTo(corners[1].sx, corners[1].sy - 4 * z);
    ctx.lineTo(corners[2].sx, corners[2].sy - 4 * z);
    ctx.lineTo(corners[3].sx, corners[3].sy - 4 * z);
    ctx.closePath();
    ctx.stroke();
    // Piquets en bois
    ctx.strokeStyle = PALETTE.woodDark;
    ctx.lineWidth = Math.max(1.1, 1.7 * z);
    for (const p of corners) {
      ctx.beginPath();
      ctx.moveTo(p.sx, p.sy);
      ctx.lineTo(p.sx, p.sy - 6.5 * z);
      ctx.stroke();
    }
    // Tas de pierres calcaires & planches prêtes à bâtir
    const st = localToScreen(b, 0.8, 1.2, cam);
    ctx.fillStyle = '#d8d0be';
    for (const [dx, dy, r] of [[-2, 0, 2.8], [2.5, 0.8, 2.4], [0.3, -1.8, 2.2]]) {
      ctx.beginPath();
      ctx.arc(st.sx + dx * z, st.sy + dy * z, r * z, 0, Math.PI * 2);
      ctx.fill();
    }
    const pl = localToScreen(b, 1.35, 0.85, cam);
    ctx.fillStyle = PALETTE.woodLight;
    ctx.fillRect(pl.sx - 5 * z, pl.sy - 1.2 * z, 10 * z, 2.2 * z);
    return;
  }

  // --- Niv. 1 : Tente de colon (toile de lin drapée, bande terre cuite, feu de camp) ---
  if (lvl === 1) {
    drawCourtyard(ctx, b.gx + 0.08, b.gy + 0.08, 1.84, 1.84, 0, cam, 'earth');
    drawCastShadow(ctx, b.gx + 0.32, b.gy + 0.25, 1.15, 1.15, 12, cam, 0.22);

    const pN = localToScreen(b, 0.4, 0.35, cam);
    const pE = localToScreen(b, 1.45, 0.35, cam);
    const pS = localToScreen(b, 1.45, 1.4, cam);
    const pW = localToScreen(b, 0.4, 1.4, cam);
    const r1 = { sx: (pN.sx + pW.sx) * 0.5, sy: (pN.sy + pW.sy) * 0.5 - 15 * z };
    const r2 = { sx: (pE.sx + pS.sx) * 0.5, sy: (pE.sy + pS.sy) * 0.5 - 15 * z };

    // Pan gauche lumineux (lin crème)
    ctx.fillStyle = '#efe5cf';
    ctx.beginPath();
    ctx.moveTo(pW.sx, pW.sy);
    ctx.lineTo(pS.sx, pS.sy);
    ctx.lineTo(r2.sx, r2.sy);
    ctx.lineTo(r1.sx, r1.sy);
    ctx.closePath();
    ctx.fill();

    // Pan arrière éclairé
    ctx.fillStyle = '#f6efe0';
    ctx.beginPath();
    ctx.moveTo(pN.sx, pN.sy);
    ctx.lineTo(pE.sx, pE.sy);
    ctx.lineTo(r2.sx, r2.sy);
    ctx.lineTo(r1.sx, r1.sy);
    ctx.closePath();
    ctx.fill();

    // Bande décorative terre cuite sur la toile
    ctx.strokeStyle = PALETTE.terracottaBase;
    ctx.lineWidth = Math.max(1.2, 2.0 * z);
    ctx.beginPath();
    ctx.moveTo((pW.sx + r1.sx) * 0.5, (pW.sy + r1.sy) * 0.5);
    ctx.lineTo((pS.sx + r2.sx) * 0.5, (pS.sy + r2.sy) * 0.5);
    ctx.stroke();

    // Ouverture triangulaire avant ombrée
    ctx.fillStyle = '#5e4a38';
    ctx.beginPath();
    ctx.moveTo(pS.sx, pS.sy);
    ctx.lineTo(pE.sx, pE.sy);
    ctx.lineTo(r2.sx, r2.sy);
    ctx.closePath();
    ctx.fill();

    // Petit feu de camp vacillant & amphore
    const fire = localToScreen(b, 1.55, 1.55, cam);
    drawBrazier(ctx, fire.sx, fire.sy + 2 * z, z * 0.72, animTime, b.id || 1);
    const amp = localToScreen(b, 0.45, 1.6, cam);
    drawAmphora(ctx, amp.sx, amp.sy, z);
    return;
  }

  // --- Niv. 2 : Cabane de bois & pisé (soubassement pierre, chaume doré, jardinet) ---
  if (lvl === 2) {
    drawCourtyard(ctx, b.gx + 0.08, b.gy + 0.08, 1.84, 1.84, 0, cam, 'earth');
    drawCastShadow(ctx, b.gx + 0.25, b.gy + 0.2, 1.35, 1.25, 16, cam, 0.23);
    drawIsoBox(ctx, b.gx + 0.25, b.gy + 0.2, 1.35, 1.25, 0, 12, cam, {
      topColor: '#ebdcb8',
      leftColor: '#e4d3ae',
      rightColor: '#c3b088',
      baseBand: true,
    });
    drawWindowDoor(ctx, { gx: b.gx + 0.25, gy: b.gy + 0.2, w: 1.35, h: 1.25 }, 'left', 0.5, 0, 0.22, 7.5, cam, 'door');
    drawWindowDoor(ctx, { gx: b.gx + 0.25, gy: b.gy + 0.2, w: 1.35, h: 1.25 }, 'right', 0.5, 3.5, 0.22, 4.5, cam, 'window_wood');
    drawTerracottaRoof(ctx, b.gx + 0.25, b.gy + 0.2, 1.35, 1.25, 12, 8.5, cam, {
      colorLight: '#d8b468',
      colorBase: '#c29b4e',
      colorDark: '#9a7734',
      lineColor: '#826328',
      ridgeColor: '#ecd498',
    });
    // Petit potager & amphore
    const veg = localToScreen(b, 1.55, 1.6, cam);
    ctx.fillStyle = '#5c8434';
    ctx.beginPath();
    ctx.ellipse(veg.sx, veg.sy, 5 * z, 2.4 * z, 0, 0, Math.PI * 2);
    ctx.fill();
    const amp = localToScreen(b, 0.42, 1.65, cam);
    drawAmphora(ctx, amp.sx, amp.sy, z);
    return;
  }

  // --- Niv. 3 : Maison de briques en L (chaux blanche, tuiles terre cuite, volets bleu égéen) ---
  if (lvl === 3) {
    drawCourtyard(ctx, b.gx + 0.08, b.gy + 0.08, 1.84, 1.84, 0, cam, 'stone');
    drawCastShadow(ctx, b.gx + 0.16, b.gy + 0.14, 1.58, 1.48, 19, cam, 0.24);
    // Aile principale arrière
    drawIsoBox(ctx, b.gx + 0.16, b.gy + 0.14, 1.62, 0.92, 0, 14, cam, {
      leftColor: '#f6f0e4',
      rightColor: '#d5cbb8',
      baseBand: true,
      cornice: true,
    });
    // Aile latérale en L
    drawIsoBox(ctx, b.gx + 0.16, b.gy + 1.0, 0.85, 0.72, 0, 13, cam, {
      leftColor: '#f6f0e4',
      rightColor: '#d5cbb8',
      baseBand: true,
    });
    drawWindowDoor(ctx, { gx: b.gx + 0.16, gy: b.gy + 1.0, w: 0.85, h: 0.72 }, 'left', 0.5, 0, 0.28, 7.5, cam, 'door');
    drawWindowDoor(ctx, { gx: b.gx + 0.16, gy: b.gy + 0.14, w: 1.62, h: 0.92 }, 'right', 0.5, 4.5, 0.26, 4.8, cam, 'window_blue');

    drawTerracottaRoof(ctx, b.gx + 0.16, b.gy + 0.14, 1.62, 0.92, 14, 8, cam);
    drawTerracottaRoof(ctx, b.gx + 0.16, b.gy + 1.0, 0.85, 0.72, 13, 6.5, cam);

    // Petite cheminée terre cuite
    const chim = localToScreen(b, 0.55, 0.45, cam);
    ctx.fillStyle = PALETTE.terracottaDark;
    ctx.fillRect(chim.sx - 1.8 * z, chim.sy - 26 * z, 3.6 * z, 6 * z);

    // Cour latérale avec amphores
    const a1 = localToScreen(b, 1.45, 1.5, cam);
    drawAmphora(ctx, a1.sx, a1.sy, z);
    drawAmphora(ctx, a1.sx + 4 * z, a1.sy + 1.2 * z, z * 0.85, '#b65432');
    return;
  }

  // --- Niv. 4 : Résidence crétoise (étage partiel, frise ocre/rouge, pergola & colonnettes crétoises) ---
  if (lvl === 4) {
    drawPlinth(ctx, b.gx + 0.06, b.gy + 0.06, 1.88, 1.88, 2.5, cam, 'stone');
    drawCourtyard(ctx, b.gx + 0.12, b.gy + 0.12, 1.76, 1.76, 2.5, cam, 'stone');
    drawCastShadow(ctx, b.gx + 0.12, b.gy + 0.12, 1.74, 1.68, 24, cam, 0.24);

    // Rez-de-chaussée
    drawIsoBox(ctx, b.gx + 0.16, b.gy + 0.16, 1.62, 1.12, 2.5, 13.5, cam, {
      leftColor: '#faf3e4',
      rightColor: '#dacdb6',
      friezeColor: '#b84c32',
      cornice: true,
    });
    drawWindowDoor(ctx, { gx: b.gx + 0.16, gy: b.gy + 0.16, w: 1.62, h: 1.12 }, 'left', 0.35, 2.5, 0.18, 7.5, cam, 'door');
    drawWindowDoor(ctx, { gx: b.gx + 0.16, gy: b.gy + 0.16, w: 1.62, h: 1.12 }, 'right', 0.5, 6.5, 0.24, 4.6, cam, 'window_blue');

    // Étage partiel en retrait
    drawIsoBox(ctx, b.gx + 0.22, b.gy + 0.22, 0.92, 0.92, 16, 9.5, cam, {
      leftColor: '#fbf6ea',
      rightColor: '#ddd1bc',
      friezeColor: '#c98834',
    });
    drawTerracottaRoof(ctx, b.gx + 0.22, b.gy + 0.22, 0.92, 0.92, 25.5, 7, cam);
    drawTerracottaRoof(ctx, b.gx + 1.12, b.gy + 0.18, 0.66, 1.08, 16, 6.5, cam);

    // Pergola de bois & colonnettes crétoises rouges sur la terrasse avant
    const c1 = localToScreen(b, 0.35, 1.72, cam);
    const c2 = localToScreen(b, 1.1, 1.72, cam);
    drawDoricColumn(ctx, c1.sx, c1.sy - 2.5 * z, 11, 1.4, z, { color: 'cretan', shadow: false });
    drawDoricColumn(ctx, c2.sx, c2.sy - 2.5 * z, 11, 1.4, z, { color: 'cretan', shadow: false });

    // Treille verte de vigne
    ctx.strokeStyle = '#5c7f36';
    ctx.lineWidth = Math.max(1.5, 2.6 * z);
    ctx.beginPath();
    ctx.moveTo(c1.sx, c1.sy - 14 * z);
    ctx.lineTo(c2.sx, c2.sy - 14 * z);
    ctx.stroke();

    // Petit cyprès & amphore
    const cy = localToScreen(b, 1.65, 1.65, cam);
    drawMiniCypress(ctx, cy.sx, cy.sy - 2.5 * z, 0.72, z);
    const amp = localToScreen(b, 0.75, 1.7, cam);
    drawAmphora(ctx, amp.sx, amp.sy - 2.5 * z, z);
    return;
  }

  // --- Niv. 5 : Demeure athénienne (vrai péristyle central, bassin, portique dorique, frise bleue) ---
  if (lvl === 5) {
    drawPlinth(ctx, b.gx + 0.05, b.gy + 0.05, 1.9, 1.9, 3, cam, 'marble');
    drawCourtyard(ctx, b.gx + 0.1, b.gy + 0.1, 1.8, 1.8, 3, cam, 'marble');
    drawCastShadow(ctx, b.gx + 0.08, b.gy + 0.08, 1.84, 1.84, 26, cam, 0.25);

    // Aile Nord (arrière)
    drawIsoBox(ctx, b.gx + 0.12, b.gy + 0.12, 1.74, 0.58, 3, 16, cam, {
      leftColor: '#fbf7ee',
      rightColor: '#dad3c4',
      friezeColor: PALETTE.aegeanAccent,
      cornice: true,
    });
    drawTerracottaRoof(ctx, b.gx + 0.12, b.gy + 0.12, 1.74, 0.58, 19, 7.5, cam, { acroteria: true });

    // Aile Ouest (gauche)
    drawIsoBox(ctx, b.gx + 0.12, b.gy + 0.7, 0.56, 1.12, 3, 14.5, cam, {
      leftColor: '#fbf7ee',
      rightColor: '#dad3c4',
      friezeColor: PALETTE.aegeanAccent,
    });
    drawWindowDoor(ctx, { gx: b.gx + 0.12, gy: b.gy + 0.7, w: 0.56, h: 1.12 }, 'left', 0.5, 3, 0.34, 8, cam, 'door_bronze');
    drawTerracottaRoof(ctx, b.gx + 0.12, b.gy + 0.7, 0.56, 1.12, 17.5, 6.5, cam);

    // Petit bassin péristyle bleu azur au centre de la cour !
    const pool = localToScreen(b, 1.22, 1.24, cam);
    ctx.fillStyle = '#3ba6c9';
    ctx.beginPath();
    ctx.ellipse(pool.sx, pool.sy - 3 * z, 6.5 * z, 3.2 * z, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#efe8d8';
    ctx.lineWidth = Math.max(0.8, 1.2 * z);
    ctx.stroke();

    // Aile Est / portique dorique d'entrée (retrait ombré pour faire ressortir les colonnes blanches)
    drawIsoBox(ctx, b.gx + 1.38, b.gy + 0.7, 0.48, 0.85, 3, 13.5, cam, {
      leftColor: '#d4dbe4',
      rightColor: '#98a2b0',
      friezeColor: PALETTE.aegeanAccent,
    });
    drawTerracottaRoof(ctx, b.gx + 1.38, b.gy + 0.7, 0.48, 0.85, 16.5, 6, cam);

    for (const lx of [0.85, 1.22, 1.6]) {
      const cp = localToScreen(b, lx, 1.82, cam);
      drawDoricColumn(ctx, cp.sx, cp.sy - 3 * z, 11.5, 1.5, z, { color: 'marble', shadow: true });
    }
    return;
  }

  // --- Niv. 6 : Villa de l'Olympe (palais marbre blanc, double péristyle, acrotères dorés, mosaïque & fontaine) ---
  drawPlinth(ctx, b.gx + 0.03, b.gy + 0.03, 1.94, 1.94, 4.2, cam, 'marble');
  drawCourtyard(ctx, b.gx + 0.08, b.gy + 0.08, 1.84, 1.84, 4.2, cam, 'mosaic');
  drawCastShadow(ctx, b.gx + 0.06, b.gy + 0.06, 1.88, 1.88, 32, cam, 0.28);

  // Corps noble arrière à deux niveaux + fronton doré (paroi légèrement fraîche derrière péristyle)
  drawIsoBox(ctx, b.gx + 0.1, b.gy + 0.1, 1.78, 0.68, 4.2, 19.5, cam, {
    topColor: '#ffffff',
    leftColor: '#ece7dc',
    rightColor: '#b8c0cc',
    friezeColor: PALETTE.aegeanAccent,
    cornice: true,
    stoneCourses: true,
  });
  drawGabledRoof(ctx, b.gx + 0.1, b.gy + 0.1, 1.78, 0.68, 23.7, 9.5, cam, {
    goldTrim: true,
    acroteria: true,
    tympanumColor: '#1d5b88',
  });

  // Aile Ouest à colonnade & acrotères dorés
  drawIsoBox(ctx, b.gx + 0.1, b.gy + 0.78, 0.56, 1.06, 4.2, 15.5, cam, {
    leftColor: '#f4efe4',
    rightColor: '#bcc4d0',
    friezeColor: PALETTE.goldBase,
  });
  drawWindowDoor(ctx, { gx: b.gx + 0.1, gy: b.gy + 0.78, w: 0.56, h: 1.06 }, 'left', 0.5, 4.2, 0.34, 9, cam, 'door_bronze');
  drawTerracottaRoof(ctx, b.gx + 0.1, b.gy + 0.78, 0.56, 1.06, 19.7, 7, cam, { goldTrim: true });

  // Fontaine centrale animée dans la cour mosaïque
  const fPt = localToScreen(b, 1.24, 1.26, cam);
  ctx.fillStyle = '#48bdd4';
  ctx.beginPath();
  ctx.ellipse(fPt.sx, fPt.sy - 4.2 * z, 7.2 * z, 3.6 * z, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#faf6ee';
  ctx.lineWidth = Math.max(1.0, 1.5 * z);
  ctx.stroke();

  const jet = Math.sin(animTime * 6.5) * 1.4 * z;
  ctx.strokeStyle = 'rgba(230, 250, 255, 0.88)';
  ctx.lineWidth = Math.max(0.8, 1.2 * z);
  ctx.beginPath();
  ctx.moveTo(fPt.sx, fPt.sy - 4.5 * z);
  ctx.lineTo(fPt.sx, fPt.sy - 11.5 * z + jet);
  ctx.stroke();

  // Colonnade dorique de façade + 2 cyprès royaux
  for (const lx of [0.82, 1.18, 1.54]) {
    const cp = localToScreen(b, lx, 1.84, cam);
    drawDoricColumn(ctx, cp.sx, cp.sy - 4.2 * z, 13, 1.65, z, { color: 'marble', shadow: true });
  }
  const cR = localToScreen(b, 1.82, 1.1, cam);
  drawMiniCypress(ctx, cR.sx, cR.sy - 4.2 * z, 0.82, z);
}

// ============================================================================
// PRODUCTION & AGRICULTURE
// ============================================================================
function drawWheatFarm(ctx, b, cam, animTime) {
  const z = cam.zoom;
  const sway = Math.sin(animTime * 2.5 + (b.id || 0)) * 2.4 * z;

  // Lit de terre labourée chaude continue (supprime la grille gaufre vert foncé !)
  const baseD = getFootprintDiamond(b.gx + 0.04, b.gy + 0.04, 2.92, 2.92, cam);
  ctx.fillStyle = '#b99344';
  diamondPath(ctx, baseD.top, baseD.right, baseD.bottom, baseD.left);
  ctx.fill();
  ctx.strokeStyle = 'rgba(126, 98, 48, 0.45)';
  ctx.lineWidth = Math.max(0.8, 1.3 * z);
  ctx.stroke();

  // Ondes continues de blé doré-ambré ondulant au vent + rigoles d'irrigation en terre chaude
  const fieldD = getFootprintDiamond(b.gx + 0.1, b.gy + 0.1, 2.8, 2.8, cam);
  ctx.fillStyle = '#dfb344';
  diamondPath(ctx, fieldD.top, fieldD.right, fieldD.bottom, fieldD.left);
  ctx.fill();

  for (let gy = 0; gy < 3; gy++) {
    for (let gx = 0; gx < 3; gx++) {
      if (gx === 0 && gy === 0) continue;
      const pd = getFootprintDiamond(b.gx + gx + 0.04, b.gy + gy + 0.04, 0.92, 0.92, cam);
      ctx.fillStyle = (gx + gy) % 2 === 0 ? '#e6be4c' : '#d8a938';
      diamondPath(ctx, pd.top, pd.right, pd.bottom, pd.left);
      ctx.fill();

      if (z >= 0.45) {
        const c = localToScreen(b, gx + 0.5, gy + 0.5, cam);
        // Vagues continues de blé doré couchées par la brise (fini les 5 bâtons verticaux ||||| !)
        for (let r = -2; r <= 2; r++) {
          const ry = r * 3.1 * z;
          const rxOff = r * 2.2 * z;
          const rowWave = sway * (0.7 + 0.3 * Math.sin(gx * 1.4 + gy * 1.1 + r));
          // Creux ambré entre les rangs de blé
          ctx.strokeStyle = 'rgba(164, 114, 28, 0.44)';
          ctx.lineWidth = Math.max(0.8, 1.4 * z);
          ctx.beginPath();
          ctx.moveTo(c.sx - 14 * z + rxOff * 0.4, c.sy + ry + 3.0 * z);
          ctx.quadraticCurveTo(c.sx + rowWave * 0.6, c.sy + ry - 0.6 * z, c.sx + 14 * z - rxOff * 0.4, c.sy + ry - 3.0 * z);
          ctx.stroke();

          // Crête dorée ensoleillée des épis penchés au vent
          ctx.strokeStyle = r % 2 === 0 ? '#fae286' : '#f2cf62';
          ctx.lineWidth = Math.max(0.85, 1.55 * z);
          ctx.beginPath();
          ctx.moveTo(c.sx - 13 * z + rxOff * 0.4, c.sy + ry + 1.6 * z);
          ctx.quadraticCurveTo(c.sx + rowWave, c.sy + ry - 2.4 * z, c.sx + 13 * z - rxOff * 0.4, c.sy + ry - 4.2 * z);
          ctx.stroke();
        }
      }
    }
  }

  // Sentier d'irrigation / accès terre battue devant la grange
  const pth = getFootprintDiamond(b.gx + 0.08, b.gy + 0.08, 1.26, 1.22, cam);
  ctx.fillStyle = '#c8af7c';
  diamondPath(ctx, pth.top, pth.right, pth.bottom, pth.left);
  ctx.fill();

  // Grange grecque en pierre & chaux avec toit terre cuite strié
  drawCastShadow(ctx, b.gx + 0.12, b.gy + 0.12, 1.08, 1.02, 16, cam, 0.25);
  drawIsoBox(ctx, b.gx + 0.12, b.gy + 0.12, 1.08, 1.02, 0, 12.5, cam, {
    leftColor: '#f5edd8',
    rightColor: '#cec2a8',
    baseBand: true,
    stoneCourses: true,
  });
  drawWindowDoor(ctx, { gx: b.gx + 0.12, gy: b.gy + 0.12, w: 1.08, h: 1.02 }, 'left', 0.5, 0, 0.34, 8, cam, 'door');
  drawTerracottaRoof(ctx, b.gx + 0.12, b.gy + 0.12, 1.08, 1.02, 12.5, 8.5, cam);

  // Charrette de moisson en bois + gerbes de blé liées
  const cart = localToScreen(b, 1.52, 0.72, cam);
  ctx.fillStyle = PALETTE.shadowSoft;
  ctx.beginPath();
  ctx.ellipse(cart.sx + 2 * z, cart.sy + 1.2 * z, 7.2 * z, 3.0 * z, 0.1, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = PALETTE.woodBase;
  ctx.fillRect(cart.sx - 6.2 * z, cart.sy - 4.4 * z, 11.5 * z, 3.6 * z);
  ctx.fillStyle = '#efd068';
  ctx.beginPath();
  ctx.ellipse(cart.sx - 0.5 * z, cart.sy - 5.0 * z, 5.2 * z, 2.5 * z, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = PALETTE.woodDark;
  ctx.beginPath();
  ctx.arc(cart.sx - 2.6 * z, cart.sy - 0.6 * z, 2.2 * z, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.arc(cart.sx + 2.8 * z, cart.sy - 0.6 * z, 2.2 * z, 0, Math.PI * 2);
  ctx.fill();

  // Gerbes de blé dressées en faisceau près de la grange
  const shv = localToScreen(b, 0.62, 1.56, cam);
  ctx.fillStyle = '#cf9e32';
  ctx.beginPath();
  ctx.ellipse(shv.sx, shv.sy - 3.6 * z, 5.0 * z, 4.4 * z, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#f2d36b';
  ctx.beginPath();
  ctx.ellipse(shv.sx - 1.2 * z, shv.sy - 4.6 * z, 3.2 * z, 2.8 * z, -0.15, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#8b5e2a';
  ctx.lineWidth = Math.max(0.8, 1.2 * z);
  ctx.beginPath();
  ctx.moveTo(shv.sx - 4.2 * z, shv.sy - 2.6 * z);
  ctx.lineTo(shv.sx + 4.2 * z, shv.sy - 2.6 * z);
  ctx.stroke();
}

function drawSheepFarm(ctx, b, cam, animTime) {
  const z = cam.zoom;
  const d = getFootprintDiamond(b.gx + 0.06, b.gy + 0.06, 2.88, 2.88, cam);

  // Pâturage vallonné herbe & terre piétinée près de la bergerie
  ctx.fillStyle = '#8fae4c';
  diamondPath(ctx, d.top, d.right, d.bottom, d.left);
  ctx.fill();

  const worn = getFootprintDiamond(b.gx + 0.2, b.gy + 0.2, 1.75, 1.45, cam);
  ctx.fillStyle = 'rgba(188, 162, 112, 0.56)';
  diamondPath(ctx, worn.top, worn.right, worn.bottom, worn.left);
  ctx.fill();

  // Clôture rustique en muret de pierre sèche + poteaux de bois
  ctx.strokeStyle = '#afa38c';
  ctx.lineWidth = Math.max(1.8, 3.2 * z);
  diamondPath(ctx, d.top, d.right, d.bottom, d.left);
  ctx.stroke();
  ctx.strokeStyle = '#d8ceb8';
  ctx.lineWidth = Math.max(0.8, 1.4 * z);
  ctx.beginPath();
  ctx.moveTo(d.left.sx, d.left.sy - 0.6 * z);
  ctx.lineTo(d.top.sx, d.top.sy - 0.6 * z);
  ctx.lineTo(d.right.sx, d.right.sy - 0.6 * z);
  ctx.stroke();

  // Poteaux de clôture en bois sur les 4 côtés
  ctx.strokeStyle = PALETTE.woodDark;
  ctx.lineWidth = Math.max(1.1, 1.8 * z);
  for (const [lx, ly] of [[0.1, 0.1], [1.5, 0.1], [2.9, 0.1], [2.9, 1.5], [2.9, 2.9], [1.5, 2.9], [0.1, 2.9], [0.1, 1.5]]) {
    const pp = localToScreen(b, lx, ly, cam);
    ctx.beginPath();
    ctx.moveTo(pp.sx, pp.sy);
    ctx.lineTo(pp.sx, pp.sy - 5.2 * z);
    ctx.stroke();
  }

  // Bergerie en pierre & appentis de tonte en bois
  drawCastShadow(ctx, b.gx + 0.16, b.gy + 0.16, 1.24, 1.12, 16, cam, 0.25);
  drawIsoBox(ctx, b.gx + 0.16, b.gy + 0.16, 1.24, 1.12, 0, 12, cam, {
    leftColor: '#f4ecd8',
    rightColor: '#ccc1a8',
    baseBand: true,
    stoneCourses: true,
  });
  drawWindowDoor(ctx, { gx: b.gx + 0.16, gy: b.gy + 0.16, w: 1.24, h: 1.12 }, 'left', 0.5, 0, 0.34, 7.8, cam, 'door');
  drawTerracottaRoof(ctx, b.gx + 0.16, b.gy + 0.16, 1.24, 1.12, 12, 7.8, cam);

  // Appentis de tonte (auvent bois + ballots de foin doré)
  const hayP = localToScreen(b, 1.72, 0.58, cam);
  ctx.fillStyle = PALETTE.shadowSoft;
  ctx.beginPath();
  ctx.ellipse(hayP.sx + 2 * z, hayP.sy + 1.2 * z, 7.8 * z, 3.4 * z, 0.1, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#d9a93b';
  ctx.beginPath();
  ctx.ellipse(hayP.sx - 2 * z, hayP.sy - 2.6 * z, 5.2 * z, 3.6 * z, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#ecd06a';
  ctx.beginPath();
  ctx.ellipse(hayP.sx + 2.4 * z, hayP.sy - 2.2 * z, 4.4 * z, 3.0 * z, 0, 0, Math.PI * 2);
  ctx.fill();

  // Abreuvoir en pierre taillée rempli d'eau fraîche
  const tr = localToScreen(b, 2.34, 0.88, cam);
  ctx.fillStyle = PALETTE.shadowSoft;
  ctx.beginPath();
  ctx.ellipse(tr.sx + 1.5 * z, tr.sy + 1.4 * z, 7.2 * z, 3.0 * z, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#b4a992';
  ctx.fillRect(tr.sx - 6.6 * z, tr.sy - 2.4 * z, 13.2 * z, 4.4 * z);
  ctx.fillStyle = '#dcd3be';
  ctx.fillRect(tr.sx - 6.6 * z, tr.sy - 3.2 * z, 13.2 * z, 2.2 * z);
  ctx.fillStyle = '#40b0d0';
  ctx.fillRect(tr.sx - 5.2 * z, tr.sy - 2.6 * z, 10.4 * z, 1.8 * z);

  // Troupeau de moutons laineux plus grands & lisibles (toison bouffante, pattes, tête & ombre)
  const sheepCoords = [
    [1.45, 1.52, 0, 1],
    [2.18, 1.72, 1.6, -1],
    [0.98, 2.12, 3.1, 1],
    [1.82, 2.26, 4.5, 1],
    [2.38, 2.34, 5.7, -1],
  ];
  for (const [lx, ly, ph, dir] of sheepCoords) {
    const hop = Math.abs(Math.sin(animTime * 1.8 + ph)) * 1.1 * z;
    const p = localToScreen(b, lx, ly, cam);

    ctx.fillStyle = PALETTE.shadow;
    ctx.beginPath();
    ctx.ellipse(p.sx + 1.4 * z, p.sy + 0.8 * z, 5.2 * z, 2.2 * z, 0, 0, Math.PI * 2);
    ctx.fill();

    // Petites pattes sombres
    ctx.strokeStyle = '#4a3d33';
    ctx.lineWidth = Math.max(0.8, 1.1 * z);
    ctx.beginPath();
    ctx.moveTo(p.sx - 2.2 * z, p.sy - 1.2 * z - hop);
    ctx.lineTo(p.sx - 2.2 * z, p.sy + 0.6 * z);
    ctx.moveTo(p.sx + 2.0 * z, p.sy - 1.2 * z - hop);
    ctx.lineTo(p.sx + 2.0 * z, p.sy + 0.6 * z);
    ctx.stroke();

    // Toison bouffante en 3 touches crème ombrées
    ctx.fillStyle = '#e4dcc8';
    ctx.beginPath();
    ctx.ellipse(p.sx, p.sy - 3.0 * z - hop, 5.0 * z, 3.3 * z, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#fcf8ec';
    ctx.beginPath();
    ctx.ellipse(p.sx - 0.8 * z, p.sy - 3.7 * z - hop, 3.8 * z, 2.6 * z, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.ellipse(p.sx + 1.8 * z, p.sy - 3.3 * z - hop, 2.6 * z, 2.2 * z, 0, 0, Math.PI * 2);
    ctx.fill();

    // Tête sombre + oreille
    ctx.fillStyle = '#45382e';
    ctx.beginPath();
    ctx.arc(p.sx + dir * 4.4 * z, p.sy - 3.6 * z - hop, 1.85 * z, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawOliveGrove(ctx, b, cam) {
  const z = cam.zoom;
  const w = b.w || 2;
  const h = b.h || 2;

  // Terrasse de verger méditerranéen en terre chaude labourée & muret de pierre sèche
  const outer = getFootprintDiamond(b.gx + 0.05, b.gy + 0.05, w - 0.1, h - 0.1, cam);
  ctx.fillStyle = '#b49c6c';
  diamondPath(ctx, outer.top, outer.right, outer.bottom, outer.left);
  ctx.fill();

  const inner = getFootprintDiamond(b.gx + 0.12, b.gy + 0.12, w - 0.24, h - 0.24, cam);
  ctx.fillStyle = '#a89660';
  diamondPath(ctx, inner.top, inner.right, inner.bottom, inner.left);
  ctx.fill();

  // Sillons doux de terre cultivée ocre & bandes d'herbe entre les rangées d'oliviers
  if (z >= 0.45) {
    for (let r = 0; r < 4; r++) {
      const fy = 0.34 + r * 0.42;
      const pA = localToScreen(b, 0.22, fy, cam);
      const pB = localToScreen(b, w - 0.22, fy, cam);
      ctx.strokeStyle = r % 2 === 0 ? 'rgba(130, 102, 58, 0.46)' : 'rgba(134, 158, 72, 0.45)';
      ctx.lineWidth = Math.max(1.2, 2.8 * z);
      ctx.beginPath();
      ctx.moveTo(pA.sx, pA.sy);
      ctx.lineTo(pB.sx, pB.sy);
      ctx.stroke();
    }
  }

  // Muret de pierre sèche rustique avec ouverture d'entrée sur le côté avant SW
  ctx.strokeStyle = '#9c907a';
  ctx.lineWidth = Math.max(1.8, 3.2 * z);
  ctx.beginPath();
  ctx.moveTo(outer.left.sx, outer.left.sy);
  ctx.lineTo(outer.top.sx, outer.top.sy);
  ctx.lineTo(outer.right.sx, outer.right.sy);
  ctx.lineTo(outer.bottom.sx, outer.bottom.sy);
  ctx.stroke();
  // Arête claire ensoleillée sur le muret NW/NE
  ctx.strokeStyle = '#e2d8c2';
  ctx.lineWidth = Math.max(0.8, 1.4 * z);
  ctx.beginPath();
  ctx.moveTo(outer.left.sx, outer.left.sy - 0.8 * z);
  ctx.lineTo(outer.top.sx, outer.top.sy - 0.8 * z);
  ctx.lineTo(outer.right.sx, outer.right.sy - 0.8 * z);
  ctx.stroke();

  // 5 grands oliviers méditerranéens généreux (1.35×) à houppiers argentés feuillus
  const treeCoords = [
    [0.50, 0.44, 1.38],
    [1.46, 0.46, 1.32],
    [1.00, 0.96, 1.44],
    [0.48, 1.46, 1.36],
    [1.50, 1.46, 1.34],
  ];
  for (const [lx, ly, sc] of treeCoords) {
    const tp = localToScreen(b, lx, ly, cam);
    drawMiniOlive(ctx, tp.sx, tp.sy, sc, z);
  }

  // Paniers tressés pleins d'olives & amphore de récolte près de l'entrée
  if (z >= 0.48) {
    const bk = localToScreen(b, 0.96, 1.66, cam);
    ctx.fillStyle = PALETTE.shadowSoft;
    ctx.beginPath();
    ctx.ellipse(bk.sx + 1.4 * z, bk.sy + 0.6 * z, 4.4 * z, 2.0 * z, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#c49350';
    ctx.beginPath();
    ctx.ellipse(bk.sx, bk.sy - 1.6 * z, 3.8 * z, 2.2 * z, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#4f682e';
    ctx.beginPath();
    ctx.ellipse(bk.sx, bk.sy - 2.7 * z, 2.8 * z, 1.3 * z, 0, 0, Math.PI * 2);
    ctx.fill();

    const jr = localToScreen(b, 1.28, 1.72, cam);
    drawAmphora(ctx, jr.sx, jr.sy, z * 1.22, '#b9643a');
  }
}

function drawOlivePress(ctx, b, cam, animTime = 0) {
  const z = cam.zoom;
  const w = b.w || 3;
  const h = b.h || 3;

  drawCastShadow(ctx, b.gx + 0.06, b.gy + 0.06, w - 0.12, h - 0.12, 10, cam, 0.24);
  drawPlinth(ctx, b.gx + 0.06, b.gy + 0.06, w - 0.12, h - 0.12, 2.4, cam, 'stone');
  drawCourtyard(ctx, b.gx + 0.12, b.gy + 0.12, w - 0.24, h - 0.24, 2.4, cam, 'stone');

  // Grand bâtiment de presse en pierre & chaux (aile NW)
  const houseW = Math.max(1.05, w * 0.48);
  const houseH = Math.max(1.05, h * 0.44);
  drawCastShadow(ctx, b.gx + 0.16, b.gy + 0.16, houseW, houseH, 20, cam, 0.26);
  drawIsoBox(ctx, b.gx + 0.16, b.gy + 0.16, houseW, houseH, 2.4, 14.8, cam, {
    leftColor: '#f5eedc',
    rightColor: '#cac0aa',
    friezeColor: '#66823a',
    baseBand: true,
    stoneCourses: true,
    cornice: true,
  });
  drawWindowDoor(ctx, { gx: b.gx + 0.16, gy: b.gy + 0.16, w: houseW, h: houseH }, 'left', 0.5, 2.4, 0.28, 8.5, cam, 'door');
  drawWindowDoor(ctx, { gx: b.gx + 0.16, gy: b.gy + 0.16, w: houseW, h: houseH }, 'right', 0.5, 6.5, 0.24, 4.6, cam, 'window_wood');
  drawTerracottaRoof(ctx, b.gx + 0.16, b.gy + 0.16, houseW, houseH, 17.2, 8.2, cam);

  // Presse à levier en poutre de bois + contrepoids de pierre & cuve de décantation (aile SW)
  const beamBase = localToScreen(b, 0.42, 1.72, cam);
  const beamTip = localToScreen(b, 1.18, 2.02, cam);
  const pressLift = 2.4 * z;
  // Cuve d'huile décantée vert-or
  drawIsoBox(ctx, b.gx + 0.36, b.gy + 1.58, 0.52, 0.46, 2.4, 4.2, cam, {
    topColor: '#768d3a',
    leftColor: '#d2c8b2',
    rightColor: '#9e9582',
  });
  // Contrepoids en pierre suspendu au bout du levier
  drawIsoBox(ctx, b.gx + 1.06, b.gy + 1.88, 0.34, 0.32, 2.4, 4.5, cam, {
    topColor: '#dfd7c4',
    leftColor: '#c2b8a2',
    rightColor: '#8d8574',
  });
  // Grande poutre-levier en cèdre + vis de presse
  ctx.strokeStyle = PALETTE.woodDark;
  ctx.lineWidth = Math.max(1.8, 3.0 * z);
  ctx.beginPath();
  ctx.moveTo(beamBase.sx - 3 * z, beamBase.sy - pressLift - 11 * z);
  ctx.lineTo(beamTip.sx + 2 * z, beamTip.sy - pressLift - 7.5 * z);
  ctx.stroke();
  ctx.strokeStyle = PALETTE.woodLight;
  ctx.lineWidth = Math.max(0.7, 1.1 * z);
  ctx.beginPath();
  ctx.moveTo(beamBase.sx - 3 * z, beamBase.sy - pressLift - 12 * z);
  ctx.lineTo(beamTip.sx + 2 * z, beamTip.sy - pressLift - 8.5 * z);
  ctx.stroke();

  // Grand broyeur d'olives antique (trapetum) en pierre circulaire dans la cour Est
  const mill = localToScreen(b, w * 0.72, h * 0.66, cam);
  const millY = mill.sy - pressLift;
  ctx.fillStyle = PALETTE.shadowCool;
  ctx.beginPath();
  ctx.ellipse(mill.sx + 3.0 * z, millY + 1.5 * z, 12.2 * z, 6.0 * z, 0.1, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = '#c4ba9f';
  ctx.beginPath();
  ctx.ellipse(mill.sx, millY - 0.6 * z, 11.2 * z, 5.8 * z, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#e6decb';
  ctx.beginPath();
  ctx.ellipse(mill.sx, millY - 2.6 * z, 11.0 * z, 5.6 * z, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#6f8238';
  ctx.beginPath();
  ctx.ellipse(mill.sx, millY - 2.8 * z, 7.6 * z, 3.8 * z, 0, 0, Math.PI * 2);
  ctx.fill();

  const ang = animTime * 0.9 + (b.id || 0);
  const armX = Math.cos(ang) * 10.0 * z;
  const armY = Math.sin(ang) * 4.4 * z;
  ctx.fillStyle = '#b4aa94';
  ctx.beginPath();
  ctx.ellipse(mill.sx + armX * 0.42, millY - 4.6 * z + armY * 0.42, 3.2 * z, 3.8 * z, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = PALETTE.woodDark;
  ctx.lineWidth = Math.max(1.4, 2.3 * z);
  ctx.beginPath();
  ctx.moveTo(mill.sx, millY - 2.8 * z);
  ctx.lineTo(mill.sx, millY - 13.0 * z);
  ctx.moveTo(mill.sx, millY - 8.8 * z);
  ctx.lineTo(mill.sx + armX, millY - 7.8 * z + armY);
  ctx.stroke();

  // Grappe généreuse d'amphores d'huile (terre cuite & vert olive, bien visibles !)
  const amphCoords = [
    [0.44, h - 0.34, '#68863c'],
    [0.74, h - 0.30, '#c06238'],
    [1.06, h - 0.34, '#7b9948'],
    [1.38, h - 0.30, '#68863c'],
    [1.70, h - 0.34, '#c06238'],
    [0.58, h - 0.56, '#7b9948'],
  ];
  for (const [ax, ay, col] of amphCoords) {
    const ap = localToScreen(b, ax, ay, cam);
    drawAmphora(ctx, ap.sx, ap.sy - pressLift, z * 1.32, col);
  }

  // Oliviers ornementaux sur le côté NE de la cour
  const ol1 = localToScreen(b, w - 0.46, 0.58, cam);
  drawMiniOlive(ctx, ol1.sx, ol1.sy - pressLift, 1.12, z);
  if (w >= 3) {
    const ol2 = localToScreen(b, w - 0.94, 0.44, cam);
    drawMiniOlive(ctx, ol2.sx, ol2.sy - pressLift, 0.94, z);
  }
}

function drawMarbleQuarry(ctx, b, cam, animTime = 0) {
  const z = cam.zoom;

  // 1. Intégration organique dans la colline : poussière de marbre concassé & blocs d'éboulis périphériques
  const apronD = getFootprintDiamond(b.gx + 0.02, b.gy + 0.02, 2.96, 2.96, cam);
  ctx.fillStyle = 'rgba(206, 198, 180, 0.72)';
  diamondPath(ctx, apronD.top, apronD.right, apronD.bottom, apronD.left);
  ctx.fill();

  const deckLift = 2.0 * z;
  const liftPt = (p, lift = deckLift) => ({ sx: p.sx, sy: p.sy - lift });
  drawPlinth(ctx, b.gx + 0.08, b.gy + 0.08, 2.84, 2.84, 2.0, cam, 'stone');

  const rimOuter = getFootprintDiamond(b.gx + 0.13, b.gy + 0.13, 2.74, 2.74, cam);
  ctx.fillStyle = '#dfd7c6';
  diamondPath(ctx, liftPt(rimOuter.top), liftPt(rimOuter.right), liftPt(rimOuter.bottom), liftPt(rimOuter.left));
  ctx.fill();

  // Blocs rocheux d'éboulis ancrant le pourtour de la carrière dans la montagne
  const rubblePts = [
    [0.14, 0.96, 4.2], [0.18, 1.56, 3.6], [2.78, 0.56, 4.0],
    [2.82, 1.18, 3.8], [1.62, 2.84, 3.6], [2.22, 2.76, 4.2],
  ];
  for (const [rx, ry, rad] of rubblePts) {
    const rp = localToScreen(b, rx, ry, cam);
    ctx.fillStyle = PALETTE.marbleRight;
    ctx.beginPath();
    ctx.ellipse(rp.sx, rp.sy - 0.6 * z, rad * z, rad * 0.48 * z, 0.12, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#e8e1d2';
    ctx.beginPath();
    ctx.ellipse(rp.sx - 0.6 * z, rp.sy - 1.3 * z, rad * 0.72 * z, rad * 0.36 * z, 0.1, 0, Math.PI * 2);
    ctx.fill();
  }

  // Helper géométrique exact pour creuser un gradin isométrique à fort contraste ombre/soleil
  const drawSunkenBench = (gx, gy, w, h, topLiftPx, dropPx, pal) => {
    const raw = getFootprintDiamond(gx, gy, w, h, cam);
    const R = {
      top: liftPt(raw.top, topLiftPx),
      right: liftPt(raw.right, topLiftPx),
      bottom: liftPt(raw.bottom, topLiftPx),
      left: liftPt(raw.left, topLiftPx),
    };
    const maxD = Math.min(
      dropPx,
      Math.max(1, (R.right.sx - R.top.sx) * 0.72),
      Math.max(1, (R.top.sx - R.left.sx) * 0.72)
    );
    const iTop = { sx: R.top.sx, sy: R.top.sy + maxD };
    const iLeft = { sx: R.left.sx + maxD, sy: R.left.sy + maxD * 0.5 };
    const iRight = { sx: R.right.sx - maxD, sy: R.right.sy + maxD * 0.5 };

    // Fond du gradin excavé
    ctx.fillStyle = pal.floor;
    diamondPath(ctx, iTop, iRight, R.bottom, iLeft);
    ctx.fill();

    // Paroi verticale NW (ombre fraîche profonde bleu-ardoise)
    ctx.fillStyle = pal.wallNW;
    ctx.beginPath();
    ctx.moveTo(R.top.sx, R.top.sy);
    ctx.lineTo(R.left.sx, R.left.sy);
    ctx.lineTo(iLeft.sx, iLeft.sy);
    ctx.lineTo(iTop.sx, iTop.sy);
    ctx.closePath();
    ctx.fill();

    // Ombre portée sous la lèvre supérieure du gradin NW (accentue le creux)
    ctx.strokeStyle = 'rgba(24, 38, 56, 0.42)';
    ctx.lineWidth = Math.max(0.9, 1.7 * z);
    ctx.beginPath();
    ctx.moveTo(R.left.sx + 1 * z, R.left.sy + 0.8 * z);
    ctx.lineTo(R.top.sx, R.top.sy + 1.0 * z);
    ctx.stroke();

    // Paroi verticale NE (marbre Pentélique baigné de plein soleil)
    ctx.fillStyle = pal.wallNE;
    ctx.beginPath();
    ctx.moveTo(R.top.sx, R.top.sy);
    ctx.lineTo(R.right.sx, R.right.sy);
    ctx.lineTo(iRight.sx, iRight.sy);
    ctx.lineTo(iTop.sx, iTop.sy);
    ctx.closePath();
    ctx.fill();

    // Stries verticales d'extraction au pic & strates géologiques
    if (z >= 0.46) {
      ctx.strokeStyle = pal.strata;
      ctx.lineWidth = Math.max(0.6, 0.9 * z);
      ctx.beginPath();
      ctx.moveTo(R.left.sx + maxD * 0.5, R.left.sy + maxD * 0.25);
      ctx.lineTo(R.top.sx, R.top.sy + maxD * 0.5);
      ctx.lineTo(R.right.sx - maxD * 0.5, R.right.sy + maxD * 0.25);
      ctx.stroke();

      const cuts = 5;
      ctx.strokeStyle = pal.chiselNW;
      ctx.lineWidth = Math.max(0.5, 0.75 * z);
      for (let i = 1; i < cuts; i++) {
        const f = i / cuts;
        ctx.beginPath();
        ctx.moveTo(R.top.sx + (R.left.sx - R.top.sx) * f, R.top.sy + (R.left.sy - R.top.sy) * f);
        ctx.lineTo(iTop.sx + (iLeft.sx - iTop.sx) * f, iTop.sy + (iLeft.sy - iTop.sy) * f);
        ctx.stroke();
      }
      ctx.strokeStyle = pal.chiselNE;
      for (let i = 1; i < cuts; i++) {
        const f = i / cuts;
        ctx.beginPath();
        ctx.moveTo(R.top.sx + (R.right.sx - R.top.sx) * f, R.top.sy + (R.right.sy - R.top.sy) * f);
        ctx.lineTo(iTop.sx + (iRight.sx - iTop.sx) * f, iTop.sy + (iRight.sy - iTop.sy) * f);
        ctx.stroke();
      }
    }

    // Rebord net : arête d'ombre arrière + arête lumineuse avant
    ctx.strokeStyle = 'rgba(54, 68, 86, 0.62)';
    ctx.lineWidth = Math.max(0.7, 1.1 * z);
    ctx.beginPath();
    ctx.moveTo(R.left.sx, R.left.sy);
    ctx.lineTo(R.top.sx, R.top.sy);
    ctx.lineTo(R.right.sx, R.right.sy);
    ctx.stroke();

    ctx.strokeStyle = 'rgba(255, 252, 244, 0.85)';
    ctx.lineWidth = Math.max(0.8, 1.25 * z);
    ctx.beginPath();
    ctx.moveTo(R.left.sx, R.left.sy);
    ctx.lineTo(R.bottom.sx, R.bottom.sy);
    ctx.lineTo(R.right.sx, R.right.sy);
    ctx.stroke();

    return { R, iTop, iLeft, iRight, drop: maxD };
  };

  // 2. Trois gradins creusés en amphithéâtre Pentélique à clair-obscur saisissant
  const bench1 = drawSunkenBench(b.gx + 0.56, b.gy + 0.30, 2.24, 2.02, deckLift, 6.4 * z, {
    floor: '#cfc8bc',
    wallNW: '#6c7f98',
    wallNE: '#fdf9ef',
    strata: 'rgba(54, 68, 88, 0.52)',
    chiselNW: 'rgba(30, 44, 62, 0.48)',
    chiselNE: 'rgba(170, 162, 146, 0.48)',
  });

  const bench2 = drawSunkenBench(b.gx + 0.88, b.gy + 0.58, 1.64, 1.48, deckLift - bench1.drop, 6.2 * z, {
    floor: '#aab3bf',
    wallNW: '#5c708a',
    wallNE: '#f5efe2',
    strata: 'rgba(42, 56, 76, 0.55)',
    chiselNW: 'rgba(22, 36, 54, 0.52)',
    chiselNE: 'rgba(156, 148, 134, 0.48)',
  });

  const bench3 = drawSunkenBench(
    b.gx + 1.18,
    b.gy + 0.88,
    1.04,
    0.94,
    deckLift - bench1.drop - bench2.drop,
    5.6 * z,
    {
      floor: '#8591a0',
      wallNW: '#4a5d76',
      wallNE: '#ebe4d6',
      strata: 'rgba(32, 46, 64, 0.58)',
      chiselNW: 'rgba(18, 30, 46, 0.55)',
      chiselNE: 'rgba(142, 134, 120, 0.48)',
    }
  );

  // Détails de fond de fosse (rainures de découpe, infiltration turquoise & échelle proprement DANS la fosse !)
  const pitCx = (bench3.iLeft.sx + bench3.iRight.sx) * 0.5;
  const pitCy = (bench3.iTop.sy + bench3.R.bottom.sy) * 0.5;
  if (z >= 0.48) {
    ctx.strokeStyle = 'rgba(34, 46, 64, 0.56)';
    ctx.lineWidth = Math.max(0.55, 0.85 * z);
    ctx.beginPath();
    ctx.moveTo(bench3.iTop.sx - 4 * z, bench3.iTop.sy + 2 * z);
    ctx.lineTo(bench3.R.bottom.sx - 4 * z, bench3.R.bottom.sy - 2 * z);
    ctx.moveTo(bench3.iLeft.sx + 4 * z, bench3.iLeft.sy - 0.8 * z);
    ctx.lineTo(bench3.iRight.sx - 4 * z, bench3.iRight.sy + 0.8 * z);
    ctx.stroke();

    ctx.fillStyle = 'rgba(66, 152, 182, 0.58)';
    ctx.beginPath();
    ctx.ellipse(pitCx + 3.8 * z, pitCy + 2.0 * z, 4.4 * z, 1.9 * z, -0.15, 0, Math.PI * 2);
    ctx.fill();

    // Échelle de bois avec barreaux appuyée CONTRE la paroi NE à l'intérieur du gradin 2
    const ladX = bench2.R.top.sx + (bench2.R.right.sx - bench2.R.top.sx) * 0.52;
    const ladY = bench2.R.top.sy + (bench2.R.right.sy - bench2.R.top.sy) * 0.52;
    ctx.strokeStyle = PALETTE.woodDark;
    ctx.lineWidth = Math.max(0.8, 1.2 * z);
    ctx.beginPath();
    ctx.moveTo(ladX - 1.5 * z, ladY + 0.4 * z);
    ctx.lineTo(ladX - 3.0 * z, ladY + bench2.drop + 1.8 * z);
    ctx.moveTo(ladX + 1.5 * z, ladY + 1.6 * z);
    ctx.lineTo(ladX + 0.0 * z, ladY + bench2.drop + 3.0 * z);
    for (let r = 1; r <= 3; r++) {
      const f = r / 4;
      ctx.moveTo(ladX - (1.5 + 1.5 * f) * z, ladY + (0.4 + (bench2.drop + 1.4) * f) * z);
      ctx.lineTo(ladX + (1.5 - 1.5 * f) * z, ladY + (1.6 + (bench2.drop + 1.4) * f) * z);
    }
    ctx.stroke();
  }

  // Bloc à demi détaché au fond de la fosse avec coins de bois/fer
  const deepBaseZ = -(bench1.drop + bench2.drop + bench3.drop) / Math.max(0.01, z) + 2.0;
  drawIsoBox(ctx, b.gx + 1.24, b.gy + 1.14, 0.42, 0.34, deepBaseZ, 4.4, cam, {
    topColor: '#f8f5ec',
    leftColor: '#ebe5d8',
    rightColor: '#7a8a9f',
    strokeColor: 'rgba(54, 68, 86, 0.5)',
  });

  // 3. Atelier des tailleurs de marbre sur le rebord NW + poussière de taille
  drawCastShadow(ctx, b.gx + 0.14, b.gy + 0.14, 0.84, 0.72, 12, cam, 0.25);
  drawIsoBox(ctx, b.gx + 0.14, b.gy + 0.14, 0.84, 0.72, 2.0, 9.0, cam, {
    leftColor: '#f3ebd8',
    rightColor: '#c7bea8',
    baseBand: true,
    stoneCourses: true,
  });
  drawWindowDoor(ctx, { gx: b.gx + 0.14, gy: b.gy + 0.14, w: 0.84, h: 0.72 }, 'left', 0.52, 2.0, 0.34, 6.0, cam, 'door');
  drawTerracottaRoof(ctx, b.gx + 0.14, b.gy + 0.14, 0.84, 0.72, 11.0, 5.5, cam);

  // 4. Parc à blocs taillés (quai avant SW) : rouleaux en bois, dalles veinées & sangles propres (zéro "X"!)
  const skidP = localToScreen(b, 0.68, 2.48, cam);
  ctx.strokeStyle = PALETTE.woodDark;
  ctx.lineWidth = Math.max(1.1, 1.8 * z);
  ctx.beginPath();
  ctx.moveTo(skidP.sx - 14 * z, skidP.sy - 3.4 * z);
  ctx.lineTo(skidP.sx + 12 * z, skidP.sy + 3.2 * z);
  ctx.moveTo(skidP.sx - 11 * z, skidP.sy - 5.2 * z);
  ctx.lineTo(skidP.sx + 15 * z, skidP.sy + 1.4 * z);
  ctx.stroke();

  drawCastShadow(ctx, b.gx + 0.22, b.gy + 1.94, 0.7, 0.6, 12, cam, 0.25);
  drawIsoBox(ctx, b.gx + 0.22, b.gy + 1.94, 0.7, 0.6, 2.0, 6.2, cam, {
    topColor: '#f5f1e6',
    leftColor: '#e8e2d4',
    rightColor: '#8291a8',
    strokeColor: 'rgba(64, 78, 96, 0.45)',
  });
  drawIsoBox(ctx, b.gx + 0.28, b.gy + 2.0, 0.56, 0.46, 8.2, 4.6, cam, {
    topColor: '#faf7ef',
    leftColor: '#efe9dc',
    rightColor: '#8c9bb0',
    strokeColor: 'rgba(64, 78, 96, 0.42)',
  });
  drawIsoBox(ctx, b.gx + 0.98, b.gy + 2.16, 0.62, 0.5, 2.0, 5.4, cam, {
    topColor: '#f5f1e6',
    leftColor: '#e8e2d4',
    rightColor: '#8291a8',
    strokeColor: 'rgba(64, 78, 96, 0.45)',
  });
  // Délicates veines parallèles sur les dalles équarries (sans trait croisé en X)
  if (z >= 0.55) {
    const vP = localToScreen(b, 0.56, 2.24, cam);
    ctx.strokeStyle = PALETTE.marbleVeinBlue;
    ctx.lineWidth = Math.max(0.55, 0.9 * z);
    ctx.beginPath();
    ctx.moveTo(vP.sx - 5.5 * z, vP.sy - 13.4 * z);
    ctx.quadraticCurveTo(vP.sx, vP.sy - 12.6 * z, vP.sx + 5.2 * z, vP.sy - 13.8 * z);
    ctx.stroke();
    // Sangle de chanvre parallèle sur le bloc avant droit
    const sP = localToScreen(b, 1.28, 2.40, cam);
    ctx.strokeStyle = '#7c5d3a';
    ctx.lineWidth = Math.max(0.6, 0.95 * z);
    ctx.beginPath();
    ctx.moveTo(sP.sx - 3.5 * z, sP.sy - 8.2 * z);
    ctx.lineTo(sP.sx + 3.5 * z, sP.sy - 6.6 * z);
    ctx.stroke();
  }

  // 5. Grande grue antique renforcée (chèvre massive à contreventement X, cabestan & bloc 3D suspendu)
  const legL = localToScreen(b, 2.02, 2.16, cam);
  const legR = localToScreen(b, 2.58, 1.52, cam);
  const winch = localToScreen(b, 2.58, 2.40, cam);
  const sway = Math.sin(animTime * 1.4 + (b.id || 1)) * 1.2 * z;
  const apex = { sx: (legL.sx + legR.sx) * 0.5 - 12.5 * z, sy: (legL.sy + legR.sy) * 0.5 - 38 * z };

  // Ombre portée de la grue projetée vers l'Est
  ctx.strokeStyle = 'rgba(22, 36, 52, 0.24)';
  ctx.lineWidth = Math.max(1.8, 3.0 * z);
  ctx.beginPath();
  ctx.moveTo(legL.sx, legL.sy - deckLift);
  ctx.lineTo(apex.sx + 20 * z, legL.sy - deckLift + 4 * z);
  ctx.lineTo(legR.sx, legR.sy - deckLift);
  ctx.stroke();

  // Contrepoids en pierre & treuil à cabestan arrière
  drawIsoBox(ctx, b.gx + 2.34, b.gy + 2.22, 0.42, 0.38, 2.0, 5.0, cam, {
    topColor: '#dfd7c6',
    leftColor: '#c4ba9e',
    rightColor: '#8d8472',
  });
  ctx.strokeStyle = PALETTE.woodDark;
  ctx.lineWidth = Math.max(1.2, 2.0 * z);
  ctx.beginPath();
  ctx.moveTo(winch.sx - 5 * z, winch.sy - deckLift - 4.5 * z);
  ctx.lineTo(winch.sx + 5 * z, winch.sy - deckLift - 8 * z);
  ctx.moveTo(winch.sx + 1 * z, winch.sy - deckLift - 9.5 * z);
  ctx.lineTo(winch.sx - 1 * z, winch.sy - deckLift - 2.5 * z);
  ctx.stroke();

  // Hauban arrière tendu
  ctx.strokeStyle = '#685236';
  ctx.lineWidth = Math.max(0.9, 1.3 * z);
  ctx.beginPath();
  ctx.moveTo(winch.sx, winch.sy - deckLift - 5.5 * z);
  ctx.lineTo(apex.sx, apex.sy);
  ctx.stroke();

  // Poutres principales épaisses en cèdre (corps sombre + arête ensoleillée)
  ctx.strokeStyle = PALETTE.woodDark;
  ctx.lineWidth = Math.max(2.1, 3.5 * z);
  ctx.beginPath();
  ctx.moveTo(legL.sx, legL.sy - deckLift);
  ctx.lineTo(apex.sx, apex.sy);
  ctx.lineTo(legR.sx, legR.sy - deckLift);
  ctx.stroke();

  ctx.strokeStyle = PALETTE.woodLight;
  ctx.lineWidth = Math.max(0.85, 1.35 * z);
  ctx.beginPath();
  ctx.moveTo(legL.sx - 1.0 * z, legL.sy - deckLift);
  ctx.lineTo(apex.sx - 1.0 * z, apex.sy);
  ctx.moveTo(legR.sx - 0.8 * z, legR.sy - deckLift);
  ctx.lineTo(apex.sx - 0.4 * z, apex.sy);
  ctx.stroke();

  // Entretoises croisées en X sur la chèvre
  const ptOn = (a, bPt, t) => ({ sx: a.sx + (bPt.sx - a.sx) * t, sy: a.sy + (bPt.sy - a.sy) * t });
  const lBase = { sx: legL.sx, sy: legL.sy - deckLift };
  const rBase = { sx: legR.sx, sy: legR.sy - deckLift };
  const l1 = ptOn(lBase, apex, 0.34);
  const r1 = ptOn(rBase, apex, 0.34);
  const l2 = ptOn(lBase, apex, 0.64);
  const r2 = ptOn(rBase, apex, 0.64);
  ctx.strokeStyle = PALETTE.woodBase;
  ctx.lineWidth = Math.max(1.1, 1.8 * z);
  ctx.beginPath();
  ctx.moveTo(l1.sx, l1.sy);
  ctx.lineTo(r1.sx, r1.sy);
  ctx.moveTo(l2.sx, l2.sy);
  ctx.lineTo(r2.sx, r2.sy);
  ctx.moveTo(l1.sx, l1.sy);
  ctx.lineTo(r2.sx, r2.sy);
  ctx.moveTo(r1.sx, r1.sy);
  ctx.lineTo(l2.sx, l2.sy);
  ctx.stroke();

  // Roue de poulie en fer/bronze au sommet
  ctx.fillStyle = '#4c4640';
  ctx.beginPath();
  ctx.arc(apex.sx, apex.sy + 1.8 * z, 2.7 * z, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = PALETTE.goldLight;
  ctx.beginPath();
  ctx.arc(apex.sx - 0.4 * z, apex.sy + 1.4 * z, 1.2 * z, 0, Math.PI * 2);
  ctx.fill();

  const blockX = apex.sx + sway;
  const blockY = apex.sy + 19.5 * z;

  // Ombre nette du bloc suspendu sur le fond sombre de la carrière
  ctx.fillStyle = 'rgba(20, 32, 48, 0.34)';
  ctx.beginPath();
  ctx.ellipse(blockX + 4.0 * z, blockY + 14.2 * z, 6.8 * z, 3.0 * z, 0, 0, Math.PI * 2);
  ctx.fill();

  // Cordages de levage en chanvre & élingues en V
  ctx.strokeStyle = '#6c563a';
  ctx.lineWidth = Math.max(0.9, 1.25 * z);
  ctx.beginPath();
  ctx.moveTo(apex.sx, apex.sy + 2.8 * z);
  ctx.lineTo(blockX, blockY - 3.6 * z);
  ctx.moveTo(blockX, blockY - 3.6 * z);
  ctx.lineTo(blockX - 4.8 * z, blockY + 0.6 * z);
  ctx.moveTo(blockX, blockY - 3.6 * z);
  ctx.lineTo(blockX + 4.8 * z, blockY + 0.6 * z);
  ctx.stroke();

  // Bloc de marbre du Pentélique 3D veiné suspendu
  const bw = 6.0 * z;
  const bh = 3.0 * z;
  const bDepth = 5.2 * z;

  ctx.fillStyle = '#eee8dc';
  ctx.beginPath();
  ctx.moveTo(blockX - bw, blockY);
  ctx.lineTo(blockX, blockY + bh);
  ctx.lineTo(blockX, blockY + bh + bDepth);
  ctx.lineTo(blockX - bw, blockY + bDepth);
  ctx.closePath();
  ctx.fill();

  ctx.fillStyle = '#8b99ae';
  ctx.beginPath();
  ctx.moveTo(blockX, blockY + bh);
  ctx.lineTo(blockX + bw, blockY);
  ctx.lineTo(blockX + bw, blockY + bDepth);
  ctx.lineTo(blockX, blockY + bh + bDepth);
  ctx.closePath();
  ctx.fill();

  ctx.fillStyle = '#faf7ef';
  ctx.beginPath();
  ctx.moveTo(blockX, blockY - bh);
  ctx.lineTo(blockX + bw, blockY);
  ctx.lineTo(blockX, blockY + bh);
  ctx.lineTo(blockX - bw, blockY);
  ctx.closePath();
  ctx.fill();

  ctx.strokeStyle = 'rgba(72, 86, 104, 0.52)';
  ctx.lineWidth = Math.max(0.6, 0.85 * z);
  ctx.stroke();
}

// ============================================================================
// LOGISTIQUE, AGORAS & COMMERCE
// ============================================================================
function drawGranary(ctx, b, cam) {
  const z = cam.zoom;
  drawPlinth(ctx, b.gx + 0.08, b.gy + 0.08, 2.84, 2.84, 4, cam, 'stone');
  drawCastShadow(ctx, b.gx + 0.25, b.gy + 0.22, 2.35, 2.0, 26, cam, 0.25);

  // Grand silo monumental surélevé
  drawIsoBox(ctx, b.gx + 0.28, b.gy + 0.22, 2.32, 1.85, 4, 19, cam, {
    leftColor: '#f6eedb',
    rightColor: '#d4c6ac',
    friezeColor: '#c48636',
    cornice: true,
    stoneCourses: true,
  });
  drawWindowDoor(ctx, { gx: b.gx + 0.28, gy: b.gy + 0.22, w: 2.32, h: 1.85 }, 'left', 0.5, 4, 0.26, 11, cam, 'arch');
  drawTerracottaRoof(ctx, b.gx + 0.28, b.gy + 0.22, 2.32, 1.85, 23, 12, cam);

  // Portique à colonnes sur le quai avant
  for (const lx of [0.55, 1.15, 1.75, 2.35]) {
    const cp = localToScreen(b, lx, 2.68, cam);
    drawDoricColumn(ctx, cp.sx, cp.sy - 4 * z, 11, 1.5, z, { color: 'stone', shadow: false });
  }

  // Sacs de blé proportionnels au stock
  const sacks = Math.min(8, Math.ceil((b.stock || 0) / 4));
  for (let i = 0; i < sacks; i++) {
    const sp = localToScreen(b, 0.65 + (i % 4) * 0.45, 2.35 + Math.floor(i / 4) * 0.26, cam);
    ctx.fillStyle = PALETTE.wheatGold;
    ctx.beginPath();
    ctx.ellipse(sp.sx, sp.sy - 5.5 * z, 3.6 * z, 2.5 * z, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = PALETTE.wheatDark;
    ctx.lineWidth = Math.max(0.5, 0.75 * z);
    ctx.stroke();
  }
}

function drawStorehouse(ctx, b, cam) {
  const z = cam.zoom;
  drawCastShadow(ctx, b.gx + 0.06, b.gy + 0.06, 2.88, 2.88, 8, cam, 0.22);
  drawPlinth(ctx, b.gx + 0.06, b.gy + 0.06, 2.88, 2.88, 2.6, cam, 'stone');
  drawCourtyard(ctx, b.gx + 0.12, b.gy + 0.12, 2.76, 2.76, 2.6, cam, 'stone');

  // Bureau d'intendance à l'arrière NW
  drawCastShadow(ctx, b.gx + 0.18, b.gy + 0.18, 1.25, 0.95, 18, cam, 0.24);
  drawIsoBox(ctx, b.gx + 0.18, b.gy + 0.18, 1.25, 0.95, 2.6, 13.5, cam, {
    leftColor: '#f5ede0',
    rightColor: '#cec2ac',
    friezeColor: '#a66236',
    baseBand: true,
    cornice: true,
  });
  drawWindowDoor(ctx, { gx: b.gx + 0.18, gy: b.gy + 0.18, w: 1.25, h: 0.95 }, 'left', 0.5, 2.6, 0.28, 8, cam, 'door');
  drawTerracottaRoof(ctx, b.gx + 0.18, b.gy + 0.18, 1.25, 0.95, 16.1, 7.5, cam);

  // 4 quais de stockage réalistes sur palettes de bois (Laine, Huile, Marbre, Quai partagé)
  const stocks = b.stocks || {};
  const lift = 2.6 * z;
  const lt = (p) => ({ sx: p.sx, sy: p.sy - lift });
  const bays = [
    { gx: b.gx + 1.62, gy: b.gy + 0.28, kind: 'wool', count: Math.min(4, Math.ceil((stocks.wool || 0) / 3)) },
    { gx: b.gx + 0.28, gy: b.gy + 1.52, kind: 'oil', count: Math.min(4, Math.ceil((stocks.olive_oil || 0) / 3)) },
    { gx: b.gx + 1.54, gy: b.gy + 1.38, kind: 'marble', count: Math.min(4, Math.ceil((stocks.marble || 0) / 3)) },
    { gx: b.gx + 1.56, gy: b.gy + 2.18, kind: 'mixed', count: 0 },
  ];

  for (const bay of bays) {
    // Palette en bois surélevée
    const bd = getFootprintDiamond(bay.gx, bay.gy, 1.02, 0.68, cam);
    ctx.fillStyle = '#a87d4b';
    diamondPath(ctx, lt(bd.top), lt(bd.right), lt(bd.bottom), lt(bd.left));
    ctx.fill();
    ctx.strokeStyle = 'rgba(84, 54, 28, 0.55)';
    ctx.lineWidth = Math.max(0.7, 1.05 * z);
    ctx.stroke();

    // Lattes transversales de la palette
    if (z >= 0.55) {
      ctx.strokeStyle = 'rgba(72, 46, 22, 0.45)';
      ctx.lineWidth = Math.max(0.55, 0.85 * z);
      for (const f of [0.28, 0.52, 0.76]) {
        ctx.beginPath();
        ctx.moveTo(bd.top.sx + (bd.right.sx - bd.top.sx) * f, bd.top.sy + (bd.right.sy - bd.top.sy) * f - lift);
        ctx.lineTo(bd.left.sx + (bd.bottom.sx - bd.left.sx) * f, bd.left.sy + (bd.bottom.sy - bd.left.sy) * f - lift);
        ctx.stroke();
      }
    }

    const c = localToScreen({ gx: bay.gx, gy: bay.gy }, 0.51, 0.34, cam);
    if (bay.kind === 'wool' && bay.count > 0) {
      // Ballots de laine crème liés d'une ficelle ocre
      for (let i = 0; i < bay.count; i++) {
        const bx = c.sx + (i - (bay.count - 1) * 0.5) * 4.4 * z;
        const by = c.sy - lift - 2.4 * z;
        ctx.fillStyle = PALETTE.shadowSoft;
        ctx.beginPath();
        ctx.ellipse(bx + 1 * z, by + 1.4 * z, 3.6 * z, 1.8 * z, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#e6dec9';
        ctx.beginPath();
        ctx.ellipse(bx, by, 3.5 * z, 2.5 * z, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#fcf8ec';
        ctx.beginPath();
        ctx.ellipse(bx - 0.5 * z, by - 0.6 * z, 2.8 * z, 1.9 * z, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#9c7240';
        ctx.lineWidth = Math.max(0.55, 0.8 * z);
        ctx.beginPath();
        ctx.moveTo(bx, by - 2.4 * z);
        ctx.lineTo(bx, by + 2.2 * z);
        ctx.stroke();
      }
    } else if (bay.kind === 'oil' && bay.count > 0) {
      // Grands racks d'amphores d'huile en terre cuite & vert olive (1.38× bien lisibles !)
      for (let i = 0; i < bay.count; i++) {
        const ax = c.sx + (i - (bay.count - 1) * 0.5) * 5.2 * z;
        const ay = c.sy - lift + (i % 2) * 1.4 * z;
        drawAmphora(ctx, ax, ay, z * 1.38, i % 2 === 0 ? '#68863c' : '#be6036');
      }
    } else if (bay.kind === 'marble' && bay.count > 0) {
      // Blocs de marbre veiné posés sur cales en bois de cèdre
      ctx.strokeStyle = PALETTE.woodDark;
      ctx.lineWidth = Math.max(1.0, 1.6 * z);
      ctx.beginPath();
      ctx.moveTo(c.sx - 10 * z, c.sy - lift + 1.5 * z);
      ctx.lineTo(c.sx + 9 * z, c.sy - lift + 4.0 * z);
      ctx.stroke();

      drawIsoBox(ctx, bay.gx + 0.14, bay.gy + 0.1, 0.72, 0.48, 3.2, 4.4 + bay.count * 1.8, cam, {
        topColor: '#f6f2e8',
        leftColor: '#e8e2d4',
        rightColor: '#8291a8',
        strokeColor: 'rgba(64, 78, 96, 0.48)',
      });
      if (z >= 0.52) {
        const vp = localToScreen({ gx: bay.gx, gy: bay.gy }, 0.5, 0.34, cam);
        const hLift = (7.6 + bay.count * 1.8) * z;
        ctx.strokeStyle = PALETTE.marbleVeinBlue;
        ctx.lineWidth = Math.max(0.65, 1.05 * z);
        ctx.beginPath();
        ctx.moveTo(vp.sx - 7 * z, vp.sy - hLift);
        ctx.quadraticCurveTo(vp.sx, vp.sy - hLift + 1.2 * z, vp.sx + 6.5 * z, vp.sy - hLift - 0.8 * z);
        ctx.stroke();
      }
    } else if (bay.kind === 'mixed') {
      drawIsoBox(ctx, bay.gx + 0.18, bay.gy + 0.16, 0.32, 0.28, 2.8, 3.6, cam, {
        topColor: '#caa064',
        leftColor: '#a67a44',
        rightColor: '#7c552a',
      });
    }
  }
}

function drawAgoraStall(ctx, b, cam, awningA, awningB, resource) {
  const z = cam.zoom;
  drawCastShadow(ctx, b.gx + 0.06, b.gy + 0.06, 1.88, 1.88, 14, cam, 0.26);
  drawPlinth(ctx, b.gx + 0.06, b.gy + 0.06, 1.88, 1.88, 2.2, cam, 'stone');
  drawCourtyard(ctx, b.gx + 0.1, b.gy + 0.1, 1.8, 1.8, 2.2, cam, 'marble');

  // Ombre projetée par l'auvent sur la cour dallée
  const shD = getFootprintDiamond(b.gx + 0.34, b.gy + 0.34, 1.46, 1.46, cam);
  const shLift = 2.2 * z;
  ctx.fillStyle = 'rgba(22, 36, 52, 0.18)';
  diamondPath(
    ctx,
    { sx: shD.top.sx, sy: shD.top.sy - shLift },
    { sx: shD.right.sx, sy: shD.right.sy - shLift },
    { sx: shD.bottom.sx, sy: shD.bottom.sy - shLift },
    { sx: shD.left.sx, sy: shD.left.sy - shLift }
  );
  ctx.fill();

  // Grand étal en bois avançant jusqu'aux poteaux avant pour exposer les marchandises au soleil
  drawIsoBox(ctx, b.gx + 0.34, b.gy + 0.44, 1.3, 1.18, 2.2, 6.2, cam, {
    topColor: '#d4a66a',
    leftColor: '#a87642',
    rightColor: '#7a5028',
  });

  // Marchandises colorées bien visibles sous & devant l'auvent (corbeilles, rouleaux d'étoffes, amphores)
  const gCenter = localToScreen(b, 1.02, 1.08, cam);
  const gFrontL = localToScreen(b, 0.56, 1.66, cam);
  const gFrontMid = localToScreen(b, 1.02, 1.72, cam);
  const gFrontR = localToScreen(b, 1.48, 1.64, cam);
  if (resource === RESOURCE.WHEAT) {
    for (const [dx, dy, rx, ry, col] of [
      [-6.5, -7.8, 4.8, 2.6, '#c78c36'],
      [0.2, -8.8, 5.4, 2.9, '#e8bc48'],
      [6.8, -7.6, 4.5, 2.5, '#f2d268'],
    ]) {
      ctx.fillStyle = col;
      ctx.beginPath();
      ctx.ellipse(gCenter.sx + dx * z, gCenter.sy + dy * z, rx * z, ry * z, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    for (const [pt, col] of [[gFrontL, '#d49e38'], [gFrontMid, '#f2d268'], [gFrontR, '#c88c30']]) {
      ctx.fillStyle = '#9c6e34';
      ctx.beginPath();
      ctx.ellipse(pt.sx, pt.sy - 3.2 * z, 4.6 * z, 2.6 * z, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = col;
      ctx.beginPath();
      ctx.ellipse(pt.sx, pt.sy - 4.4 * z, 3.8 * z, 2.1 * z, 0, 0, Math.PI * 2);
      ctx.fill();
    }
  } else if (resource === RESOURCE.WOOL) {
    const bolts = [
      [-6.4, -8.4, 3.4, '#faf5e6'],
      [-1.0, -9.4, 3.8, '#b63c4e'],
      [4.8, -8.4, 3.4, '#2d689c'],
      [1.8, -7.2, 3.0, '#e8be58'],
    ];
    for (const [dx, dy, r, col] of bolts) {
      ctx.fillStyle = col;
      ctx.beginPath();
      ctx.arc(gCenter.sx + dx * z, gCenter.sy + dy * z, r * z, 0, Math.PI * 2);
      ctx.fill();
    }
    for (const [pt, col] of [[gFrontL, '#faf5e6'], [gFrontMid, '#b83c4e'], [gFrontR, '#2d689c']]) {
      ctx.fillStyle = col;
      ctx.beginPath();
      ctx.ellipse(pt.sx, pt.sy - 4.0 * z, 4.6 * z, 2.8 * z, 0, 0, Math.PI * 2);
      ctx.fill();
    }
  } else {
    drawAmphora(ctx, gCenter.sx - 6.8 * z, gCenter.sy - 7.0 * z, z * 1.22, '#c26038');
    drawAmphora(ctx, gCenter.sx - 1.4 * z, gCenter.sy - 7.8 * z, z * 1.28, '#68863c');
    drawAmphora(ctx, gCenter.sx + 4.0 * z, gCenter.sy - 7.4 * z, z * 1.22, '#7e9e4a');
    drawAmphora(ctx, gFrontL.sx, gFrontL.sy - 2.2 * z, z * 1.32, '#68863c');
    drawAmphora(ctx, gFrontMid.sx, gFrontMid.sy - 2.2 * z, z * 1.35, '#c26038');
    drawAmphora(ctx, gFrontR.sx, gFrontR.sy - 2.2 * z, z * 1.32, '#7e9e4a');
  }

  // 4 poteaux en bois soutenant l'auvent rayé
  const poles = [
    localToScreen(b, 0.28, 0.28, cam),
    localToScreen(b, 1.72, 0.28, cam),
    localToScreen(b, 1.72, 1.72, cam),
    localToScreen(b, 0.28, 1.72, cam),
  ];
  ctx.strokeStyle = PALETTE.woodDark;
  ctx.lineWidth = Math.max(1.3, 2.1 * z);
  for (const p of poles) {
    ctx.beginPath();
    ctx.moveTo(p.sx, p.sy - 2.2 * z);
    ctx.lineTo(p.sx, p.sy - 14.8 * z);
    ctx.stroke();
  }

  // Auvent rayé méditerranéen (alternance de bandes + frange tombante)
  const lift = 14.8 * z;
  const topD = getFootprintDiamond(b.gx + 0.22, b.gy + 0.22, 1.56, 1.56, cam);
  const tTop = { sx: topD.top.sx, sy: topD.top.sy - lift - 3.6 * z };
  const tRight = { sx: topD.right.sx, sy: topD.right.sy - lift };
  const tBottom = { sx: topD.bottom.sx, sy: topD.bottom.sy - lift };
  const tLeft = { sx: topD.left.sx, sy: topD.left.sy - lift };

  ctx.fillStyle = awningA;
  diamondPath(ctx, tTop, tRight, tBottom, tLeft);
  ctx.fill();

  for (let i = 0; i < 4; i++) {
    if (i % 2 === 1) continue;
    const t0 = i / 4;
    const t1 = (i + 1) / 4;
    const p1 = { sx: tTop.sx + (tLeft.sx - tTop.sx) * t0, sy: tTop.sy + (tLeft.sy - tTop.sy) * t0 };
    const p2 = { sx: tTop.sx + (tLeft.sx - tTop.sx) * t1, sy: tTop.sy + (tLeft.sy - tTop.sy) * t1 };
    const p3 = { sx: tRight.sx + (tBottom.sx - tRight.sx) * t1, sy: tRight.sy + (tBottom.sy - tRight.sy) * t1 };
    const p4 = { sx: tRight.sx + (tBottom.sx - tRight.sx) * t0, sy: tRight.sy + (tBottom.sy - tRight.sy) * t0 };
    ctx.fillStyle = awningB;
    diamondPath(ctx, p1, p4, p3, p2);
    ctx.fill();
  }
  // Cantonnière / rebord tombant de l'auvent avant
  ctx.strokeStyle = awningA;
  ctx.lineWidth = Math.max(1.4, 2.4 * z);
  ctx.beginPath();
  ctx.moveTo(tLeft.sx, tLeft.sy + 1.0 * z);
  ctx.lineTo(tBottom.sx, tBottom.sy + 1.0 * z);
  ctx.lineTo(tRight.sx, tRight.sy + 1.0 * z);
  ctx.stroke();

  ctx.strokeStyle = 'rgba(54, 34, 20, 0.36)';
  ctx.lineWidth = Math.max(0.7, 1.0 * z);
  diamondPath(ctx, tTop, tRight, tBottom, tLeft);
  ctx.stroke();
}

function drawTradingPost(ctx, b, cam, animTime) {
  const z = cam.zoom;
  drawPlinth(ctx, b.gx + 0.06, b.gy + 0.06, 2.88, 2.88, 3.5, cam, 'stone');
  drawCourtyard(ctx, b.gx + 0.12, b.gy + 0.12, 2.76, 2.76, 3.5, cam, 'stone');
  drawCastShadow(ctx, b.gx + 0.16, b.gy + 0.16, 2.1, 1.45, 28, cam, 0.25);

  // Grand bâtiment à étage + portique dorique (mur en retrait ombré pour détacher les colonnes blanches)
  drawIsoBox(ctx, b.gx + 0.18, b.gy + 0.18, 2.15, 1.35, 3.5, 18.5, cam, {
    leftColor: '#d0d6df',
    rightColor: '#98a2b2',
    friezeColor: PALETTE.aegeanAccent,
    cornice: true,
    stoneCourses: true,
  });
  drawWindowDoor(ctx, { gx: b.gx + 0.18, gy: b.gy + 0.18, w: 2.15, h: 1.35 }, 'left', 0.45, 3.5, 0.24, 10, cam, 'arch');
  drawGabledRoof(ctx, b.gx + 0.18, b.gy + 0.18, 2.15, 1.35, 22, 10.5, cam, {
    goldTrim: true,
    tympanumColor: PALETTE.aegeanAccent,
  });

  // Portique dorique saillant
  for (const lx of [0.45, 1.05, 1.65, 2.25]) {
    const cp = localToScreen(b, lx, 1.88, cam);
    drawDoricColumn(ctx, cp.sx, cp.sy - 3.5 * z, 13, 1.65, z, { color: 'marble', shadow: true });
  }

  // Bannière bleu égéen & or flottant au vent
  const pole = localToScreen(b, 2.62, 0.45, cam);
  ctx.strokeStyle = PALETTE.woodDark;
  ctx.lineWidth = Math.max(1.2, 1.8 * z);
  ctx.beginPath();
  ctx.moveTo(pole.sx, pole.sy - 3.5 * z);
  ctx.lineTo(pole.sx, pole.sy - 31 * z);
  ctx.stroke();

  const wave = Math.sin(animTime * 4.5) * 2.0 * z;
  ctx.fillStyle = PALETTE.aegeanBright;
  ctx.beginPath();
  ctx.moveTo(pole.sx, pole.sy - 30.5 * z);
  ctx.quadraticCurveTo(pole.sx + 7 * z, pole.sy - 29.5 * z + wave, pole.sx + 13 * z, pole.sy - 28 * z);
  ctx.lineTo(pole.sx + 11 * z, pole.sy - 23 * z + wave * 0.6);
  ctx.lineTo(pole.sx, pole.sy - 24 * z);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = PALETTE.goldLight;
  ctx.beginPath();
  ctx.arc(pole.sx + 5.5 * z, pole.sy - 27 * z + wave * 0.4, 1.6 * z, 0, Math.PI * 2);
  ctx.fill();

  // Caisses & amphores d'export dans la cour
  drawIsoBox(ctx, b.gx + 1.8, b.gy + 2.1, 0.52, 0.48, 3.5, 5.5, cam, {
    topColor: '#c48f52',
    leftColor: '#a6743c',
    rightColor: '#7a5126',
  });
  const a1 = localToScreen(b, 1.25, 2.45, cam);
  drawAmphora(ctx, a1.sx, a1.sy - 3.5 * z, z);
  drawAmphora(ctx, a1.sx + 4.5 * z, a1.sy - 2.5 * z, z * 0.9, '#68863c');
}

// ============================================================================
// SERVICES, CULTURE & EMBELLISSEMENT
// ============================================================================
function drawFountain(ctx, b, cam, animTime) {
  const z = cam.zoom;
  drawPlinth(ctx, b.gx + 0.08, b.gy + 0.08, 1.84, 1.84, 3, cam, 'marble');
  drawCourtyard(ctx, b.gx + 0.14, b.gy + 0.14, 1.72, 1.72, 3, cam, 'marble');

  const c = localToScreen(b, 1.0, 1.0, cam);
  const cy = c.sy - 3 * z;

  // Bassin octogonal sculpté en marbre
  ctx.fillStyle = '#e5ded0';
  ctx.beginPath();
  ctx.ellipse(c.sx, cy + 1.2 * z, 19.5 * z, 10.2 * z, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#faf6ee';
  ctx.beginPath();
  ctx.ellipse(c.sx, cy - 1.5 * z, 19.5 * z, 10.0 * z, 0, 0, Math.PI * 2);
  ctx.fill();

  // Eau turquoise lumineuse
  ctx.fillStyle = '#3ab8d2';
  ctx.beginPath();
  ctx.ellipse(c.sx, cy - 1.8 * z, 15.8 * z, 7.8 * z, 0, 0, Math.PI * 2);
  ctx.fill();

  // Ondes concentriques animées
  const rip = (animTime * 0.9) % 1;
  ctx.strokeStyle = `rgba(230, 252, 255, ${(0.7 * (1 - rip)).toFixed(2)})`;
  ctx.lineWidth = Math.max(0.7, 1.1 * z);
  ctx.beginPath();
  ctx.ellipse(c.sx, cy - 1.8 * z, (4 + rip * 11) * z, (2 + rip * 5.2) * z, 0, 0, Math.PI * 2);
  ctx.stroke();

  // Piédestal & vasque centrale en marbre
  drawDoricColumn(ctx, c.sx, cy - 1.8 * z, 13, 2.2, z, { color: 'marble', shadow: false });
  ctx.fillStyle = '#faf6ee';
  ctx.beginPath();
  ctx.ellipse(c.sx, cy - 15.2 * z, 5.5 * z, 2.5 * z, 0, 0, Math.PI * 2);
  ctx.fill();

  // Jets d'eau paraboliques animés
  const pulse = Math.sin(animTime * 7) * 1.3 * z;
  ctx.strokeStyle = 'rgba(224, 248, 255, 0.9)';
  ctx.lineWidth = Math.max(0.9, 1.4 * z);
  for (const dir of [-1, 1]) {
    ctx.beginPath();
    ctx.moveTo(c.sx, cy - 16 * z);
    ctx.quadraticCurveTo(c.sx + dir * 6 * z, cy - 23 * z + pulse, c.sx + dir * 10 * z, cy - 2.5 * z);
    ctx.stroke();
  }
}

function drawMaintenanceOffice(ctx, b, cam) {
  const z = cam.zoom;
  drawCourtyard(ctx, b.gx + 0.08, b.gy + 0.08, 1.84, 1.84, 0, cam, 'stone');
  drawCastShadow(ctx, b.gx + 0.16, b.gy + 0.16, 1.35, 1.2, 18, cam, 0.24);

  drawIsoBox(ctx, b.gx + 0.16, b.gy + 0.16, 1.35, 1.2, 0, 14, cam, {
    leftColor: '#f3e9d4',
    rightColor: '#cfbfa4',
    friezeColor: '#a65c32',
    cornice: true,
  });
  drawWindowDoor(ctx, { gx: b.gx + 0.16, gy: b.gy + 0.16, w: 1.35, h: 1.2 }, 'left', 0.5, 0, 0.28, 8.5, cam, 'door');
  drawTerracottaRoof(ctx, b.gx + 0.16, b.gy + 0.16, 1.35, 1.2, 14, 8.5, cam);

  // Poutres empilées & échelle en bois contre le mur
  const p = localToScreen(b, 1.62, 1.32, cam);
  ctx.strokeStyle = PALETTE.woodDark;
  ctx.lineWidth = Math.max(1.0, 1.5 * z);
  ctx.beginPath();
  ctx.moveTo(p.sx - 2 * z, p.sy);
  ctx.lineTo(p.sx - 5 * z, p.sy - 14 * z);
  ctx.moveTo(p.sx + 2 * z, p.sy + 1 * z);
  ctx.lineTo(p.sx - 1 * z, p.sy - 13 * z);
  ctx.stroke();

  const lum = localToScreen(b, 0.65, 1.68, cam);
  ctx.fillStyle = PALETTE.woodBase;
  ctx.fillRect(lum.sx - 7 * z, lum.sy - 2.5 * z, 14 * z, 2.4 * z);
  ctx.fillStyle = PALETTE.woodLight;
  ctx.fillRect(lum.sx - 6 * z, lum.sy - 4.8 * z, 12 * z, 2.2 * z);
}

function drawInfirmary(ctx, b, cam) {
  const z = cam.zoom;
  drawPlinth(ctx, b.gx + 0.08, b.gy + 0.08, 1.84, 1.84, 3.2, cam, 'marble');
  drawCastShadow(ctx, b.gx + 0.16, b.gy + 0.16, 1.62, 1.52, 22, cam, 0.24);

  // Temple miniature d'Asclépios en marbre & toit bleu-vert apaisant
  drawIsoBox(ctx, b.gx + 0.22, b.gy + 0.2, 1.5, 1.35, 3.2, 14.5, cam, {
    leftColor: '#fbf8f0',
    rightColor: '#d8d4c8',
    friezeColor: '#2d8a61',
    cornice: true,
  });
  drawGabledRoof(ctx, b.gx + 0.22, b.gy + 0.2, 1.5, 1.35, 17.7, 9, cam, {
    colorLight: '#49a87c',
    colorBase: '#338d65',
    colorDark: '#21694a',
    lineColor: '#1b553c',
    tympanumColor: '#236e4d',
    acroteria: true,
  });

  // Colonnade dorique en façade
  for (const lx of [0.42, 0.98, 1.54]) {
    const cp = localToScreen(b, lx, 1.76, cam);
    drawDoricColumn(ctx, cp.sx, cp.sy - 3.2 * z, 13, 1.5, z, { color: 'marble', shadow: false });
  }
}

function drawTaxOffice(ctx, b, cam) {
  const z = cam.zoom;
  drawPlinth(ctx, b.gx + 0.08, b.gy + 0.08, 1.84, 1.84, 3.5, cam, 'marble');
  drawCastShadow(ctx, b.gx + 0.16, b.gy + 0.16, 1.62, 1.52, 24, cam, 0.24);

  drawIsoBox(ctx, b.gx + 0.2, b.gy + 0.18, 1.56, 1.38, 3.5, 15.5, cam, {
    leftColor: '#faf5e8',
    rightColor: '#d6ccb8',
    friezeColor: '#7b3554',
    cornice: true,
    stoneCourses: true,
  });
  drawGabledRoof(ctx, b.gx + 0.2, b.gy + 0.18, 1.56, 1.38, 19, 9.5, cam, {
    goldTrim: true,
    tympanumColor: '#7b3554',
  });

  for (const lx of [0.44, 1.0, 1.56]) {
    const cp = localToScreen(b, lx, 1.78, cam);
    drawDoricColumn(ctx, cp.sx, cp.sy - 3.5 * z, 14, 1.6, z, { color: 'marble', shadow: false });
  }
}

function drawCollege(ctx, b, cam) {
  const z = cam.zoom;
  drawPlinth(ctx, b.gx + 0.06, b.gy + 0.06, 2.88, 2.88, 3.5, cam, 'marble');
  drawCourtyard(ctx, b.gx + 0.12, b.gy + 0.12, 2.76, 2.76, 3.5, cam, 'marble');
  drawCastShadow(ctx, b.gx + 0.12, b.gy + 0.12, 2.72, 2.4, 24, cam, 0.24);

  // Stoa grecque en U (murs de fond ombrés derrière la colonnade pour un fort relief 3D)
  drawIsoBox(ctx, b.gx + 0.14, b.gy + 0.14, 2.7, 0.78, 3.5, 16.5, cam, {
    leftColor: '#c8d0dc',
    rightColor: '#8e98a8',
    friezeColor: '#364d84',
    cornice: true,
  });
  drawGabledRoof(ctx, b.gx + 0.14, b.gy + 0.14, 2.7, 0.78, 20, 9, cam, {
    tympanumColor: '#2d4172',
    goldTrim: true,
  });

  // Aile Ouest
  drawIsoBox(ctx, b.gx + 0.14, b.gy + 0.92, 0.72, 1.68, 3.5, 14, cam, {
    leftColor: '#e8e2d4',
    rightColor: '#b4bcc8',
    friezeColor: '#364d84',
  });
  drawTerracottaRoof(ctx, b.gx + 0.14, b.gy + 0.92, 0.72, 1.68, 17.5, 6.5, cam);

  // Colonnade intérieure blanche saillante de la stoa
  for (const lx of [1.05, 1.55, 2.05, 2.55]) {
    const cp = localToScreen(b, lx, 1.15, cam);
    drawDoricColumn(ctx, cp.sx, cp.sy - 3.5 * z, 14, 1.6, z, { color: 'marble', shadow: true });
  }

  // Bancs de marbre & olivier sacré dans la cour de lecture
  const ol = localToScreen(b, 1.95, 2.05, cam);
  drawMiniOlive(ctx, ol.sx, ol.sy - 3.5 * z, 1.12, z);
}

function drawGymnasium(ctx, b, cam, animTime) {
  const z = cam.zoom;
  const w = b.w || 2;
  const h = b.h || 2;

  // Emprise strictement bornée à 2×2 (zéro collision avec les bâtiments voisins !)
  drawCastShadow(ctx, b.gx + 0.06, b.gy + 0.06, w - 0.12, h - 0.12, 16, cam, 0.24);
  drawPlinth(ctx, b.gx + 0.06, b.gy + 0.06, w - 0.12, h - 0.12, 2.6, cam, 'stone');

  // Palestre de sable ocre chaud strictement inscrite dans la cour
  drawCourtyard(ctx, b.gx + 0.44, b.gy + 0.44, w - 0.56, h - 0.56, 2.6, cam, 'sand');

  // Ailes péristyles arrière (N et W) à l'échelle 2×2
  drawIsoBox(ctx, b.gx + 0.1, b.gy + 0.1, w - 0.2, 0.42, 2.6, 11.5, cam, {
    leftColor: '#f8f2e4',
    rightColor: '#d0c6b2',
    friezeColor: '#c25b38',
    cornice: true,
  });
  drawTerracottaRoof(ctx, b.gx + 0.1, b.gy + 0.1, w - 0.2, 0.42, 14.1, 5.2, cam);

  drawIsoBox(ctx, b.gx + 0.1, b.gy + 0.52, 0.42, h - 0.64, 2.6, 11.5, cam, {
    leftColor: '#f8f2e4',
    rightColor: '#d0c6b2',
    friezeColor: '#c25b38',
  });
  drawTerracottaRoof(ctx, b.gx + 0.1, b.gy + 0.52, 0.42, h - 0.64, 14.1, 5.2, cam);

  // Colonnette dorique bordant la palestre intérieure
  for (const [lx, ly] of [[0.72, 0.64], [1.22, 0.64], [1.72, 0.64], [0.64, 1.18], [0.64, 1.66]]) {
    const cp = localToScreen(b, lx, ly, cam);
    drawDoricColumn(ctx, cp.sx, cp.sy - 2.6 * z, 9.5, 1.2, z, { color: 'marble', shadow: false });
  }

  // Piste de course elliptique centrée dans la palestre & athlètes animés
  const c = localToScreen(b, 1.24, 1.24, cam);
  ctx.strokeStyle = 'rgba(255, 246, 224, 0.72)';
  ctx.lineWidth = Math.max(0.7, 1.1 * z);
  ctx.beginPath();
  ctx.ellipse(c.sx, c.sy - 2.6 * z, 15.5 * z, 7.8 * z, 0, 0, Math.PI * 2);
  ctx.stroke();

  for (let i = 0; i < 2; i++) {
    const ang = animTime * 2.1 + i * Math.PI;
    const ax = c.sx + Math.cos(ang) * 11.5 * z;
    const ay = c.sy - 2.6 * z + Math.sin(ang) * 5.4 * z;
    ctx.fillStyle = PALETTE.shadowSoft;
    ctx.beginPath();
    ctx.ellipse(ax + 1 * z, ay + 0.6 * z, 2.2 * z, 1.0 * z, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#c85e3a';
    ctx.beginPath();
    ctx.arc(ax, ay - 2.8 * z, 1.8 * z, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawTheater(ctx, b, cam) {
  const z = cam.zoom;
  drawCastShadow(ctx, b.gx + 0.05, b.gy + 0.05, 2.9, 2.9, 22, cam, 0.25);
  drawPlinth(ctx, b.gx + 0.05, b.gy + 0.05, 2.9, 2.9, 3.0, cam, 'marble');
  drawCourtyard(ctx, b.gx + 0.1, b.gy + 0.1, 2.8, 2.8, 3.0, cam, 'marble');

  const c = localToScreen(b, 1.48, 1.56, cam);
  const cy = c.sy - 3.0 * z;

  // Koilon 3D massif en gradins de marbre plein (remplissage solide + contremarches ombrées + allées radiales)
  const tiers = [
    { rx: 48, ry: 24, tread: '#eee8da', riser: '#b4bcc8', lift: 19, h: 4.5 },
    { rx: 40, ry: 20, tread: '#f2ede1', riser: '#bcc4cf', lift: 14.5, h: 4.3 },
    { rx: 32, ry: 16, tread: '#f6f1e6', riser: '#c5ccd6', lift: 10.2, h: 4.1 },
    { rx: 24, ry: 12, tread: '#faf6ec', riser: '#cfd5de', lift: 6.1, h: 3.9 },
  ];

  // Socle arrière solide du koilon pour éviter toute transparence creuse
  ctx.fillStyle = '#adb5c2';
  ctx.beginPath();
  ctx.ellipse(c.sx, cy, 48 * z, 24 * z, 0, Math.PI, Math.PI * 2);
  ctx.lineTo(c.sx + 48 * z, cy - 19 * z);
  ctx.ellipse(c.sx, cy - 19 * z, 48 * z, 24 * z, 0, Math.PI * 2, Math.PI, true);
  ctx.closePath();
  ctx.fill();

  for (let i = 0; i < tiers.length; i++) {
    const t = tiers[i];
    const next = tiers[i + 1];
    const innerRx = next ? next.rx : 16;
    const innerRy = next ? next.ry : 8;

    // Assise supérieure (gradin ensoleillé crème)
    ctx.fillStyle = t.tread;
    ctx.beginPath();
    ctx.ellipse(c.sx, cy - t.lift * z, t.rx * z, t.ry * z, 0, Math.PI * 0.98, Math.PI * 2.02);
    ctx.ellipse(c.sx, cy - t.lift * z, innerRx * z, innerRy * z, 0, Math.PI * 2.02, Math.PI * 0.98, true);
    ctx.closePath();
    ctx.fill();

    // Contremarche verticale ombrée (donne le vrai volume 3D aux gradins)
    ctx.fillStyle = t.riser;
    ctx.beginPath();
    ctx.ellipse(c.sx, cy - t.lift * z, innerRx * z, innerRy * z, 0, Math.PI * 0.98, Math.PI * 2.02);
    ctx.lineTo(c.sx + innerRx * z, cy - (t.lift - t.h) * z);
    ctx.ellipse(c.sx, cy - (t.lift - t.h) * z, innerRx * z, innerRy * z, 0, Math.PI * 2.02, Math.PI * 0.98, true);
    ctx.closePath();
    ctx.fill();

    ctx.strokeStyle = 'rgba(104, 114, 128, 0.45)';
    ctx.lineWidth = Math.max(0.55, 0.85 * z);
    ctx.beginPath();
    ctx.ellipse(c.sx, cy - t.lift * z, t.rx * z, t.ry * z, 0, Math.PI * 0.98, Math.PI * 2.02);
    ctx.stroke();
  }

  // Allées radiales (klimakes) divisant les gradins en secteurs grecs authentiques
  if (z >= 0.5) {
    ctx.strokeStyle = 'rgba(116, 124, 138, 0.55)';
    ctx.lineWidth = Math.max(0.9, 1.6 * z);
    for (const ang of [Math.PI * 1.18, Math.PI * 1.38, Math.PI * 1.62, Math.PI * 1.82]) {
      ctx.beginPath();
      ctx.moveTo(c.sx + Math.cos(ang) * 16.5 * z, cy - 2.5 * z + Math.sin(ang) * 8.2 * z);
      ctx.lineTo(c.sx + Math.cos(ang) * 47.5 * z, cy - 19 * z + Math.sin(ang) * 23.8 * z);
      ctx.stroke();
    }
  }

  // Orchestra circulaire pavée à mosaïque centrale dorée
  ctx.fillStyle = '#efe6d2';
  ctx.beginPath();
  ctx.ellipse(c.sx, cy, 15.8 * z, 8.2 * z, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = PALETTE.goldBase;
  ctx.lineWidth = Math.max(0.85, 1.3 * z);
  ctx.stroke();

  ctx.fillStyle = '#256c9c';
  ctx.beginPath();
  ctx.ellipse(c.sx, cy, 6.2 * z, 3.2 * z, 0, 0, Math.PI * 2);
  ctx.fill();

  // Skènè monumentale à colonnade en bordure avant
  drawCastShadow(ctx, b.gx + 0.85, b.gy + 2.32, 1.35, 0.46, 15, cam, 0.22);
  drawIsoBox(ctx, b.gx + 0.85, b.gy + 2.32, 1.35, 0.46, 3.0, 12, cam, {
    leftColor: '#faf6ee',
    rightColor: '#cbd0d8',
    friezeColor: '#7d2f5e',
    cornice: true,
  });
  for (const lx of [0.98, 1.34, 1.7, 2.06]) {
    const cp = localToScreen(b, lx, 2.74, cam);
    drawDoricColumn(ctx, cp.sx, cp.sy - 3.0 * z, 11.5, 1.35, z, { color: 'marble', shadow: false });
  }
  drawTerracottaRoof(ctx, b.gx + 0.85, b.gy + 2.32, 1.35, 0.46, 15, 5, cam);
}

function drawGarden(ctx, b, cam) {
  const z = cam.zoom;
  // Bordure chaude en pierre calcaire taillée (fini le cadre blanc aveuglant !)
  drawPlinth(ctx, b.gx + 0.06, b.gy + 0.06, 0.88, 0.88, 1.4, cam, 'stone');
  const d = getFootprintDiamond(b.gx + 0.13, b.gy + 0.13, 0.74, 0.74, cam);
  const lift = 1.4 * z;
  const lt = (p) => ({ sx: p.sx, sy: p.sy - lift });
  ctx.fillStyle = '#6e9c42';
  diamondPath(ctx, lt(d.top), lt(d.right), lt(d.bottom), lt(d.left));
  ctx.fill();

  // Haies taillées de myrte en bordure intérieure
  ctx.strokeStyle = '#3f6a32';
  ctx.lineWidth = Math.max(1.2, 2.1 * z);
  diamondPath(ctx, lt(d.top), lt(d.right), lt(d.bottom), lt(d.left));
  ctx.stroke();

  const c = localToScreen(b, 0.5, 0.5, cam);
  const cy = c.sy - lift;

  // Petit bassin/cadran solaire en pierre chaude sur le côté
  ctx.fillStyle = '#dfd6c2';
  ctx.beginPath();
  ctx.ellipse(c.sx + 7.2 * z, cy + 1.4 * z, 3.0 * z, 1.5 * z, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#48b6ce';
  ctx.beginPath();
  ctx.ellipse(c.sx + 7.2 * z, cy + 1.1 * z, 1.9 * z, 0.9 * z, 0, 0, Math.PI * 2);
  ctx.fill();

  // Massifs fleuris de laurier-rose & coquelicots (chemins indépendants)
  const flowers = [
    [-7.5, -0.5, '#e87898'],
    [-5.0, 2.6, '#dc5a44'],
    [5.8, -2.6, '#f4d458'],
    [1.8, 4.4, '#e87898'],
    [-2.5, -3.4, '#faf4e2'],
  ];
  for (const [dx, dy, col] of flowers) {
    ctx.fillStyle = col;
    ctx.beginPath();
    ctx.arc(c.sx + dx * z, cy + dy * z, 1.45 * z, 0, Math.PI * 2);
    ctx.fill();
  }
  drawMiniOlive(ctx, c.sx - 1.2 * z, cy, 0.86, z);
}

function drawStatue(ctx, b, cam) {
  const z = cam.zoom;
  const w = b.w || 2;
  const h = b.h || 2;

  // Parvis monumental 2×2 en marbre à degrés + mosaïque centrale
  drawCastShadow(ctx, b.gx + 0.08, b.gy + 0.08, w - 0.16, h - 0.16, 12, cam, 0.24);
  drawPlinth(ctx, b.gx + 0.08, b.gy + 0.08, w - 0.16, h - 0.16, 2.8, cam, 'marble');
  drawCourtyard(ctx, b.gx + 0.16, b.gy + 0.16, w - 0.32, h - 0.32, 2.8, cam, 'mosaic');

  // 4 cyprès ornementaux aux angles de la place
  const corners = [
    [0.34, 0.34],
    [w - 0.34, 0.34],
    [0.34, h - 0.34],
    [w - 0.34, h - 0.34],
  ];
  for (let i = 0; i < 2; i++) {
    const p = localToScreen(b, corners[i][0], corners[i][1], cam);
    drawMiniCypress(ctx, p.sx, p.sy - 2.8 * z, 0.72, z);
  }

  // Piédestal à 2 degrés en marbre sculpté + ombre portée de la statue
  const cx = b.gx + w * 0.5;
  const cy = b.gy + h * 0.5;
  drawCastShadow(ctx, cx - 0.36, cy - 0.36, 0.72, 0.72, 34, cam, 0.26);
  drawIsoBox(ctx, cx - 0.42, cy - 0.42, 0.84, 0.84, 2.8, 3.6, cam, {
    topColor: '#f6f2e8',
    leftColor: '#e8e2d4',
    rightColor: '#b4bcc8',
  });
  drawIsoBox(ctx, cx - 0.3, cy - 0.3, 0.6, 0.6, 6.4, 9.5, cam, {
    topColor: '#faf7ef',
    leftColor: '#f0eae0',
    rightColor: '#aeb6c4',
    friezeColor: PALETTE.goldBase,
    cornice: true,
  });

  const c = localToScreen(b, w * 0.5, h * 0.5, cam);
  const baseY = c.sy - 15.9 * z;

  // Sculpture héroïque grecque en bronze doré (drapé, torse, bouclier hoplite, casque à cimier & lance)
  // Jambes & socle bronze
  ctx.fillStyle = PALETTE.goldDark;
  ctx.beginPath();
  ctx.ellipse(c.sx, baseY, 5.2 * z, 2.4 * z, 0, 0, Math.PI * 2);
  ctx.fill();

  // Torse & manteau drapé doré
  ctx.fillStyle = PALETTE.goldBase;
  ctx.beginPath();
  ctx.moveTo(c.sx - 4.4 * z, baseY);
  ctx.lineTo(c.sx + 4.4 * z, baseY);
  ctx.lineTo(c.sx + 3.6 * z, baseY - 14.5 * z);
  ctx.lineTo(c.sx - 3.6 * z, baseY - 14.5 * z);
  ctx.closePath();
  ctx.fill();

  // Reflet lumineux sur le flanc gauche du bronze
  ctx.fillStyle = PALETTE.goldLight;
  ctx.beginPath();
  ctx.moveTo(c.sx - 3.8 * z, baseY - 1.0 * z);
  ctx.lineTo(c.sx - 0.6 * z, baseY - 1.0 * z);
  ctx.lineTo(c.sx - 0.4 * z, baseY - 14.0 * z);
  ctx.lineTo(c.sx - 3.2 * z, baseY - 14.0 * z);
  ctx.closePath();
  ctx.fill();

  // Bouclier rond d'hoplite tenu au bras gauche
  ctx.fillStyle = PALETTE.goldDark;
  ctx.beginPath();
  ctx.ellipse(c.sx - 4.2 * z, baseY - 9.2 * z, 3.6 * z, 4.6 * z, -0.15, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = PALETTE.goldLight;
  ctx.beginPath();
  ctx.ellipse(c.sx - 4.6 * z, baseY - 9.4 * z, 2.4 * z, 3.2 * z, -0.15, 0, Math.PI * 2);
  ctx.fill();

  // Tête & casque corinthien à cimier
  ctx.fillStyle = PALETTE.goldLight;
  ctx.beginPath();
  ctx.arc(c.sx, baseY - 17.8 * z, 2.8 * z, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#b6442c';
  ctx.beginPath();
  ctx.ellipse(c.sx + 0.6 * z, baseY - 21.0 * z, 3.4 * z, 1.5 * z, -0.2, 0, Math.PI * 2);
  ctx.fill();

  // Lance levée en bronze doré
  ctx.strokeStyle = PALETTE.goldLight;
  ctx.lineWidth = Math.max(1.0, 1.6 * z);
  ctx.beginPath();
  ctx.moveTo(c.sx + 4.8 * z, baseY - 1.5 * z);
  ctx.lineTo(c.sx + 5.2 * z, baseY - 27.5 * z);
  ctx.stroke();

  // Cyprès avant aux coins SW/SE (dessinés après pour respecter l'ordre peintre)
  for (let i = 2; i < 4; i++) {
    const p = localToScreen(b, corners[i][0], corners[i][1], cam);
    drawMiniCypress(ctx, p.sx, p.sy - 2.8 * z, 0.72, z);
  }
}

// ============================================================================
// SANCTUAIRES MONUMENTAUX : ZEUS (4×4) & ATHÉNA (3×3) — 4 ÉTAPES & E5 CORRIGÉ
// ============================================================================
function drawPeripteralColumns(ctx, b, baseZ, colH, colR, cam) {
  const z = cam.zoom;
  const countX = b.w >= 4 ? 5 : 4;
  const countY = b.h >= 4 ? 5 : 4;
  const minX = 0.42;
  const maxX = b.w - 0.42;
  const minY = 0.42;
  const maxY = b.h - 0.42;

  // E5 : Déduplication stricte des 4 colonnes d'angle + ordre peintre (arrière -> avant)
  const cols = [];
  const seen = new Set();
  const addCol = (lx, ly) => {
    const key = `${lx.toFixed(2)},${ly.toFixed(2)}`;
    if (seen.has(key)) return;
    seen.add(key);
    cols.push({ lx, ly, depth: lx + ly });
  };

  for (let i = 0; i < countX; i++) {
    const lx = minX + ((maxX - minX) * i) / (countX - 1);
    addCol(lx, minY);
    addCol(lx, maxY);
  }
  for (let j = 1; j < countY - 1; j++) {
    const ly = minY + ((maxY - minY) * j) / (countY - 1);
    addCol(minX, ly);
    addCol(maxX, ly);
  }

  cols.sort((a, bCol) => a.depth - bCol.depth);
  return {
    back: cols.filter((c) => c.lx <= minX + 0.05 || c.ly <= minY + 0.05),
    front: cols.filter((c) => !(c.lx <= minX + 0.05 || c.ly <= minY + 0.05)),
    drawList(list) {
      for (const col of list) {
        const p = localToScreen(b, col.lx, col.ly, cam);
        drawDoricColumn(ctx, p.sx, p.sy - baseZ * z, colH, colR, z, { color: 'marble', shadow: false });
      }
    },
  };
}

function drawSanctuary(ctx, b, cam, animTime) {
  const z = cam.zoom;
  const isZeus = b.type === 'sanctuary_zeus';
  const ratio = b.completed ? 1 : (b.marbleDelivered || 0) / Math.max(1, b.marbleNeeded || 6);
  const accent = isZeus ? PALETTE.aegeanAccent : '#216e8a';

  // Parvis sacré en marbre
  drawPlinth(ctx, b.gx + 0.04, b.gy + 0.04, b.w - 0.08, b.h - 0.08, 3, cam, 'marble');

  // --- ÉTAPE 0 (< 25 %) : Fondations, blocs bruts & échafaudages ---
  if (ratio < 0.25) {
    drawCourtyard(ctx, b.gx + 0.16, b.gy + 0.16, b.w - 0.32, b.h - 0.32, 3, cam, 'stone');
    drawIsoBox(ctx, b.gx + 0.35, b.gy + 0.35, b.w - 0.7, b.h - 0.7, 3, 2.5, cam, {
      topColor: '#f4efe4',
      leftColor: '#dfd7c6',
      rightColor: '#beb5a4',
    });
    // Tas de blocs & échafaudage bois
    drawIsoBox(ctx, b.gx + 0.55, b.gy + b.h - 1.1, 0.55, 0.45, 5.5, 5, cam, {
      topColor: '#ffffff',
      leftColor: '#f2ece0',
      rightColor: '#ccc4b6',
    });
    const p1 = localToScreen(b, 0.9, 0.9, cam);
    const p2 = localToScreen(b, b.w - 0.9, 0.9, cam);
    ctx.strokeStyle = PALETTE.woodDark;
    ctx.lineWidth = Math.max(1.2, 1.8 * z);
    ctx.beginPath();
    ctx.moveTo(p1.sx, p1.sy - 5 * z);
    ctx.lineTo(p1.sx, p1.sy - 22 * z);
    ctx.lineTo(p2.sx, p2.sy - 22 * z);
    ctx.lineTo(p2.sx, p2.sy - 5 * z);
    ctx.stroke();
    return;
  }

  // Stylobate monumental à 3 degrés
  drawPlinth(ctx, b.gx + 0.18, b.gy + 0.18, b.w - 0.36, b.h - 0.36, 5.5, cam, 'marble');
  drawIsoBox(ctx, b.gx + 0.28, b.gy + 0.28, b.w - 0.56, b.h - 0.56, 5.5, 3, cam, {
    topColor: '#ffffff',
    leftColor: '#f0e9dc',
    rightColor: '#cdc5b6',
  });
  const baseZ = 8.5;

  // --- ÉTAPE 1 (25–59 %) : Tambours de colonnes en montage & grue antique ---
  if (ratio < 0.6) {
    const perip = drawPeripteralColumns(ctx, b, baseZ, 12, 2.0, cam);
    perip.drawList(perip.back);
    perip.drawList(perip.front.slice(0, Math.ceil(perip.front.length * 0.6)));

    // Grue en bois au centre du chantier
    const c = localToScreen(b, b.w * 0.5, b.h * 0.5, cam);
    ctx.strokeStyle = PALETTE.woodDark;
    ctx.lineWidth = Math.max(1.5, 2.3 * z);
    ctx.beginPath();
    ctx.moveTo(c.sx - 8 * z, c.sy - baseZ * z);
    ctx.lineTo(c.sx + 2 * z, c.sy - (baseZ + 32) * z);
    ctx.lineTo(c.sx + 10 * z, c.sy - baseZ * z);
    ctx.stroke();
    return;
  }

  const colH = isZeus ? 25 : 21;
  const colR = isZeus ? 2.2 : 1.9;
  drawCastShadow(ctx, b.gx + 0.2, b.gy + 0.2, b.w - 0.4, b.h - 0.4, baseZ + colH + 14, cam, 0.27);

  const perip = drawPeripteralColumns(ctx, b, baseZ, colH, colR, cam);
  perip.drawList(perip.back);

  // Cella centrale en retrait ombré sous le péristyle (fait jaillir la colonnade blanche en relief 3D !)
  drawIsoBox(ctx, b.gx + 0.78, b.gy + 0.78, b.w - 1.56, b.h - 1.56, baseZ, colH - 1, cam, {
    topColor: '#c4ccd6',
    leftColor: '#98a3b2',
    rightColor: '#6f7c8e',
    friezeColor: accent,
    stoneCourses: true,
  });

  // Colonnes avant du périptère (marbre éclatant devant la cella ombrée !)
  perip.drawList(perip.front);

  // Entablement à triglyphes avec ombre sous l'architrave
  drawIsoBox(ctx, b.gx + 0.34, b.gy + 0.34, b.w - 0.68, b.h - 0.68, baseZ + colH, 4.5, cam, {
    topColor: '#ffffff',
    leftColor: '#f7f2e6',
    rightColor: '#c4ccd6',
    friezeColor: accent,
    cornice: true,
  });

  // --- ÉTAPE 2 (60–99 %) : Charpente en bois du toit visible ---
  if (!b.completed) {
    const rBase = baseZ + colH + 4.5;
    const d = getFootprintDiamond(b.gx + 0.36, b.gy + 0.36, b.w - 0.72, b.h - 0.72, cam);
    const lift = rBase * z;
    const peakL = { sx: (d.top.sx + d.left.sx) * 0.5, sy: (d.top.sy + d.left.sy) * 0.5 - lift - 14 * z };
    const peakR = { sx: (d.bottom.sx + d.right.sx) * 0.5, sy: (d.bottom.sy + d.right.sy) * 0.5 - lift - 14 * z };
    ctx.strokeStyle = PALETTE.woodBase;
    ctx.lineWidth = Math.max(1.5, 2.4 * z);
    ctx.beginPath();
    ctx.moveTo(peakL.sx, peakL.sy);
    ctx.lineTo(peakR.sx, peakR.sy);
    ctx.moveTo(d.left.sx, d.left.sy - lift);
    ctx.lineTo(peakL.sx, peakL.sy);
    ctx.lineTo(d.top.sx, d.top.sy - lift);
    ctx.moveTo(d.bottom.sx, d.bottom.sy - lift);
    ctx.lineTo(peakR.sx, peakR.sy);
    ctx.lineTo(d.right.sx, d.right.sy - lift);
    ctx.stroke();
    return;
  }

  // --- ÉTAPE 3 (100 %, ACHEVÉ) : Fronton sculpté, toit terre cuite & or, statue dorée & braseros ---
  const roofBase = baseZ + colH + 4.5;
  drawGabledRoof(ctx, b.gx + 0.32, b.gy + 0.32, b.w - 0.64, b.h - 0.64, roofBase, isZeus ? 16 : 13, cam, {
    goldTrim: true,
    acroteria: true,
    tympanumColor: accent,
    colorLight: isZeus ? '#e27d52' : '#4a88b5',
    colorBase: isZeus ? '#c8603c' : '#2e6f9e',
    colorDark: isZeus ? '#9a4124' : '#1e5078',
    lineColor: isZeus ? '#82321a' : '#163d5c',
  });

  // Statue chryséléphantine dorée sur le parvis avant + 2 braseros sacrés animés
  const stP = localToScreen(b, b.w * 0.5, b.h - 0.2, cam);
  ctx.fillStyle = PALETTE.goldBase;
  ctx.beginPath();
  ctx.moveTo(stP.sx - 3.2 * z, stP.sy - 3 * z);
  ctx.lineTo(stP.sx + 3.2 * z, stP.sy - 3 * z);
  ctx.lineTo(stP.sx + 2.2 * z, stP.sy - 15 * z);
  ctx.lineTo(stP.sx - 2.2 * z, stP.sy - 15 * z);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = PALETTE.goldLight;
  ctx.beginPath();
  ctx.arc(stP.sx, stP.sy - 17.5 * z, 2.5 * z, 0, Math.PI * 2);
  ctx.fill();

  const brL = localToScreen(b, 0.25, b.h - 0.22, cam);
  const brR = localToScreen(b, b.w - 0.25, b.h - 0.22, cam);
  drawBrazier(ctx, brL.sx, brL.sy - 3 * z, z * 0.95, animTime, (b.id || 1) + 1);
  drawBrazier(ctx, brR.sx, brR.sy - 3 * z, z * 0.95, animTime, (b.id || 1) + 5);
}

/**
 * Pêcherie grecque (2×2) : ponton en bois & calcaire, cabane de pêcheur en terre cuite,
 * filets séchant sur tréteaux, paniers de poissons argentés, cordages & barque égéenne amarrée.
 */
function drawFishery(ctx, b, cam, animTime = 0) {
  const z = cam.zoom;
  const w = b.w || 2;
  const h = b.h || 2;

  ctx.save();
  drawCastShadow(ctx, b.gx, b.gy, w, h, 15, cam);

  // Quai en calcaire clair & platelage bois
  drawPlinth(ctx, b.gx, b.gy, w, h, 3.0, cam, {
    topColor: '#d9ccb0',
    leftColor: '#b9aa8e',
    rightColor: '#8d7f66',
  });

  // Ponton en planches de cèdre sur la moitié SE
  drawIsoBox(ctx, b.gx + 0.14, b.gy + 0.96, 1.72, 0.92, 3.0, 2.2, cam, {
    topColor: '#b88e5a',
    leftColor: '#8f693e',
    rightColor: '#6d4e2c',
  });

  // Pilotis en bois au bord du ponton
  const pilings = [
    [0.24, 1.84],
    [0.82, 1.84],
    [1.40, 1.84],
    [1.82, 1.48],
  ];
  for (const [px, py] of pilings) {
    const p = localToScreen(b, px, py, cam);
    ctx.fillStyle = '#5a3d22';
    ctx.fillRect(p.sx - 1.4 * z, p.sy - 6.8 * z, 2.8 * z, 7.2 * z);
    ctx.fillStyle = '#9a7548';
    ctx.fillRect(p.sx - 1.4 * z, p.sy - 7.4 * z, 2.8 * z, 1.2 * z);
  }

  // Cabane de pêcheur blanchie à la chaux (coin NO) + toit en tuiles terre cuite
  drawIsoBox(ctx, b.gx + 0.16, b.gy + 0.14, 1.02, 0.84, 3.0, 14.5, cam, {
    topColor: '#efe7d6',
    leftColor: '#f5efe2',
    rightColor: '#cfc4ae',
  });
  drawTerracottaRoof(ctx, b.gx + 0.12, b.gy + 0.10, 1.10, 0.92, 17.5, 9.5, cam, {
    colorLight: '#d8724a',
    colorBase: '#be5834',
    colorDark: '#8e3d22',
    lineColor: '#76311a',
  });

  // Porte cintrée & volet bleu égéen sur la cabane
  const doorP = localToScreen(b, 0.72, 0.98, cam);
  ctx.fillStyle = '#52341e';
  ctx.fillRect(doorP.sx - 2.6 * z, doorP.sy - 11.2 * z, 5.2 * z, 8.2 * z);
  const winP = localToScreen(b, 1.18, 0.56, cam);
  ctx.fillStyle = '#2c7aa8';
  ctx.fillRect(winP.sx - 1.8 * z, winP.sy - 12.2 * z, 3.6 * z, 4.2 * z);

  // Tréteau de séchage de filets de pêche (coin NE)
  const netA = localToScreen(b, 1.32, 0.28, cam);
  const netB = localToScreen(b, 1.78, 0.72, cam);
  const deckLift = 3.2 * z;
  ctx.strokeStyle = PALETTE.woodDark;
  ctx.lineWidth = Math.max(1.1, 1.7 * z);
  ctx.beginPath();
  ctx.moveTo(netA.sx, netA.sy - deckLift);
  ctx.lineTo(netA.sx, netA.sy - deckLift - 11.5 * z);
  ctx.moveTo(netB.sx, netB.sy - deckLift);
  ctx.lineTo(netB.sx, netB.sy - deckLift - 11.5 * z);
  ctx.moveTo(netA.sx, netA.sy - deckLift - 11.0 * z);
  ctx.lineTo(netB.sx, netB.sy - deckLift - 11.0 * z);
  ctx.stroke();

  // Filet drapé (voile beige-olive + maillage)
  ctx.fillStyle = 'rgba(182, 172, 138, 0.76)';
  ctx.beginPath();
  ctx.moveTo(netA.sx, netA.sy - deckLift - 10.6 * z);
  ctx.lineTo(netB.sx, netB.sy - deckLift - 10.6 * z);
  ctx.lineTo(netB.sx - 1.5 * z, netB.sy - deckLift - 2.2 * z);
  ctx.quadraticCurveTo(
    (netA.sx + netB.sx) * 0.5,
    (netA.sy + netB.sy) * 0.5 - deckLift - 4.4 * z,
    netA.sx + 1.5 * z,
    netA.sy - deckLift - 2.2 * z
  );
  ctx.closePath();
  ctx.fill();

  // Paniers en osier débordant de poissons argentés + cordage enroulé
  const baskets = [
    [0.44, 1.32],
    [0.72, 1.44],
    [1.04, 1.36],
  ];
  for (const [bx, by] of baskets) {
    const bp = localToScreen(b, bx, by, cam);
    const byL = bp.sy - 5.2 * z;
    ctx.fillStyle = '#b48446';
    ctx.beginPath();
    ctx.ellipse(bp.sx, byL, 3.4 * z, 2.1 * z, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#c9e0ea';
    ctx.beginPath();
    ctx.ellipse(bp.sx - 0.5 * z, byL - 0.9 * z, 2.3 * z, 1.0 * z, -0.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#5c8a9e';
    ctx.beginPath();
    ctx.ellipse(bp.sx + 0.9 * z, byL - 0.6 * z, 1.6 * z, 0.75 * z, 0.25, 0, Math.PI * 2);
    ctx.fill();
  }

  // Cordage d'amarrage enroulé sur le ponton
  const ropeP = localToScreen(b, 1.48, 1.24, cam);
  ctx.strokeStyle = '#c4a46c';
  ctx.lineWidth = Math.max(0.9, 1.3 * z);
  ctx.beginPath();
  ctx.ellipse(ropeP.sx, ropeP.sy - 5.2 * z, 3.0 * z, 1.5 * z, 0, 0, Math.PI * 2);
  ctx.stroke();

  // Barque de pêche grecque peinte (blanc & bleu égéen) amarrée le long du quai SE
  const bob = Math.sin(animTime * 2.2 + (b.id || 0)) * 1.1 * z;
  const boatP = localToScreen(b, 1.16, 1.98, cam);
  const bx = boatP.sx;
  const by = boatP.sy + 1.8 * z + bob;
  ctx.fillStyle = 'rgba(14, 48, 72, 0.32)';
  ctx.beginPath();
  ctx.ellipse(bx, by + 1.8 * z, 11.5 * z, 4.2 * z, -0.18, 0, Math.PI * 2);
  ctx.fill();

  // Coque blanche + bande bleu égéen
  ctx.fillStyle = '#f2ede0';
  ctx.beginPath();
  ctx.moveTo(bx - 11.0 * z, by - 1.2 * z);
  ctx.quadraticCurveTo(bx, by + 5.8 * z, bx + 11.5 * z, by - 3.6 * z);
  ctx.quadraticCurveTo(bx + 1.0 * z, by - 5.6 * z, bx - 11.0 * z, by - 1.2 * z);
  ctx.closePath();
  ctx.fill();

  ctx.strokeStyle = '#1f6ea4';
  ctx.lineWidth = Math.max(1.2, 2.0 * z);
  ctx.beginPath();
  ctx.moveTo(bx - 9.8 * z, by - 0.8 * z);
  ctx.quadraticCurveTo(bx, by + 4.4 * z, bx + 10.2 * z, by - 3.0 * z);
  ctx.stroke();

  // Bancs de rame & rames en bois
  ctx.strokeStyle = '#7e552c';
  ctx.lineWidth = Math.max(0.8, 1.25 * z);
  ctx.beginPath();
  ctx.moveTo(bx - 4.0 * z, by - 2.6 * z);
  ctx.lineTo(bx + 5.2 * z, by - 0.2 * z);
  ctx.stroke();

  ctx.restore();
}

/**
 * Pavillon de chasse (2×2) : chalet rustique en pierre & cèdre, toit terre cuite/chaume,
 * séchoir à gibier, bois de cerf & lances à l'entrée, bûches empilées, foyer crépitant & pins/oliviers.
 */
function drawHuntingLodge(ctx, b, cam, animTime = 0) {
  const z = cam.zoom;
  const w = b.w || 2;
  const h = b.h || 2;

  ctx.save();
  drawCastShadow(ctx, b.gx, b.gy, w, h, 15, cam);

  // Sol de clairière en terre battue & pierres plates
  drawPlinth(ctx, b.gx, b.gy, w, h, 2.4, cam, {
    topColor: '#b8a87e',
    leftColor: '#968762',
    rightColor: '#726649',
  });

  // Pavillon principal pierre & bois (quartier NO)
  drawIsoBox(ctx, b.gx + 0.16, b.gy + 0.16, 1.06, 0.92, 2.4, 7.0, cam, {
    topColor: '#c9be9f',
    leftColor: '#c4b898',
    rightColor: '#9a8f74',
  });
  drawIsoBox(ctx, b.gx + 0.18, b.gy + 0.18, 1.02, 0.88, 9.4, 7.8, cam, {
    topColor: '#a67a4c',
    leftColor: '#9a6e42',
    rightColor: '#74502e',
  });
  drawTerracottaRoof(ctx, b.gx + 0.10, b.gy + 0.10, 1.18, 1.04, 17.2, 9.8, cam, {
    colorLight: '#c47b42',
    colorBase: '#a45f30',
    colorDark: '#7a431f',
    lineColor: '#5e3316',
  });

  // Porte en bois + trophée de bois de cerf au-dessus & lances de chasse appuyées
  const doorP = localToScreen(b, 0.72, 1.06, cam);
  ctx.fillStyle = '#4a2e19';
  ctx.fillRect(doorP.sx - 2.6 * z, doorP.sy - 10.6 * z, 5.2 * z, 8.2 * z);
  // Trophée de bois de cerf
  ctx.strokeStyle = '#e8dcc0';
  ctx.lineWidth = Math.max(0.7, 1.05 * z);
  ctx.beginPath();
  ctx.moveTo(doorP.sx, doorP.sy - 11.4 * z);
  ctx.lineTo(doorP.sx - 2.6 * z, doorP.sy - 13.8 * z);
  ctx.moveTo(doorP.sx, doorP.sy - 11.4 * z);
  ctx.lineTo(doorP.sx + 2.6 * z, doorP.sy - 13.8 * z);
  ctx.stroke();
  // Lances de chasse appuyées contre la façade
  ctx.strokeStyle = '#6c4928';
  ctx.lineWidth = Math.max(0.75, 1.1 * z);
  ctx.beginPath();
  ctx.moveTo(doorP.sx + 4.4 * z, doorP.sy - 2.4 * z);
  ctx.lineTo(doorP.sx + 5.8 * z, doorP.sy - 13.6 * z);
  ctx.moveTo(doorP.sx + 5.6 * z, doorP.sy - 2.4 * z);
  ctx.lineTo(doorP.sx + 7.0 * z, doorP.sy - 13.2 * z);
  ctx.stroke();

  // Séchoir / fumoir à gibier en bois (côté NE)
  const rackA = localToScreen(b, 1.34, 0.34, cam);
  const rackB = localToScreen(b, 1.76, 0.76, cam);
  const lift = 2.6 * z;
  ctx.strokeStyle = PALETTE.woodDark;
  ctx.lineWidth = Math.max(1.1, 1.65 * z);
  ctx.beginPath();
  ctx.moveTo(rackA.sx, rackA.sy - lift);
  ctx.lineTo(rackA.sx, rackA.sy - lift - 10.5 * z);
  ctx.moveTo(rackB.sx, rackB.sy - lift);
  ctx.lineTo(rackB.sx, rackB.sy - lift - 10.5 * z);
  ctx.moveTo(rackA.sx - 1 * z, rackA.sy - lift - 10.0 * z);
  ctx.lineTo(rackB.sx + 1 * z, rackB.sy - lift - 10.0 * z);
  ctx.stroke();
  // Cuissots fumés suspendus
  for (let k = 0; k < 2; k++) {
    const t = k === 0 ? 0.34 : 0.68;
    const mx = rackA.sx + (rackB.sx - rackA.sx) * t;
    const my = rackA.sy + (rackB.sy - rackA.sy) * t - lift - 9.6 * z;
    ctx.fillStyle = '#8b3e28';
    ctx.beginPath();
    ctx.ellipse(mx, my + 3.4 * z, 1.8 * z, 2.8 * z, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  // Pile de bois de chauffage (côté SO)
  drawIsoBox(ctx, b.gx + 0.24, b.gy + 1.38, 0.56, 0.36, 2.4, 3.8, cam, {
    topColor: '#8d6238',
    leftColor: '#764e2a',
    rightColor: '#58381d',
  });

  // Petit feu de camp cerclé de pierres (cour SE) avec braises animées
  const fireP = localToScreen(b, 1.24, 1.42, cam);
  const fy = fireP.sy - lift;
  ctx.fillStyle = '#7e7668';
  ctx.beginPath();
  ctx.ellipse(fireP.sx, fy, 4.6 * z, 2.4 * z, 0, 0, Math.PI * 2);
  ctx.fill();
  const flicker = 0.8 + 0.2 * Math.sin(animTime * 9.5 + (b.id || 0));
  ctx.fillStyle = '#e86820';
  ctx.beginPath();
  ctx.ellipse(fireP.sx, fy - 1.2 * z, 2.8 * z * flicker, 2.4 * z * flicker, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#ffd24c';
  ctx.beginPath();
  ctx.ellipse(fireP.sx, fy - 1.8 * z, 1.4 * z * flicker, 1.6 * z * flicker, 0, 0, Math.PI * 2);
  ctx.fill();

  // Touffes d'olivier & cyprès méditerranéens encadrant le pavillon
  const tr1 = localToScreen(b, 1.72, 1.56, cam);
  drawMiniOlive(ctx, tr1.sx, tr1.sy - lift, 0.92, z);
  const tr2 = localToScreen(b, 1.72, 0.28, cam);
  drawMiniCypress(ctx, tr2.sx, tr2.sy - lift, 0.85, z);

  ctx.restore();
}

