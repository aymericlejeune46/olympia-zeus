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

export function drawBuilding(ctx, b, cam, animTime, sim) {
  const z = cam.zoom;
  const center = localToScreen(b, b.w * 0.5, b.h * 0.5, cam);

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
    case 'olive_press':
      drawOlivePress(ctx, b, cam);
      break;
    case 'marble_quarry':
      drawMarbleQuarry(ctx, b, cam);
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

  // Étincelles animées sur les bâtiments bénis par Zeus ou Athéna
  if (b.blessedTimer > 0) {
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

  if (b.damage > 60) {
    ctx.strokeStyle = 'rgba(72, 46, 30, 0.72)';
    ctx.lineWidth = Math.max(1, 1.5 * z);
    ctx.beginPath();
    ctx.moveTo(center.sx - 6 * z, center.sy - 14 * z);
    ctx.lineTo(center.sx - 2 * z, center.sy - 9 * z);
    ctx.lineTo(center.sx - 5 * z, center.sy - 4 * z);
    ctx.stroke();
  }

  // E4 & F2 : Hauteur dynamique du badge selon la taille/hauteur réelle du bâtiment
  if (sim && b.workersNeeded > 0) {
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
    ctx.beginPath();
    ctx.arc(st.sx - 2 * z, st.sy, 2.8 * z, 0, Math.PI * 2);
    ctx.arc(st.sx + 2.5 * z, st.sy + 0.8 * z, 2.4 * z, 0, Math.PI * 2);
    ctx.arc(st.sx + 0.3 * z, st.sy - 1.8 * z, 2.2 * z, 0, Math.PI * 2);
    ctx.fill();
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

    // Aile Est / portique dorique d'entrée
    drawIsoBox(ctx, b.gx + 1.38, b.gy + 0.7, 0.48, 0.85, 3, 13.5, cam, {
      leftColor: '#fbf7ee',
      rightColor: '#dad3c4',
      friezeColor: PALETTE.aegeanAccent,
    });
    drawTerracottaRoof(ctx, b.gx + 1.38, b.gy + 0.7, 0.48, 0.85, 16.5, 6, cam);

    for (const lx of [0.85, 1.22, 1.6]) {
      const cp = localToScreen(b, lx, 1.82, cam);
      drawDoricColumn(ctx, cp.sx, cp.sy - 3 * z, 11.5, 1.5, z, { color: 'marble', shadow: false });
    }
    return;
  }

  // --- Niv. 6 : Villa de l'Olympe (palais marbre blanc, double péristyle, acrotères dorés, mosaïque & fontaine) ---
  drawPlinth(ctx, b.gx + 0.03, b.gy + 0.03, 1.94, 1.94, 4.2, cam, 'marble');
  drawCourtyard(ctx, b.gx + 0.08, b.gy + 0.08, 1.84, 1.84, 4.2, cam, 'mosaic');
  drawCastShadow(ctx, b.gx + 0.06, b.gy + 0.06, 1.88, 1.88, 32, cam, 0.26);

  // Corps noble arrière à deux niveaux + fronton doré
  drawIsoBox(ctx, b.gx + 0.1, b.gy + 0.1, 1.78, 0.68, 4.2, 19.5, cam, {
    topColor: '#ffffff',
    leftColor: '#fdfaf3',
    rightColor: '#ded7c9',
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
    leftColor: '#fdfaf3',
    rightColor: '#ded7c9',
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
    drawDoricColumn(ctx, cp.sx, cp.sy - 4.2 * z, 13, 1.65, z, { color: 'marble', shadow: false });
  }
  const cR = localToScreen(b, 1.82, 1.1, cam);
  drawMiniCypress(ctx, cR.sx, cR.sy - 4.2 * z, 0.82, z);
}

// ============================================================================
// PRODUCTION & AGRICULTURE
// ============================================================================
function drawWheatFarm(ctx, b, cam, animTime) {
  const z = cam.zoom;
  const sway = Math.sin(animTime * 2.6 + (b.id || 0)) * 2.2 * z;

  // Vastes parcelles de blé doré ondulant au vent
  for (let gy = 0; gy < 3; gy++) {
    for (let gx = 0; gx < 3; gx++) {
      if (gx === 0 && gy === 0) continue; // Emplacement de la grange
      const d = getFootprintDiamond(b.gx + gx + 0.04, b.gy + gy + 0.04, 0.92, 0.92, cam);
      ctx.fillStyle = (gx + gy) % 2 === 0 ? '#d8ac3c' : '#e4bc4e';
      diamondPath(ctx, d.top, d.right, d.bottom, d.left);
      ctx.fill();

      if (z >= 0.48) {
        const c = localToScreen(b, gx + 0.5, gy + 0.5, cam);
        ctx.strokeStyle = '#f5da78';
        ctx.lineWidth = Math.max(0.7, 1.15 * z);
        for (let s = -2; s <= 2; s++) {
          const sx = c.sx + s * 4.2 * z;
          const sy = c.sy + (s % 2) * 1.8 * z;
          ctx.beginPath();
          ctx.moveTo(sx, sy + 2 * z);
          ctx.quadraticCurveTo(sx + sway * 0.5, sy - 3 * z, sx + sway, sy - 6.8 * z);
          ctx.stroke();
        }
      }
    }
  }

  // Grange grecque en pierre & chaux avec toit terre cuite strié
  drawCastShadow(ctx, b.gx + 0.1, b.gy + 0.1, 1.1, 1.05, 16, cam, 0.24);
  drawIsoBox(ctx, b.gx + 0.1, b.gy + 0.1, 1.1, 1.05, 0, 12.5, cam, {
    leftColor: '#f4ecd8',
    rightColor: '#d0c4ab',
    baseBand: true,
  });
  drawWindowDoor(ctx, { gx: b.gx + 0.1, gy: b.gy + 0.1, w: 1.1, h: 1.05 }, 'left', 0.5, 0, 0.34, 8, cam, 'door');
  drawTerracottaRoof(ctx, b.gx + 0.1, b.gy + 0.1, 1.1, 1.05, 12.5, 8.5, cam);

  // Meule de foin doré
  const hay = localToScreen(b, 1.65, 0.65, cam);
  ctx.fillStyle = '#d4a234';
  ctx.beginPath();
  ctx.ellipse(hay.sx, hay.sy - 2.5 * z, 6.2 * z, 4.6 * z, 0, Math.PI, Math.PI * 2);
  ctx.ellipse(hay.sx, hay.sy - 2.5 * z, 6.2 * z, 2.2 * z, 0, 0, Math.PI);
  ctx.fill();
}

function drawSheepFarm(ctx, b, cam, animTime) {
  const z = cam.zoom;
  const d = getFootprintDiamond(b.gx + 0.08, b.gy + 0.08, 2.84, 2.84, cam);

  // Pâturage clôturé en muret de pierre sèche
  ctx.fillStyle = '#92b44e';
  diamondPath(ctx, d.top, d.right, d.bottom, d.left);
  ctx.fill();
  ctx.strokeStyle = '#b4a892';
  ctx.lineWidth = Math.max(1.8, 3.0 * z);
  ctx.stroke();

  // Abri de berger à toit terre cuite
  drawCastShadow(ctx, b.gx + 0.16, b.gy + 0.16, 1.15, 1.05, 15, cam, 0.24);
  drawIsoBox(ctx, b.gx + 0.16, b.gy + 0.16, 1.15, 1.05, 0, 11.5, cam, {
    leftColor: '#f3ebda',
    rightColor: '#cec3aa',
    baseBand: true,
  });
  drawWindowDoor(ctx, { gx: b.gx + 0.16, gy: b.gy + 0.16, w: 1.15, h: 1.05 }, 'left', 0.5, 0, 0.32, 7.5, cam, 'door');
  drawTerracottaRoof(ctx, b.gx + 0.16, b.gy + 0.16, 1.15, 1.05, 11.5, 7.5, cam);

  // Abreuvoir en pierre
  const tr = localToScreen(b, 2.25, 0.8, cam);
  ctx.fillStyle = '#c4b9a3';
  ctx.fillRect(tr.sx - 5.5 * z, tr.sy - 2.2 * z, 11 * z, 3.8 * z);
  ctx.fillStyle = '#48b2d2';
  ctx.fillRect(tr.sx - 4.4 * z, tr.sy - 1.5 * z, 8.8 * z, 2.0 * z);

  // Moutons laineux détaillés avec douce animation
  const sheepCoords = [
    [1.65, 1.55, 0],
    [2.25, 1.85, 1.8],
    [1.25, 2.25, 3.4],
    [2.05, 2.45, 5.1],
  ];
  for (const [lx, ly, ph] of sheepCoords) {
    const hop = Math.abs(Math.sin(animTime * 1.9 + ph)) * 1.2 * z;
    const p = localToScreen(b, lx, ly, cam);
    ctx.fillStyle = 'rgba(30, 38, 24, 0.22)';
    ctx.beginPath();
    ctx.ellipse(p.sx + 1 * z, p.sy + 0.8 * z, 3.8 * z, 1.7 * z, 0, 0, Math.PI * 2);
    ctx.fill();
    // Toison crème
    ctx.fillStyle = '#faf5e6';
    ctx.beginPath();
    ctx.ellipse(p.sx, p.sy - 2.6 * z - hop, 3.8 * z, 2.6 * z, 0, 0, Math.PI * 2);
    ctx.fill();
    // Tête sombre
    ctx.fillStyle = '#4a3d33';
    ctx.beginPath();
    ctx.arc(p.sx + 3.2 * z, p.sy - 3.0 * z - hop, 1.45 * z, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawOlivePress(ctx, b, cam) {
  const z = cam.zoom;
  drawCourtyard(ctx, b.gx + 0.06, b.gy + 0.06, 1.88, 1.88, 0, cam, 'stone');
  drawCastShadow(ctx, b.gx + 0.14, b.gy + 0.14, 1.05, 1.05, 17, cam, 0.24);

  // Atelier en pierre
  drawIsoBox(ctx, b.gx + 0.14, b.gy + 0.14, 1.05, 1.05, 0, 13.5, cam, {
    leftColor: '#f3ebd8',
    rightColor: '#d0c4aa',
    baseBand: true,
    stoneCourses: true,
  });
  drawTerracottaRoof(ctx, b.gx + 0.14, b.gy + 0.14, 1.05, 1.05, 13.5, 7.5, cam);

  // Meule de pierre circulaire visible dans la cour
  const mill = localToScreen(b, 1.45, 1.38, cam);
  ctx.fillStyle = '#b9b09c';
  ctx.beginPath();
  ctx.ellipse(mill.sx, mill.sy - 1.5 * z, 7.5 * z, 4.0 * z, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#7e8c42';
  ctx.beginPath();
  ctx.ellipse(mill.sx, mill.sy - 2.4 * z, 4.8 * z, 2.4 * z, 0, 0, Math.PI * 2);
  ctx.fill();
  // Bras de presse en bois
  ctx.strokeStyle = PALETTE.woodDark;
  ctx.lineWidth = Math.max(1.2, 2.0 * z);
  ctx.beginPath();
  ctx.moveTo(mill.sx, mill.sy - 2.4 * z);
  ctx.lineTo(mill.sx, mill.sy - 10 * z);
  ctx.lineTo(mill.sx + 7 * z, mill.sy - 7 * z);
  ctx.stroke();

  // Rangée de grandes amphores d'huile + petit olivier
  for (let i = 0; i < 3; i++) {
    const ap = localToScreen(b, 0.45 + i * 0.28, 1.68, cam);
    drawAmphora(ctx, ap.sx, ap.sy, z * 1.05, '#68863c');
  }
  const ol = localToScreen(b, 1.65, 0.55, cam);
  drawMiniOlive(ctx, ol.sx, ol.sy, 0.72, z);
}

function drawMarbleQuarry(ctx, b, cam) {
  const z = cam.zoom;
  // Fosse d'extraction en gradins de marbre blanc
  drawPlinth(ctx, b.gx + 0.08, b.gy + 0.08, 2.84, 2.84, 2.5, cam, 'marble');

  // Gradins taillés en creux
  const step1 = getFootprintDiamond(b.gx + 0.4, b.gy + 0.4, 2.2, 2.0, cam);
  ctx.fillStyle = '#dfd8ca';
  diamondPath(ctx, step1.top, step1.right, step1.bottom, step1.left);
  ctx.fill();
  const step2 = getFootprintDiamond(b.gx + 0.85, b.gy + 0.85, 1.3, 1.15, cam);
  ctx.fillStyle = '#c5bdb0';
  diamondPath(ctx, step2.top, step2.right, step2.bottom, step2.left);
  ctx.fill();

  // Blocs de marbre taillés empilés
  drawIsoBox(ctx, b.gx + 0.28, b.gy + 2.05, 0.62, 0.52, 2.5, 6.5, cam, {
    topColor: '#ffffff',
    leftColor: '#f4efe6',
    rightColor: '#d0c9bc',
  });
  drawIsoBox(ctx, b.gx + 0.96, b.gy + 2.15, 0.54, 0.48, 2.5, 5.5, cam, {
    topColor: '#ffffff',
    leftColor: '#f4efe6',
    rightColor: '#d0c9bc',
  });

  // Grue antique en bois (chèvre/palan) + câble & bloc suspendu
  const baseL = localToScreen(b, 1.2, 1.2, cam);
  const baseR = localToScreen(b, 1.8, 1.0, cam);
  const apex = { sx: (baseL.sx + baseR.sx) * 0.5 + 4 * z, sy: baseL.sy - 30 * z };
  ctx.strokeStyle = PALETTE.woodDark;
  ctx.lineWidth = Math.max(1.5, 2.5 * z);
  ctx.beginPath();
  ctx.moveTo(baseL.sx, baseL.sy - 2.5 * z);
  ctx.lineTo(apex.sx, apex.sy);
  ctx.lineTo(baseR.sx, baseR.sy - 2.5 * z);
  ctx.stroke();

  // Câble & bloc de marbre suspendu
  ctx.strokeStyle = '#5a4a36';
  ctx.lineWidth = Math.max(0.8, 1.1 * z);
  ctx.beginPath();
  ctx.moveTo(apex.sx, apex.sy);
  ctx.lineTo(apex.sx, apex.sy + 14 * z);
  ctx.stroke();

  ctx.fillStyle = '#faf6ee';
  ctx.fillRect(apex.sx - 4 * z, apex.sy + 14 * z, 8 * z, 5 * z);
  ctx.strokeStyle = '#b6aea0';
  ctx.strokeRect(apex.sx - 4 * z, apex.sy + 14 * z, 8 * z, 5 * z);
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
  drawPlinth(ctx, b.gx + 0.06, b.gy + 0.06, 2.88, 2.88, 2.5, cam, 'stone');
  drawCourtyard(ctx, b.gx + 0.12, b.gy + 0.12, 2.76, 2.76, 2.5, cam, 'stone');

  // Bureau d'intendance à l'arrière
  drawCastShadow(ctx, b.gx + 0.18, b.gy + 0.18, 1.25, 0.95, 17, cam, 0.23);
  drawIsoBox(ctx, b.gx + 0.18, b.gy + 0.18, 1.25, 0.95, 2.5, 13, cam, {
    leftColor: '#f5ede0',
    rightColor: '#d0c4ae',
    cornice: true,
  });
  drawTerracottaRoof(ctx, b.gx + 0.18, b.gy + 0.18, 1.25, 0.95, 15.5, 7.5, cam);

  // 4 quais de stockage réalistes (Laine, Huile, Marbre)
  const stocks = b.stocks || {};
  const bays = [
    { gx: b.gx + 1.65, gy: b.gy + 0.35, kind: 'wool', count: Math.min(4, Math.ceil((stocks.wool || 0) / 3)) },
    { gx: b.gx + 0.35, gy: b.gy + 1.55, kind: 'oil', count: Math.min(4, Math.ceil((stocks.olive_oil || 0) / 3)) },
    { gx: b.gx + 1.55, gy: b.gy + 1.55, kind: 'marble', count: Math.min(4, Math.ceil((stocks.marble || 0) / 3)) },
    { gx: b.gx + 1.65, gy: b.gy + 2.25, kind: 'mixed', count: 0 },
  ];

  for (const bay of bays) {
    const bd = getFootprintDiamond(bay.gx, bay.gy, 0.92, 0.65, cam);
    ctx.strokeStyle = 'rgba(130, 114, 86, 0.45)';
    ctx.lineWidth = Math.max(0.7, 1.0 * z);
    diamondPath(ctx, bd.top, bd.right, bd.bottom, bd.left);
    ctx.stroke();

    if (bay.count <= 0) continue;
    const c = localToScreen({ gx: bay.gx, gy: bay.gy }, 0.46, 0.32, cam);
    if (bay.kind === 'wool') {
      for (let i = 0; i < bay.count; i++) {
        ctx.fillStyle = '#faf5e6';
        ctx.beginPath();
        ctx.ellipse(c.sx + (i - 1.2) * 3.8 * z, c.sy - 4.5 * z, 3.2 * z, 2.3 * z, 0, 0, Math.PI * 2);
        ctx.fill();
      }
    } else if (bay.kind === 'oil') {
      for (let i = 0; i < bay.count; i++) {
        drawAmphora(ctx, c.sx + (i - 1.2) * 3.8 * z, c.sy - 2.5 * z, z * 1.05, '#68863c');
      }
    } else if (bay.kind === 'marble') {
      drawIsoBox(ctx, bay.gx + 0.12, bay.gy + 0.1, 0.66, 0.45, 2.5, 4 + bay.count * 2, cam, {
        topColor: '#ffffff',
        leftColor: '#f4efe6',
        rightColor: '#d0c8ba',
      });
    }
  }
}

function drawAgoraStall(ctx, b, cam, awningA, awningB, resource) {
  const z = cam.zoom;
  drawPlinth(ctx, b.gx + 0.06, b.gy + 0.06, 1.88, 1.88, 2, cam, 'stone');
  drawCourtyard(ctx, b.gx + 0.1, b.gy + 0.1, 1.8, 1.8, 2, cam, 'marble');
  drawCastShadow(ctx, b.gx + 0.28, b.gy + 0.25, 1.44, 1.35, 15, cam, 0.22);

  // 4 poteaux en bois soutenant l'auvent rayé méditerranéen
  const poles = [
    localToScreen(b, 0.32, 0.32, cam),
    localToScreen(b, 1.68, 0.32, cam),
    localToScreen(b, 1.68, 1.68, cam),
    localToScreen(b, 0.32, 1.68, cam),
  ];
  ctx.strokeStyle = PALETTE.woodDark;
  ctx.lineWidth = Math.max(1.2, 2.0 * z);
  for (const p of poles) {
    ctx.beginPath();
    ctx.moveTo(p.sx, p.sy - 2 * z);
    ctx.lineTo(p.sx, p.sy - 14.5 * z);
    ctx.stroke();
  }

  // Comptoir garni de marchandises
  drawIsoBox(ctx, b.gx + 0.45, b.gy + 0.48, 1.1, 0.95, 2, 5.5, cam, {
    topColor: '#d2a266',
    leftColor: '#a67442',
    rightColor: '#7d522a',
  });
  const goodsP = localToScreen(b, 1.0, 1.0, cam);
  if (resource === RESOURCE.WHEAT) {
    ctx.fillStyle = PALETTE.wheatGold;
    ctx.beginPath();
    ctx.ellipse(goodsP.sx, goodsP.sy - 8.5 * z, 6.5 * z, 3.0 * z, 0, 0, Math.PI * 2);
    ctx.fill();
  } else if (resource === RESOURCE.WOOL) {
    ctx.fillStyle = '#faf5e6';
    ctx.beginPath();
    ctx.arc(goodsP.sx - 3 * z, goodsP.sy - 9 * z, 3.2 * z, 0, Math.PI * 2);
    ctx.arc(goodsP.sx + 3 * z, goodsP.sy - 8.5 * z, 3.0 * z, 0, Math.PI * 2);
    ctx.fill();
  } else {
    drawAmphora(ctx, goodsP.sx - 3 * z, goodsP.sy - 7.5 * z, z, '#68863c');
    drawAmphora(ctx, goodsP.sx + 3 * z, goodsP.sy - 7.5 * z, z, '#7d9e48');
  }

  // Auvent rayé méditerranéen (alternance de bandes)
  const lift = 14.5 * z;
  const topD = getFootprintDiamond(b.gx + 0.24, b.gy + 0.24, 1.52, 1.52, cam);
  const tTop = { sx: topD.top.sx, sy: topD.top.sy - lift - 3.5 * z };
  const tRight = { sx: topD.right.sx, sy: topD.right.sy - lift };
  const tBottom = { sx: topD.bottom.sx, sy: topD.bottom.sy - lift };
  const tLeft = { sx: topD.left.sx, sy: topD.left.sy - lift };

  ctx.fillStyle = awningA;
  diamondPath(ctx, tTop, tRight, tBottom, tLeft);
  ctx.fill();

  // Rayures lumineuses sur l'auvent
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
  ctx.strokeStyle = 'rgba(68, 42, 24, 0.35)';
  ctx.lineWidth = Math.max(0.7, 1.0 * z);
  diamondPath(ctx, tTop, tRight, tBottom, tLeft);
  ctx.stroke();
}

function drawTradingPost(ctx, b, cam, animTime) {
  const z = cam.zoom;
  drawPlinth(ctx, b.gx + 0.06, b.gy + 0.06, 2.88, 2.88, 3.5, cam, 'stone');
  drawCourtyard(ctx, b.gx + 0.12, b.gy + 0.12, 2.76, 2.76, 3.5, cam, 'stone');
  drawCastShadow(ctx, b.gx + 0.16, b.gy + 0.16, 2.1, 1.45, 28, cam, 0.25);

  // Grand bâtiment à étage + portique dorique
  drawIsoBox(ctx, b.gx + 0.18, b.gy + 0.18, 2.15, 1.35, 3.5, 18.5, cam, {
    leftColor: '#faf3e4',
    rightColor: '#d4c7b0',
    friezeColor: PALETTE.aegeanAccent,
    cornice: true,
    stoneCourses: true,
  });
  drawWindowDoor(ctx, { gx: b.gx + 0.18, gy: b.gy + 0.18, w: 2.15, h: 1.35 }, 'left', 0.45, 3.5, 0.24, 10, cam, 'arch');
  drawGabledRoof(ctx, b.gx + 0.18, b.gy + 0.18, 2.15, 1.35, 22, 10.5, cam, {
    goldTrim: true,
    tympanumColor: PALETTE.aegeanAccent,
  });

  // Portique dorique
  for (const lx of [0.45, 1.05, 1.65, 2.25]) {
    const cp = localToScreen(b, lx, 1.88, cam);
    drawDoricColumn(ctx, cp.sx, cp.sy - 3.5 * z, 13, 1.6, z, { color: 'marble', shadow: false });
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

  // Stoa grecque en U (aile arrière principale + 2 ailes latérales)
  drawIsoBox(ctx, b.gx + 0.14, b.gy + 0.14, 2.7, 0.78, 3.5, 16.5, cam, {
    leftColor: '#faf6ee',
    rightColor: '#d6cfc2',
    friezeColor: '#364d84',
    cornice: true,
  });
  drawGabledRoof(ctx, b.gx + 0.14, b.gy + 0.14, 2.7, 0.78, 20, 9, cam, {
    tympanumColor: '#2d4172',
    goldTrim: true,
  });

  // Aile Ouest
  drawIsoBox(ctx, b.gx + 0.14, b.gy + 0.92, 0.72, 1.68, 3.5, 14, cam, {
    leftColor: '#faf6ee',
    rightColor: '#d6cfc2',
    friezeColor: '#364d84',
  });
  drawTerracottaRoof(ctx, b.gx + 0.14, b.gy + 0.92, 0.72, 1.68, 17.5, 6.5, cam);

  // Colonnade intérieure de la stoa
  for (const lx of [1.05, 1.55, 2.05, 2.55]) {
    const cp = localToScreen(b, lx, 1.15, cam);
    drawDoricColumn(ctx, cp.sx, cp.sy - 3.5 * z, 14, 1.55, z, { color: 'marble', shadow: false });
  }

  // Bancs de marbre & olivier sacré dans la cour de lecture
  const ol = localToScreen(b, 1.95, 2.05, cam);
  drawMiniOlive(ctx, ol.sx, ol.sy - 3.5 * z, 0.95, z);
}

function drawGymnasium(ctx, b, cam, animTime) {
  const z = cam.zoom;
  drawPlinth(ctx, b.gx + 0.06, b.gy + 0.06, 2.88, 2.88, 3, cam, 'stone');
  drawCastShadow(ctx, b.gx + 0.1, b.gy + 0.1, 2.8, 2.8, 20, cam, 0.24);

  // Palestre carrée : piste de sable ocre au centre
  drawCourtyard(ctx, b.gx + 0.45, b.gy + 0.45, 2.1, 2.1, 3, cam, 'sand');

  // Ailes péristyles arrière (N et W)
  drawIsoBox(ctx, b.gx + 0.1, b.gy + 0.1, 2.78, 0.52, 3, 13.5, cam, {
    leftColor: '#f8f2e4',
    rightColor: '#d4cab6',
    friezeColor: '#c25b38',
  });
  drawTerracottaRoof(ctx, b.gx + 0.1, b.gy + 0.1, 2.78, 0.52, 16.5, 6.5, cam);

  drawIsoBox(ctx, b.gx + 0.1, b.gy + 0.62, 0.52, 2.2, 3, 13.5, cam, {
    leftColor: '#f8f2e4',
    rightColor: '#d4cab6',
    friezeColor: '#c25b38',
  });
  drawTerracottaRoof(ctx, b.gx + 0.1, b.gy + 0.62, 0.52, 2.2, 16.5, 6.5, cam);

  // Lignes de piste & petits athlètes s'entraînant
  const c = localToScreen(b, 1.65, 1.65, cam);
  ctx.strokeStyle = 'rgba(255, 246, 224, 0.65)';
  ctx.lineWidth = Math.max(0.7, 1.1 * z);
  ctx.beginPath();
  ctx.ellipse(c.sx, c.sy - 3 * z, 22 * z, 11 * z, 0, 0, Math.PI * 2);
  ctx.stroke();

  for (let i = 0; i < 2; i++) {
    const ang = animTime * 1.9 + i * Math.PI;
    const ax = c.sx + Math.cos(ang) * 16 * z;
    const ay = c.sy - 3 * z + Math.sin(ang) * 7.5 * z;
    ctx.fillStyle = '#c85e3a';
    ctx.beginPath();
    ctx.arc(ax, ay - 3 * z, 2.0 * z, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawTheater(ctx, b, cam) {
  const z = cam.zoom;
  drawPlinth(ctx, b.gx + 0.05, b.gy + 0.05, 2.9, 2.9, 3, cam, 'marble');
  drawCastShadow(ctx, b.gx + 0.1, b.gy + 0.1, 2.8, 2.8, 22, cam, 0.24);

  const c = localToScreen(b, 1.48, 1.56, cam);
  const cy = c.sy - 3 * z;

  // Grand hémicycle grec en 5 gradins concentriques de marbre ombrés
  const tiers = [
    { rx: 46, ry: 23, col: '#dcd4c4', lift: 18 },
    { rx: 38, ry: 19, col: '#e6dfd0', lift: 14 },
    { rx: 30, ry: 15, col: '#eee8da', lift: 10 },
    { rx: 22, ry: 11, col: '#f5f0e5', lift: 6 },
  ];
  for (const t of tiers) {
    ctx.fillStyle = t.col;
    ctx.beginPath();
    ctx.ellipse(c.sx, cy - t.lift * z, t.rx * z, t.ry * z, 0, Math.PI * 0.98, Math.PI * 2.02);
    ctx.lineTo(c.sx + t.rx * z, cy - (t.lift - 4) * z);
    ctx.ellipse(c.sx, cy - (t.lift - 4) * z, t.rx * z, t.ry * z, 0, Math.PI * 2.02, Math.PI * 0.98, true);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = 'rgba(130, 120, 102, 0.42)';
    ctx.lineWidth = Math.max(0.6, 0.9 * z);
    ctx.stroke();
  }

  // Orchestra circulaire pavée au centre
  ctx.fillStyle = '#f2ead8';
  ctx.beginPath();
  ctx.ellipse(c.sx, cy, 15.5 * z, 8.0 * z, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = PALETTE.goldBase;
  ctx.lineWidth = Math.max(0.8, 1.2 * z);
  ctx.stroke();

  // Skènè monumentale à colonnade en bordure avant
  drawIsoBox(ctx, b.gx + 0.85, b.gy + 2.35, 1.35, 0.45, 3, 12, cam, {
    leftColor: '#faf6ee',
    rightColor: '#d4ccbc',
    friezeColor: '#7d2f5e',
    cornice: true,
  });
  for (const lx of [0.98, 1.34, 1.7, 2.06]) {
    const cp = localToScreen(b, lx, 2.75, cam);
    drawDoricColumn(ctx, cp.sx, cp.sy - 3 * z, 11.5, 1.35, z, { color: 'marble', shadow: false });
  }
  drawTerracottaRoof(ctx, b.gx + 0.85, b.gy + 2.35, 1.35, 0.45, 15, 5, cam);
}

function drawGarden(ctx, b, cam) {
  const z = cam.zoom;
  drawPlinth(ctx, b.gx + 0.08, b.gy + 0.08, 0.84, 0.84, 1.5, cam, 'marble');
  const d = getFootprintDiamond(b.gx + 0.14, b.gy + 0.14, 0.72, 0.72, cam);
  ctx.fillStyle = '#6da042';
  diamondPath(ctx, d.top, d.right, d.bottom, d.left);
  ctx.fill();

  const c = localToScreen(b, 0.5, 0.5, cam);
  // Massifs fleuris méditerranéens
  const flowers = [
    [-6, -1, '#e86852'],
    [6, 1, '#f4d458'],
    [-2, 4, '#faf6ea'],
    [4, -3, '#c88cd8'],
  ];
  for (const [dx, dy, col] of flowers) {
    ctx.fillStyle = col;
    ctx.beginPath();
    ctx.arc(c.sx + dx * z, c.sy - 1.5 * z + dy * z, 1.7 * z, 0, Math.PI * 2);
    ctx.fill();
  }
  drawMiniOlive(ctx, c.sx, c.sy - 1.5 * z, 0.72, z);
}

function drawStatue(ctx, b, cam) {
  const z = cam.zoom;
  drawPlinth(ctx, b.gx + 0.12, b.gy + 0.12, 0.76, 0.76, 2.5, cam, 'marble');
  drawCastShadow(ctx, b.gx + 0.25, b.gy + 0.25, 0.5, 0.5, 22, cam, 0.24);

  const c = localToScreen(b, 0.5, 0.5, cam);
  const baseY = c.sy - 2.5 * z;
  // Piédestal cannelé
  drawIsoBox(ctx, b.gx + 0.28, b.gy + 0.28, 0.44, 0.44, 2.5, 8.5, cam, {
    topColor: '#ffffff',
    leftColor: '#f5f0e5',
    rightColor: '#cfc7b8',
  });

  // Statue héroïque en bronze doré
  ctx.fillStyle = PALETTE.goldBase;
  ctx.beginPath();
  ctx.moveTo(c.sx - 2.8 * z, baseY - 8.5 * z);
  ctx.lineTo(c.sx + 2.8 * z, baseY - 8.5 * z);
  ctx.lineTo(c.sx + 2.0 * z, baseY - 19.5 * z);
  ctx.lineTo(c.sx - 2.0 * z, baseY - 19.5 * z);
  ctx.closePath();
  ctx.fill();

  ctx.fillStyle = PALETTE.goldLight;
  ctx.beginPath();
  ctx.arc(c.sx, baseY - 22.0 * z, 2.4 * z, 0, Math.PI * 2);
  ctx.fill();

  // Lance / sceptre levé
  ctx.strokeStyle = PALETTE.goldLight;
  ctx.lineWidth = Math.max(0.9, 1.3 * z);
  ctx.beginPath();
  ctx.moveTo(c.sx + 3.2 * z, baseY - 9 * z);
  ctx.lineTo(c.sx + 3.2 * z, baseY - 26 * z);
  ctx.stroke();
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

  // Cella centrale en marbre blanc
  drawIsoBox(ctx, b.gx + 0.78, b.gy + 0.78, b.w - 1.56, b.h - 1.56, baseZ, colH - 1, cam, {
    topColor: '#ffffff',
    leftColor: '#fbf7ee',
    rightColor: '#d9d2c4',
    friezeColor: accent,
    stoneCourses: true,
  });

  // Colonnes avant du périptère (sans doublon SE !)
  perip.drawList(perip.front);

  // Entablement à triglyphes
  drawIsoBox(ctx, b.gx + 0.34, b.gy + 0.34, b.w - 0.68, b.h - 0.68, baseZ + colH, 4.5, cam, {
    topColor: '#ffffff',
    leftColor: '#f7f2e6',
    rightColor: '#d5cdbe',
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
