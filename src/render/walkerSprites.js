import { RESOURCE } from '../data/constants.js';
import { WALKERS } from '../data/walkers.js';
import { entityPosToScreen } from './iso.js';
import { PALETTE } from './palette.js';
import { fillCenteredRect } from './arch.js';

/**
 * Refonte complète des 18 Promeneurs & Dieux Olympiens :
 * - E2 : Miroir rigoureusement symétrique pour facing = +1 et facing = -1 (fillCenteredRect & offsets symétriques).
 * - Proportions gracieuses, chiton drapé + ceinture + himation, jambes/bras animés, accessoires lisibles.
 * - Zeus & Athéna majestueux (1.3×) avec aura radieuse, cape flottante, foudre / égide & chouette.
 */
export function drawWalker(ctx, w, cam, animTime, isSelected) {
  const z = cam.zoom;
  const def = WALKERS[w.type] || WALKERS.immigrant;
  const pos = entityPosToScreen(w.wx, w.wy, cam);
  const phase = animTime * 9.2 + (w.id || 0) * 1.7;
  const bob = Math.abs(Math.sin(phase)) * 1.5 * z;
  const stride = Math.sin(phase) * 2.2 * z;
  const side = w.facing >= 0 ? 1 : -1;
  const isGod = !!def.isGod;
  const sc = isGod ? 1.44 : 1.0;
  const s = sc * z;

  // 1. Halo / sélection au sol
  if (isSelected) {
    ctx.strokeStyle = PALETTE.goldLight;
    ctx.lineWidth = Math.max(1.5, 2.2 * z);
    ctx.beginPath();
    ctx.ellipse(pos.sx, pos.sy, 8.8 * s, 4.4 * s, 0, 0, Math.PI * 2);
    ctx.stroke();
  }

  // Aura radieuse des Dieux Olympiens (anneau doré / azur lumineux)
  if (isGod) {
    const pulse = 0.78 + 0.22 * Math.sin(animTime * 4.2 + (w.id || 0));
    const isZeus = w.type === 'god_zeus';
    ctx.fillStyle = isZeus
      ? `rgba(255, 224, 108, ${(0.22 * pulse).toFixed(2)})`
      : `rgba(110, 202, 255, ${(0.22 * pulse).toFixed(2)})`;
    ctx.beginPath();
    ctx.ellipse(pos.sx, pos.sy, 15.2 * z * pulse, 7.6 * z * pulse, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = isZeus
      ? `rgba(255, 238, 156, ${(0.28 * pulse).toFixed(2)})`
      : `rgba(164, 224, 255, ${(0.28 * pulse).toFixed(2)})`;
    ctx.beginPath();
    ctx.ellipse(pos.sx, pos.sy, 10.6 * z, 5.2 * z, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.strokeStyle = isZeus ? 'rgba(255, 232, 128, 0.85)' : 'rgba(154, 222, 255, 0.85)';
    ctx.lineWidth = Math.max(1.1, 1.6 * z);
    ctx.beginPath();
    ctx.ellipse(pos.sx, pos.sy, 10.4 * z, 5.2 * z, 0, 0, Math.PI * 2);
    ctx.stroke();

    // Petites particules orbitales divines
    if (z >= 0.48) {
      for (let i = 0; i < 4; i++) {
        const ang = animTime * 3.2 + i * 1.57;
        const px = pos.sx + Math.cos(ang) * 9.0 * z;
        const py = pos.sy - (13 + Math.sin(ang * 1.7) * 6) * z;
        ctx.fillStyle = isZeus ? '#fff4b0' : '#d6f2ff';
        ctx.beginPath();
        ctx.arc(px, py, 1.45 * z, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }

  // 2. Ombre portée elliptique ancrée au sol (pénombre + noyau)
  ctx.fillStyle = 'rgba(20, 34, 48, 0.34)';
  ctx.beginPath();
  ctx.ellipse(pos.sx + 1.5 * s, pos.sy + 0.7 * s, 4.9 * s, 2.2 * s, 0.08, 0, Math.PI * 2);
  ctx.fill();

  // 3. Accessoires derrière le promeneur (charrettes & ânes — symétriques via E2 !)
  if (w.type === 'wheat_carrier' || w.type === 'goods_carrier') {
    const cartCx = pos.sx - side * 8.2 * z;
    const cartY = pos.sy - 6.0 * z;
    // Brancards reliant la charrette au porteur
    ctx.strokeStyle = PALETTE.woodDark;
    ctx.lineWidth = Math.max(0.8, 1.2 * z);
    ctx.beginPath();
    ctx.moveTo(pos.sx - side * 1.5 * z, pos.sy - 5.2 * z);
    ctx.lineTo(cartCx, cartY + 2.2 * z);
    ctx.stroke();

    // Caisse de charrette parfaitement centrée
    ctx.fillStyle = PALETTE.woodBase;
    fillCenteredRect(ctx, cartCx, cartY, 7.6 * z, 4.4 * z);
    ctx.strokeStyle = PALETTE.woodDark;
    ctx.lineWidth = Math.max(0.5, 0.8 * z);
    ctx.strokeRect(cartCx - 3.8 * z, cartY, 7.6 * z, 4.4 * z);

    // Chargement selon ressource
    if (w.type === 'wheat_carrier') {
      ctx.fillStyle = PALETTE.wheatGold;
      ctx.beginPath();
      ctx.ellipse(cartCx, cartY, 3.4 * z, 2.0 * z, 0, Math.PI, Math.PI * 2);
      ctx.fill();
    } else if (w.resource === RESOURCE.MARBLE) {
      ctx.fillStyle = '#f8f4ec';
      fillCenteredRect(ctx, cartCx, cartY - 2.6 * z, 5.2 * z, 3.0 * z);
      ctx.strokeStyle = '#c8c0b2';
      ctx.strokeRect(cartCx - 2.6 * z, cartY - 2.6 * z, 5.2 * z, 3.0 * z);
    } else if (w.resource === RESOURCE.OLIVE_OIL) {
      ctx.fillStyle = '#6b8c3e';
      ctx.beginPath();
      ctx.ellipse(cartCx - 1.5 * z, cartY - 0.8 * z, 1.4 * z, 2.0 * z, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.beginPath();
      ctx.ellipse(cartCx + 1.5 * z, cartY - 0.8 * z, 1.4 * z, 2.0 * z, 0, 0, Math.PI * 2);
      ctx.fill();
    } else {
      ctx.fillStyle = '#f5efe0';
      ctx.beginPath();
      ctx.arc(cartCx - 1.4 * z, cartY - 0.6 * z, 1.8 * z, 0, Math.PI * 2);
      ctx.fill();
      ctx.beginPath();
      ctx.arc(cartCx + 1.4 * z, cartY - 0.6 * z, 1.8 * z, 0, Math.PI * 2);
      ctx.fill();
    }

    // Roue centrée
    ctx.fillStyle = '#4a2e16';
    ctx.beginPath();
    ctx.arc(cartCx, pos.sy - 1.2 * z, 2.1 * z, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#d4b483';
    ctx.beginPath();
    ctx.arc(cartCx, pos.sy - 1.2 * z, 0.7 * z, 0, Math.PI * 2);
    ctx.fill();
  } else if (w.type === 'trade_caravan') {
    // Âne de bât / bête de somme derrière le marchand (symétrique E2 !)
    const donkeyCx = pos.sx - side * 9.0 * z;
    const donkeyY = pos.sy - 6.8 * z + bob * 0.4;
    ctx.fillStyle = 'rgba(30, 38, 24, 0.22)';
    ctx.beginPath();
    ctx.ellipse(donkeyCx, pos.sy + 0.5 * z, 4.8 * z, 2.0 * z, 0, 0, Math.PI * 2);
    ctx.fill();

    // Longe
    ctx.strokeStyle = '#6b4a2c';
    ctx.lineWidth = Math.max(0.6, 0.9 * z);
    ctx.beginPath();
    ctx.moveTo(pos.sx - side * 2.0 * z, pos.sy - 6.0 * z);
    ctx.lineTo(donkeyCx + side * 3.5 * z, donkeyY + 1.0 * z);
    ctx.stroke();

    // Pattes
    ctx.strokeStyle = '#6f5c49';
    ctx.lineWidth = Math.max(0.9, 1.3 * z);
    ctx.beginPath();
    ctx.moveTo(donkeyCx - 2.6 * z, donkeyY + 3.2 * z);
    ctx.lineTo(donkeyCx - 2.6 * z - stride * 0.45, pos.sy);
    ctx.moveTo(donkeyCx + 2.6 * z, donkeyY + 3.2 * z);
    ctx.lineTo(donkeyCx + 2.6 * z + stride * 0.45, pos.sy);
    ctx.stroke();

    // Corps & tête
    ctx.fillStyle = '#8b7762';
    ctx.beginPath();
    ctx.ellipse(donkeyCx, donkeyY + 1.8 * z, 4.2 * z, 2.4 * z, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.arc(donkeyCx + side * 4.0 * z, donkeyY + 0.2 * z, 1.8 * z, 0, Math.PI * 2);
    ctx.fill();
    // Oreilles
    ctx.strokeStyle = '#6f5c49';
    ctx.beginPath();
    ctx.moveTo(donkeyCx + side * 3.6 * z, donkeyY - 1.0 * z);
    ctx.lineTo(donkeyCx + side * 3.0 * z, donkeyY - 3.2 * z);
    ctx.stroke();

    // Sacoches / ballots dorés & pourpres
    ctx.fillStyle = PALETTE.terracottaBase;
    fillCenteredRect(ctx, donkeyCx, donkeyY - 1.2 * z, 4.8 * z, 3.2 * z);
    ctx.fillStyle = PALETTE.goldLight;
    fillCenteredRect(ctx, donkeyCx, donkeyY - 0.2 * z, 4.8 * z, 1.0 * z);
  }

  // Cape flottante pour Zeus & Athéna
  if (isGod) {
    const wave = Math.sin(animTime * 5.2 + (w.id || 0)) * 2.0 * z;
    ctx.fillStyle = w.type === 'god_zeus' ? '#b83c2a' : '#1d5d8a';
    ctx.beginPath();
    ctx.moveTo(pos.sx - side * 1.5 * s, pos.sy - 11.2 * s - bob);
    ctx.quadraticCurveTo(
      pos.sx - side * 6.5 * s,
      pos.sy - 6.0 * s + wave * 0.4,
      pos.sx - side * 7.8 * s,
      pos.sy - 1.2 * s + wave
    );
    ctx.lineTo(pos.sx - side * 2.2 * s, pos.sy - 2.4 * s);
    ctx.closePath();
    ctx.fill();
  }

  // 4. Jambes articulées animées
  ctx.strokeStyle = '#6b472d';
  ctx.lineWidth = Math.max(1.0, 1.5 * s);
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(pos.sx - 1.1 * s, pos.sy - 4.2 * s - bob);
  ctx.lineTo(pos.sx - 1.1 * s - stride * 0.65, pos.sy - 0.4 * s);
  ctx.moveTo(pos.sx + 1.1 * s, pos.sy - 4.2 * s - bob);
  ctx.lineTo(pos.sx + 1.1 * s + stride * 0.65, pos.sy - 0.4 * s);
  ctx.stroke();

  // 5. Tunique drapée grecque (chiton + ceinture + himation diagonal)
  const bodyBottom = pos.sy - 3.6 * s - bob;
  const bodyTop = pos.sy - 11.4 * s - bob;

  ctx.fillStyle = def.tunic;
  ctx.beginPath();
  ctx.moveTo(pos.sx - 2.6 * s, bodyTop);
  ctx.lineTo(pos.sx + 2.6 * s, bodyTop);
  ctx.lineTo(pos.sx + 3.4 * s, bodyBottom);
  ctx.lineTo(pos.sx - 3.4 * s, bodyBottom);
  ctx.closePath();
  ctx.fill();

  // Ombre douce sur le côté opposé au soleil
  ctx.fillStyle = 'rgba(30, 24, 18, 0.14)';
  ctx.beginPath();
  ctx.moveTo(pos.sx + 0.4 * s, bodyTop);
  ctx.lineTo(pos.sx + 2.6 * s, bodyTop);
  ctx.lineTo(pos.sx + 3.4 * s, bodyBottom);
  ctx.lineTo(pos.sx + 0.4 * s, bodyBottom);
  ctx.closePath();
  ctx.fill();

  // Écharpe / himation diagonal & ceinture
  ctx.strokeStyle = def.trim;
  ctx.lineWidth = Math.max(0.8, 1.45 * s);
  ctx.beginPath();
  ctx.moveTo(pos.sx - side * 2.2 * s, bodyTop + 0.8 * s);
  ctx.lineTo(pos.sx + side * 2.3 * s, bodyBottom - 1.8 * s);
  ctx.stroke();

  ctx.fillStyle = def.trim;
  fillCenteredRect(ctx, pos.sx, bodyBottom - 3.4 * s, 5.4 * s, 1.0 * s);

  // Bras avant animé
  ctx.strokeStyle = '#dfae82';
  ctx.lineWidth = Math.max(0.85, 1.25 * s);
  ctx.beginPath();
  ctx.moveTo(pos.sx + side * 1.8 * s, bodyTop + 1.4 * s);
  ctx.lineTo(pos.sx + side * (3.6 * s + stride * 0.25), bodyTop + 4.4 * s);
  ctx.stroke();

  // 6. Tête expressive & coiffure / barbe / couronne / casque
  const headY = bodyTop - 2.3 * s;
  ctx.fillStyle = '#e7b88c';
  ctx.beginPath();
  ctx.arc(pos.sx, headY, 2.35 * s, 0, Math.PI * 2);
  ctx.fill();

  if (w.type === 'god_zeus') {
    // Chevelure & barbe blanche majestueuse + couronne d'or
    ctx.fillStyle = '#f5f2ea';
    ctx.beginPath();
    ctx.arc(pos.sx, headY - 0.6 * s, 2.5 * s, Math.PI, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(pos.sx - 1.6 * s, headY + 0.8 * s);
    ctx.lineTo(pos.sx + 1.6 * s, headY + 0.8 * s);
    ctx.lineTo(pos.sx, headY + 3.4 * s);
    ctx.closePath();
    ctx.fill();

    ctx.strokeStyle = PALETTE.goldLight;
    ctx.lineWidth = Math.max(1.0, 1.5 * s);
    ctx.beginPath();
    ctx.arc(pos.sx, headY - 1.0 * s, 2.5 * s, Math.PI * 1.1, Math.PI * 1.9);
    ctx.stroke();
  } else if (w.type === 'god_athena') {
    // Casque corinthien doré à haut cimier azur
    ctx.fillStyle = PALETTE.goldLight;
    ctx.beginPath();
    ctx.arc(pos.sx, headY - 0.5 * s, 2.6 * s, Math.PI, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = PALETTE.aegeanBright;
    ctx.beginPath();
    ctx.moveTo(pos.sx - side * 2.5 * s, headY - 2.2 * s);
    ctx.quadraticCurveTo(pos.sx, headY - 6.0 * s, pos.sx + side * 2.8 * s, headY - 2.6 * s);
    ctx.lineTo(pos.sx + side * 1.5 * s, headY - 1.6 * s);
    ctx.closePath();
    ctx.fill();
  } else if (w.type === 'philosopher') {
    // Cheveux & barbe blanche de sage
    ctx.fillStyle = '#e8e4da';
    ctx.beginPath();
    ctx.arc(pos.sx, headY - 0.5 * s, 2.3 * s, Math.PI, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.arc(pos.sx + side * 0.4 * s, headY + 1.4 * s, 1.4 * s, 0, Math.PI);
    ctx.fill();
  } else {
    // Coiffure méditerranéenne brune
    ctx.fillStyle = '#47311f';
    ctx.beginPath();
    ctx.arc(pos.sx, headY - 0.6 * s, 2.3 * s, Math.PI, Math.PI * 2);
    ctx.fill();
    if (w.type === 'athlete') {
      // Couronne de laurier doré
      ctx.strokeStyle = '#6da640';
      ctx.lineWidth = Math.max(0.8, 1.1 * z);
      ctx.beginPath();
      ctx.arc(pos.sx, headY - 0.8 * s, 2.4 * s, Math.PI * 1.1, Math.PI * 1.9);
      ctx.stroke();
    }
  }

  // 7. Accessoires tenus / portés (tous rigoureusement symétriques via E2 !)
  if (w.type === 'water_carrier') {
    // Amphore sur l'épaule
    const ax = pos.sx + side * 3.2 * z;
    const ay = bodyTop + 0.2 * z;
    ctx.fillStyle = PALETTE.terracottaBase;
    ctx.beginPath();
    ctx.ellipse(ax, ay, 1.9 * z, 2.6 * z, side * 0.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#7ad4f8';
    ctx.beginPath();
    ctx.arc(ax, ay - 2.2 * z, 1.0 * z, 0, Math.PI * 2);
    ctx.fill();
  } else if (w.type === 'fish_carrier') {
    // Panier en osier débordant de poissons argentés
    const bx = pos.sx + side * 3.8 * z;
    const by = bodyTop + 3.0 * z;
    ctx.fillStyle = '#c49652';
    ctx.beginPath();
    ctx.ellipse(bx, by, 2.7 * z, 1.7 * z, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#d4eaf4';
    ctx.beginPath();
    ctx.ellipse(bx - 0.4 * z, by - 1.0 * z, 1.9 * z, 0.85 * z, -0.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#4e849c';
    ctx.beginPath();
    ctx.ellipse(bx + 0.8 * z, by - 0.7 * z, 1.4 * z, 0.65 * z, 0.25, 0, Math.PI * 2);
    ctx.fill();
  } else if (w.type === 'hunter') {
    // Carquois en cuir sur l'épaule arrière + arc de chasse / épieu en bois
    const qx = pos.sx - side * 2.4 * z;
    const qy = bodyTop + 1.4 * z;
    ctx.strokeStyle = '#6b4222';
    ctx.lineWidth = Math.max(1.1, 1.6 * z);
    ctx.beginPath();
    ctx.moveTo(qx, qy + 2.6 * z);
    ctx.lineTo(qx - side * 1.4 * z, qy - 2.6 * z);
    ctx.stroke();
    // Arc de chasse courbé dans la main avant
    const ax = pos.sx + side * 4.2 * z;
    const ay = bodyTop + 2.6 * z;
    ctx.strokeStyle = '#7c5228';
    ctx.lineWidth = Math.max(0.95, 1.4 * z);
    ctx.beginPath();
    ctx.arc(ax - side * 1.6 * z, ay, 3.8 * z, side > 0 ? -1.1 : Math.PI - 1.1, side > 0 ? 1.1 : Math.PI + 1.1);
    ctx.stroke();
    // Corde de l'arc
    ctx.strokeStyle = '#e6dcc4';
    ctx.lineWidth = Math.max(0.45, 0.7 * z);
    ctx.beginPath();
    ctx.moveTo(ax, ay - 3.3 * z);
    ctx.lineTo(ax, ay + 3.3 * z);
    ctx.stroke();
  } else if (w.type === 'market_lady' || w.type === 'agora_buyer') {
    // Panier garni d'épis / provisions
    const bx = pos.sx + side * 3.8 * z;
    const by = bodyTop + 3.2 * z;
    ctx.fillStyle = '#c49652';
    ctx.beginPath();
    ctx.ellipse(bx, by, 2.5 * z, 1.6 * z, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = w.type === 'market_lady' ? PALETTE.wheatGold : '#7fa846';
    ctx.beginPath();
    ctx.arc(bx, by - 0.9 * z, 1.7 * z, Math.PI, Math.PI * 2);
    ctx.fill();
  } else if (w.type === 'wool_lady') {
    // Ballot de laine crème
    const bx = pos.sx + side * 3.8 * z;
    const by = bodyTop + 2.8 * z;
    ctx.fillStyle = '#faf5e8';
    ctx.beginPath();
    ctx.arc(bx - 0.8 * z, by, 1.7 * z, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.arc(bx + 1.0 * z, by - 0.3 * z, 1.6 * z, 0, Math.PI * 2);
    ctx.fill();
  } else if (w.type === 'oil_lady') {
    // Amphore d'huile d'olive vert-doré
    const ax = pos.sx + side * 3.6 * z;
    const ay = bodyTop + 2.4 * z;
    ctx.fillStyle = '#6c8e3c';
    ctx.beginPath();
    ctx.ellipse(ax, ay, 1.7 * z, 2.5 * z, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = PALETTE.goldLight;
    fillCenteredRect(ctx, ax, ay - 2.6 * z, 1.6 * z, 0.9 * z);
  } else if (w.type === 'sanctuary_builder') {
    // Bloc de marbre pentélique porté symétriquement sur l'épaule
    const bx = pos.sx + side * 3.8 * z;
    const by = bodyTop - 1.2 * z;
    ctx.fillStyle = '#faf6ee';
    fillCenteredRect(ctx, bx, by, 5.2 * z, 3.6 * z);
    ctx.strokeStyle = '#c4bbb0';
    ctx.lineWidth = Math.max(0.6, 0.9 * z);
    ctx.strokeRect(bx - 2.6 * z, by, 5.2 * z, 3.6 * z);
  } else if (w.type === 'maintainer') {
    // Échelle en bois / marteau symétrique
    const lx = pos.sx + side * 3.6 * z;
    ctx.strokeStyle = PALETTE.woodBase;
    ctx.lineWidth = Math.max(0.9, 1.2 * z);
    ctx.beginPath();
    ctx.moveTo(lx - side * 1.2 * z, bodyTop + 6.5 * z);
    ctx.lineTo(lx + side * 2.2 * z, bodyTop - 4.5 * z);
    ctx.moveTo(lx - side * 0.1 * z, bodyTop + 6.5 * z);
    ctx.lineTo(lx + side * 3.3 * z, bodyTop - 4.5 * z);
    ctx.stroke();
  } else if (w.type === 'tax_collector') {
    // Parchemin fiscal + bourse dorée (symétriques E2)
    const tx = pos.sx + side * 3.8 * z;
    ctx.fillStyle = '#f6ecd2';
    fillCenteredRect(ctx, tx, bodyTop + 1.8 * z, 2.8 * z, 3.6 * z);
    ctx.fillStyle = PALETTE.goldLight;
    ctx.beginPath();
    ctx.arc(pos.sx - side * 3.0 * z, bodyBottom - 1.4 * z, 1.8 * z, 0, Math.PI * 2);
    ctx.fill();
  } else if (w.type === 'healer') {
    // Bâton d'Asclépios (caducée émeraude)
    const sx = pos.sx + side * 4.0 * z;
    ctx.strokeStyle = '#2d8a61';
    ctx.lineWidth = Math.max(1.1, 1.6 * z);
    ctx.beginPath();
    ctx.moveTo(sx, pos.sy - 1.0 * z);
    ctx.lineTo(sx, bodyTop - 2.5 * z);
    ctx.stroke();
    ctx.fillStyle = '#58d49c';
    ctx.beginPath();
    ctx.arc(sx, bodyTop - 2.8 * z, 1.5 * z, 0, Math.PI * 2);
    ctx.fill();
  } else if (w.type === 'philosopher') {
    // Parchemin déroulé symétrique (E2)
    const px = pos.sx + side * 4.2 * z;
    ctx.fillStyle = '#f7efda';
    fillCenteredRect(ctx, px, bodyTop + 1.6 * z, 3.6 * z, 3.2 * z);
    ctx.strokeStyle = '#9a8055';
    ctx.lineWidth = Math.max(0.5, 0.75 * z);
    ctx.strokeRect(px - 1.8 * z, bodyTop + 1.6 * z, 3.6 * z, 3.2 * z);
  } else if (w.type === 'athlete') {
    // Disque de bronze doré
    ctx.fillStyle = PALETTE.goldLight;
    ctx.strokeStyle = PALETTE.goldDark;
    ctx.lineWidth = Math.max(0.6, 0.9 * z);
    ctx.beginPath();
    ctx.arc(pos.sx + side * 4.2 * z, bodyTop + 2.8 * z, 2.1 * z, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  } else if (w.type === 'actor') {
    // Masque de théâtre grec (crème + yeux sombres)
    const mx = pos.sx + side * 4.0 * z;
    const my = bodyTop + 1.6 * z;
    ctx.fillStyle = '#fff9eb';
    ctx.beginPath();
    ctx.ellipse(mx, my, 2.0 * z, 2.4 * z, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#3b2434';
    ctx.beginPath();
    ctx.arc(mx - 0.6 * z, my - 0.4 * z, 0.45 * z, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.arc(mx + 0.6 * z, my - 0.4 * z, 0.45 * z, 0, Math.PI * 2);
    ctx.fill();
  } else if (w.type === 'god_zeus') {
    // Éclair crépitant doré dans la main de Zeus
    const lx = pos.sx + side * 5.2 * z;
    const ly = bodyTop + 2.0 * z;
    const glow = 0.75 + 0.25 * Math.sin(animTime * 14);
    ctx.strokeStyle = `rgba(255, 240, 120, ${glow.toFixed(2)})`;
    ctx.lineWidth = Math.max(1.5, 2.4 * z);
    ctx.beginPath();
    ctx.moveTo(lx - side * 1.0 * z, ly - 5.5 * z);
    ctx.lineTo(lx + side * 2.2 * z, ly - 1.2 * z);
    ctx.lineTo(lx - side * 0.4 * z, ly + 0.4 * z);
    ctx.lineTo(lx + side * 2.8 * z, ly + 5.0 * z);
    ctx.stroke();
  } else if (w.type === 'god_athena') {
    // Égide dorée (bouclier) + lance + chouette voletante
    const sx = pos.sx + side * 4.8 * z;
    const sy = bodyTop + 3.2 * z;
    ctx.fillStyle = PALETTE.goldLight;
    ctx.strokeStyle = PALETTE.aegeanAccent;
    ctx.lineWidth = Math.max(1.0, 1.4 * z);
    ctx.beginPath();
    ctx.arc(sx, sy, 3.2 * z, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Lance dorée
    ctx.strokeStyle = PALETTE.goldBase;
    ctx.lineWidth = Math.max(0.9, 1.3 * z);
    ctx.beginPath();
    ctx.moveTo(pos.sx - side * 3.8 * z, pos.sy - 1.0 * z);
    ctx.lineTo(pos.sx - side * 3.8 * z, headY - 7.0 * z);
    ctx.stroke();

    // Petite chouette voletante près d'Athéna
    const owlX = pos.sx - side * 6.8 * z;
    const owlY = headY - 5.2 * z + Math.sin(animTime * 6.5) * 2.2 * z;
    const wing = Math.sin(animTime * 15) * 2.2 * z;
    ctx.fillStyle = '#e8dec8';
    ctx.beginPath();
    ctx.ellipse(owlX, owlY, 2.0 * z, 1.5 * z, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#c8bca2';
    ctx.lineWidth = Math.max(0.8, 1.1 * z);
    ctx.beginPath();
    ctx.moveTo(owlX - 3.2 * z, owlY - wing);
    ctx.lineTo(owlX, owlY);
    ctx.lineTo(owlX + 3.2 * z, owlY - wing);
    ctx.stroke();
  }
}
