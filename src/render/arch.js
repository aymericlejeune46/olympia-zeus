import { TILE_H, TILE_W } from '../data/constants.js';
import { getFootprintDiamond, gridToScreen } from './iso.js';
import { PALETTE } from './palette.js';

export function localToScreen(b, lx, ly, cam) {
  return gridToScreen(b.gx + lx - 0.5, b.gy + ly - 0.5, cam);
}

export function diamondPath(ctx, top, right, bottom, left) {
  ctx.beginPath();
  ctx.moveTo(top.sx, top.sy);
  ctx.lineTo(right.sx, right.sy);
  ctx.lineTo(bottom.sx, bottom.sy);
  ctx.lineTo(left.sx, left.sy);
  ctx.closePath();
}

export function fillCenteredRect(ctx, cx, y, w, h) {
  ctx.fillRect(cx - w * 0.5, y, w, h);
}

export function drawMiniCypress(ctx, sx, sy, scale, z) {
  const s = scale * z;
  ctx.fillStyle = PALETTE.shadowSoft;
  ctx.beginPath();
  ctx.ellipse(sx + 4.0 * s, sy + 1.0 * s, 4.4 * s, 1.7 * s, 0.18, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = PALETTE.trunk;
  ctx.fillRect(sx - 0.85 * s, sy - 3.4 * s, 1.7 * s, 3.6 * s);

  // Silhouette sculptée par touffes étagées (zéro triangle plat)
  const tiers = [
    [0.2, -5.2, 3.0, 2.4],
    [-0.1, -8.8, 2.8, 2.4],
    [0.15, -12.2, 2.2, 2.2],
    [0.0, -15.4, 1.5, 2.0],
    [-0.1, -18.0, 0.9, 1.6],
  ];
  ctx.fillStyle = PALETTE.cypressDeep;
  for (const [dx, dy, rx, ry] of tiers) {
    ctx.beginPath();
    ctx.ellipse(sx + (dx + 0.45) * s, sy + dy * s, rx * s, ry * s, 0.08, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.fillStyle = PALETTE.cypressMid;
  for (const [dx, dy, rx, ry] of tiers) {
    ctx.beginPath();
    ctx.ellipse(sx + (dx - 0.3) * s, sy + (dy - 0.3) * s, rx * 0.78 * s, ry * 0.8 * s, -0.1, 0, Math.PI * 2);
    ctx.fill();
  }
  if (z >= 0.5) {
    ctx.fillStyle = PALETTE.cypressLight;
    for (const [dx, dy, rx, ry] of tiers) {
      ctx.beginPath();
      ctx.ellipse(sx + (dx - rx * 0.36) * s, sy + (dy - 0.5) * s, rx * 0.44 * s, ry * 0.58 * s, -0.16, 0, Math.PI * 2);
      ctx.fill();
    }
  }
}

export function drawMiniOlive(ctx, sx, sy, scale, z) {
  const s = scale * z;
  const fillEll = (col, x, y, rx, ry, rot) => {
    ctx.fillStyle = col;
    ctx.beginPath();
    ctx.ellipse(x, y, rx, ry, rot, 0, Math.PI * 2);
    ctx.fill();
  };

  // Ombre portée tachetée douce
  fillEll(PALETTE.shadowSoft, sx + 4.8 * s, sy + 1.5 * s, 8.2 * s, 3.2 * s, 0.14);
  fillEll(PALETTE.shadow, sx + 3.2 * s, sy + 1.1 * s, 5.2 * s, 2.1 * s, 0.12);

  // Tronc gris-brun noueux bifurqué + écorce éclairée NW
  ctx.strokeStyle = PALETTE.trunkOliveDark;
  ctx.lineWidth = Math.max(1.1, 2.5 * s);
  ctx.beginPath();
  ctx.moveTo(sx - 0.8 * s, sy + 0.5 * s);
  ctx.quadraticCurveTo(sx - 1.9 * s, sy - 3.4 * s, sx + 0.5 * s, sy - 7.0 * s);
  ctx.stroke();

  ctx.strokeStyle = PALETTE.trunkOliveLight;
  ctx.lineWidth = Math.max(0.65, 1.0 * s);
  ctx.beginPath();
  ctx.moveTo(sx - 1.1 * s, sy - 0.2 * s);
  ctx.quadraticCurveTo(sx - 2.0 * s, sy - 3.4 * s, sx - 0.1 * s, sy - 6.6 * s);
  ctx.stroke();

  // Fourches visibles soutenant la ramure argentée
  ctx.strokeStyle = PALETTE.trunkOliveDark;
  ctx.lineWidth = Math.max(0.8, 1.3 * s);
  ctx.beginPath();
  ctx.moveTo(sx, sy - 5.4 * s);
  ctx.lineTo(sx - 4.0 * s, sy - 8.4 * s);
  ctx.moveTo(sx + 0.2 * s, sy - 5.6 * s);
  ctx.lineTo(sx + 4.0 * s, sy - 8.2 * s);
  ctx.stroke();

  // Grappes aériennes asymétriques sauge-argenté (style olivier millénaire)
  fillEll(PALETTE.oliveDeep, sx + 3.8 * s, sy - 7.8 * s, 3.2 * s, 2.2 * s, 0.2);
  fillEll(PALETTE.oliveDeep, sx - 0.4 * s, sy - 7.5 * s, 3.1 * s, 2.1 * s, -0.1);
  fillEll(PALETTE.oliveDeep, sx - 4.2 * s, sy - 8.2 * s, 2.6 * s, 1.9 * s, -0.22);

  fillEll(PALETTE.oliveDark, sx - 4.4 * s, sy - 9.4 * s, 2.9 * s, 2.1 * s, -0.25);
  fillEll(PALETTE.oliveDark, sx + 3.0 * s, sy - 9.8 * s, 3.0 * s, 2.2 * s, 0.16);
  fillEll(PALETTE.oliveDark, sx - 0.8 * s, sy - 9.2 * s, 3.3 * s, 2.3 * s, -0.08);

  fillEll(PALETTE.oliveMid, sx - 2.6 * s, sy - 10.8 * s, 3.0 * s, 2.1 * s, -0.16);
  fillEll(PALETTE.oliveMid, sx + 1.6 * s, sy - 11.4 * s, 2.8 * s, 2.0 * s, 0.12);
  fillEll(PALETTE.oliveMid, sx - 5.2 * s, sy - 10.2 * s, 2.1 * s, 1.5 * s, -0.3);
  fillEll(PALETTE.oliveMid, sx + 4.4 * s, sy - 10.5 * s, 2.0 * s, 1.5 * s, 0.24);

  if (z >= 0.48) {
    fillEll(PALETTE.oliveLight, sx - 3.4 * s, sy - 11.6 * s, 2.2 * s, 1.5 * s, -0.22);
    fillEll(PALETTE.oliveLight, sx - 0.4 * s, sy - 12.6 * s, 2.3 * s, 1.6 * s, -0.06);
    fillEll(PALETTE.oliveLight, sx + 2.2 * s, sy - 12.2 * s, 1.7 * s, 1.2 * s, 0.12);
    fillEll(PALETTE.oliveHighlight, sx - 3.2 * s, sy - 12.4 * s, 1.3 * s, 0.85 * s, -0.2);
    fillEll(PALETTE.oliveHighlight, sx - 0.6 * s, sy - 13.4 * s, 1.2 * s, 0.8 * s, -0.08);
    fillEll(PALETTE.oliveGlint, sx - 1.6 * s, sy - 13.2 * s, 0.85 * s, 0.55 * s, -0.15);
  }
}

/**
 * Ombre portée directionnelle généreuse vers le Sud-Est (soleil NO) + occlusion de contact au sol.
 */
export function drawCastShadow(ctx, gx, gy, w, h, height, cam, opacity = 0.28) {
  const z = cam.zoom;
  const d = getFootprintDiamond(gx, gy, w, h, cam);
  const dx = Math.max(4.0, height * 0.66) * z;
  const dy = Math.max(1.8, height * 0.29) * z;

  // Pénombre douce étendue vers l'Est / Sud-Est
  ctx.fillStyle = `rgba(22, 36, 48, ${(opacity * 0.44).toFixed(3)})`;
  ctx.beginPath();
  ctx.moveTo(d.top.sx + dx * 0.58, d.top.sy + dy * 0.44);
  ctx.lineTo(d.right.sx + dx * 1.15, d.right.sy + dy * 1.12);
  ctx.lineTo(d.bottom.sx + dx * 0.96, d.bottom.sy + dy * 1.18);
  ctx.lineTo(d.left.sx + dx * 0.26, d.left.sy + dy * 0.52);
  ctx.closePath();
  ctx.fill();

  // Noyau directionnel net proportionnel à la hauteur
  ctx.fillStyle = `rgba(22, 36, 48, ${opacity})`;
  ctx.beginPath();
  ctx.moveTo(d.top.sx + dx * 0.48, d.top.sy + dy * 0.34);
  ctx.lineTo(d.right.sx + dx * 0.98, d.right.sy + dy * 0.98);
  ctx.lineTo(d.bottom.sx + dx * 0.82, d.bottom.sy + dy * 1.04);
  ctx.lineTo(d.left.sx + dx * 0.2, d.left.sy + dy * 0.42);
  ctx.closePath();
  ctx.fill();

  // Occlusion ambiante de contact collée au pied des murs avant
  const ao = Math.min(0.38, opacity * 1.05);
  ctx.strokeStyle = `rgba(18, 30, 42, ${ao.toFixed(2)})`;
  ctx.lineWidth = Math.max(1.4, 2.6 * z);
  ctx.beginPath();
  ctx.moveTo(d.left.sx, d.left.sy + 0.8 * z);
  ctx.lineTo(d.bottom.sx, d.bottom.sy + 1.0 * z);
  ctx.lineTo(d.right.sx, d.right.sy + 0.8 * z);
  ctx.stroke();
}

/**
 * Socle / stylobate biseauté en pierre de taille, marbre ou terre battue avec joint d'occlusion au sol.
 */
export function drawPlinth(ctx, gx, gy, w, h, height, cam, style = 'stone') {
  const styles = {
    stone: { top: '#e4dbc6', left: '#cfc3aa', right: '#9b9280', stroke: 'rgba(84, 74, 58, 0.34)' },
    marble: { top: '#f3eee2', left: '#e5ddd0', right: '#adb5c0', stroke: 'rgba(104, 114, 128, 0.36)' },
    terracotta: { top: '#d9a482', left: '#c48662', right: '#9b6344', stroke: 'rgba(90, 48, 30, 0.32)' },
    earth: { top: '#c9b488', left: '#b29b70', right: '#8f7952', stroke: 'rgba(84, 68, 42, 0.28)' },
  };
  const pal = styles[style] || styles.stone;
  const box = drawIsoBox(ctx, gx, gy, w, h, 0, height, cam, {
    topColor: pal.top,
    leftColor: pal.left,
    rightColor: pal.right,
    strokeColor: pal.stroke,
    stoneCourses: style === 'stone' || style === 'marble',
  });

  // Joint d'occlusion ambiante net de 1.5px sous le socle (ancre fermement l'édifice)
  ctx.strokeStyle = 'rgba(18, 30, 44, 0.34)';
  ctx.lineWidth = Math.max(1.35, 2.2 * cam.zoom);
  ctx.beginPath();
  ctx.moveTo(box.base.left.sx, box.base.left.sy + 0.8 * cam.zoom);
  ctx.lineTo(box.base.bottom.sx, box.base.bottom.sy + 1.0 * cam.zoom);
  ctx.lineTo(box.base.right.sx, box.base.right.sy + 0.8 * cam.zoom);
  ctx.stroke();

  // Chanfrein clair ensoleillé sur l'arête supérieure gauche
  if (cam.zoom >= 0.5) {
    ctx.strokeStyle = style === 'marble' ? 'rgba(255, 255, 255, 0.72)' : 'rgba(255, 248, 230, 0.45)';
    ctx.lineWidth = Math.max(0.7, 1.0 * cam.zoom);
    ctx.beginPath();
    ctx.moveTo(box.top.top.sx, box.top.top.sy);
    ctx.lineTo(box.top.left.sx, box.top.left.sy);
    ctx.lineTo(box.top.bottom.sx, box.top.bottom.sy);
    ctx.stroke();
  }
  return box;
}

/**
 * Corps de bâtiment isométrique surélevé à partir de baseZ avec corniche, frise et appareil pierre.
 */
export function drawIsoBox(ctx, gx, gy, w, h, baseZ, height, cam, opts = {}) {
  const z = cam.zoom;
  const {
    topColor = PALETTE.limeTop,
    leftColor = PALETTE.limeLight,
    rightColor = '#d2c9b8',
    strokeColor = 'rgba(68, 56, 40, 0.28)',
    cornice = false,
    corniceColor = '#faf5ea',
    friezeColor = null,
    stoneCourses = false,
    baseBand = false,
    baseBandColor = '#bfb39a',
  } = opts;

  const d = getFootprintDiamond(gx, gy, w, h, cam);
  const bLift = baseZ * z;
  const tLift = (baseZ + height) * z;

  const bTop = { sx: d.top.sx, sy: d.top.sy - bLift };
  const bRight = { sx: d.right.sx, sy: d.right.sy - bLift };
  const bBottom = { sx: d.bottom.sx, sy: d.bottom.sy - bLift };
  const bLeft = { sx: d.left.sx, sy: d.left.sy - bLift };

  const tTop = { sx: d.top.sx, sy: d.top.sy - tLift };
  const tRight = { sx: d.right.sx, sy: d.right.sy - tLift };
  const tBottom = { sx: d.bottom.sx, sy: d.bottom.sy - tLift };
  const tLeft = { sx: d.left.sx, sy: d.left.sy - tLift };

  // Face gauche (SW, ensoleillée)
  ctx.fillStyle = leftColor;
  ctx.beginPath();
  ctx.moveTo(tLeft.sx, tLeft.sy);
  ctx.lineTo(tBottom.sx, tBottom.sy);
  ctx.lineTo(bBottom.sx, bBottom.sy);
  ctx.lineTo(bLeft.sx, bLeft.sy);
  ctx.closePath();
  ctx.fill();
  if (strokeColor) {
    ctx.strokeStyle = strokeColor;
    ctx.lineWidth = Math.max(0.55, 0.78 * z);
    ctx.stroke();
  }

  // Face droite (SE, ombrée pierre chaude)
  ctx.fillStyle = rightColor;
  ctx.beginPath();
  ctx.moveTo(tBottom.sx, tBottom.sy);
  ctx.lineTo(tRight.sx, tRight.sy);
  ctx.lineTo(bRight.sx, bRight.sy);
  ctx.lineTo(bBottom.sx, bBottom.sy);
  ctx.closePath();
  ctx.fill();
  if (strokeColor) ctx.stroke();

  // Soubassement en pierre
  if (baseBand && height >= 8) {
    const bh = Math.min(3.5, height * 0.22) * z;
    ctx.fillStyle = baseBandColor;
    ctx.beginPath();
    ctx.moveTo(bLeft.sx, bLeft.sy - bh);
    ctx.lineTo(bBottom.sx, bBottom.sy - bh);
    ctx.lineTo(bBottom.sx, bBottom.sy);
    ctx.lineTo(bLeft.sx, bLeft.sy);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = 'rgba(72, 62, 48, 0.22)';
    ctx.beginPath();
    ctx.moveTo(bBottom.sx, bBottom.sy - bh);
    ctx.lineTo(bRight.sx, bRight.sy - bh);
    ctx.lineTo(bRight.sx, bRight.sy);
    ctx.lineTo(bBottom.sx, bBottom.sy);
    ctx.closePath();
    ctx.fill();
  }

  // Frise peinte (bleu égéen, terre cuite, ocre)
  if (friezeColor && height >= 8) {
    const fTop = 1.4 * z;
    const fH = Math.min(3.2, height * 0.22) * z;
    ctx.fillStyle = friezeColor;
    ctx.beginPath();
    ctx.moveTo(tLeft.sx, tLeft.sy + fTop);
    ctx.lineTo(tBottom.sx, tBottom.sy + fTop);
    ctx.lineTo(tBottom.sx, tBottom.sy + fTop + fH);
    ctx.lineTo(tLeft.sx, tLeft.sy + fTop + fH);
    ctx.closePath();
    ctx.fill();

    ctx.beginPath();
    ctx.moveTo(tBottom.sx, tBottom.sy + fTop);
    ctx.lineTo(tRight.sx, tRight.sy + fTop);
    ctx.lineTo(tRight.sx, tRight.sy + fTop + fH);
    ctx.lineTo(tBottom.sx, tBottom.sy + fTop + fH);
    ctx.closePath();
    ctx.fill();

    // Motifs de triglyphes / méandres stylisés en zoom proche
    if (z >= 0.72) {
      ctx.strokeStyle = 'rgba(255, 244, 212, 0.45)';
      ctx.lineWidth = Math.max(0.6, 0.85 * z);
      const steps = Math.max(3, Math.round(w * 3));
      for (let i = 1; i < steps; i++) {
        const t = i / steps;
        const lx = tLeft.sx + (tBottom.sx - tLeft.sx) * t;
        const ly = tLeft.sy + (tBottom.sy - tLeft.sy) * t + fTop;
        ctx.beginPath();
        ctx.moveTo(lx, ly);
        ctx.lineTo(lx, ly + fH);
        ctx.stroke();

        const rx = tBottom.sx + (tRight.sx - tBottom.sx) * t;
        const ry = tBottom.sy + (tRight.sy - tBottom.sy) * t + fTop;
        ctx.beginPath();
        ctx.moveTo(rx, ry);
        ctx.lineTo(rx, ry + fH);
        ctx.stroke();
      }
    }
  }

  // Lignes d'appareil en pierre (LOD z >= 0.62)
  if (stoneCourses && z >= 0.62 && height >= 5) {
    const rows = Math.max(1, Math.min(3, Math.floor(height / 5)));
    ctx.strokeStyle = 'rgba(110, 98, 80, 0.22)';
    ctx.lineWidth = Math.max(0.5, 0.65 * z);
    for (let i = 1; i <= rows; i++) {
      const f = i / (rows + 1);
      const off = height * f * z;
      ctx.beginPath();
      ctx.moveTo(bLeft.sx, bLeft.sy - off);
      ctx.lineTo(bBottom.sx, bBottom.sy - off);
      ctx.lineTo(bRight.sx, bRight.sy - off);
      ctx.stroke();
    }
  }

  // Arête verticale lumineuse entre face ensoleillée SW et face ombrée SE
  if (z >= 0.58 && height >= 6) {
    ctx.strokeStyle = 'rgba(255, 252, 242, 0.42)';
    ctx.lineWidth = Math.max(0.6, 0.95 * z);
    ctx.beginPath();
    ctx.moveTo(tBottom.sx, tBottom.sy + 0.8 * z);
    ctx.lineTo(bBottom.sx, bBottom.sy - 0.5 * z);
    ctx.stroke();
  }

  // Dessus du volume
  ctx.fillStyle = topColor;
  diamondPath(ctx, tTop, tRight, tBottom, tLeft);
  ctx.fill();
  if (strokeColor) ctx.stroke();

  // Corniche saillante en haut des murs
  if (cornice) {
    ctx.strokeStyle = 'rgba(34, 38, 48, 0.28)';
    ctx.lineWidth = Math.max(1.2, 2.3 * z);
    ctx.beginPath();
    ctx.moveTo(tLeft.sx, tLeft.sy + 1.5 * z);
    ctx.lineTo(tBottom.sx, tBottom.sy + 1.5 * z);
    ctx.lineTo(tRight.sx, tRight.sy + 1.5 * z);
    ctx.stroke();

    ctx.strokeStyle = corniceColor;
    ctx.lineWidth = Math.max(1.1, 1.9 * z);
    ctx.beginPath();
    ctx.moveTo(tLeft.sx, tLeft.sy);
    ctx.lineTo(tBottom.sx, tBottom.sy);
    ctx.lineTo(tRight.sx, tRight.sy);
    ctx.stroke();
  }

  return {
    base: { top: bTop, right: bRight, bottom: bBottom, left: bLeft },
    top: { top: tTop, right: tRight, bottom: tBottom, left: tLeft },
  };
}

/**
 * Toit à 4 pentes en tuiles terre cuite cannelées avec ombre sous avant-toit & faîtage.
 */
export function drawTerracottaRoof(ctx, gx, gy, w, h, baseZ, roofH, cam, opts = {}) {
  const z = cam.zoom;
  const {
    overhang = 0.08,
    goldTrim = false,
    colorLight = '#e88652',
    colorBase = '#ca623a',
    colorDark = '#923a1e',
    lineColor = '#7d2f17',
    ridgeColor = goldTrim ? PALETTE.goldLight : '#f2d4b4',
    acroteria = goldTrim,
  } = opts;

  const d = getFootprintDiamond(
    gx - overhang,
    gy - overhang,
    w + overhang * 2,
    h + overhang * 2,
    cam
  );
  const lift = baseZ * z;
  const ridgeLift = (baseZ + roofH) * z;

  const eTop = { sx: d.top.sx, sy: d.top.sy - lift };
  const eRight = { sx: d.right.sx, sy: d.right.sy - lift };
  const eBottom = { sx: d.bottom.sx, sy: d.bottom.sy - lift };
  const eLeft = { sx: d.left.sx, sy: d.left.sy - lift };

  // Ombre portée sous l'avant-toit
  ctx.strokeStyle = 'rgba(46, 30, 18, 0.34)';
  ctx.lineWidth = Math.max(1.2, 2.4 * z);
  ctx.beginPath();
  ctx.moveTo(eLeft.sx, eLeft.sy + 1.6 * z);
  ctx.lineTo(eBottom.sx, eBottom.sy + 1.6 * z);
  ctx.lineTo(eRight.sx, eRight.sy + 1.6 * z);
  ctx.stroke();

  const center = gridToScreen(gx + w * 0.5 - 0.5, gy + h * 0.5 - 0.5, cam);
  const ridgeSpan = Math.max(0.14, Math.min(0.28, w * 0.14));
  const r1 = {
    sx: center.sx - ridgeSpan * (TILE_W * 0.5) * z,
    sy: center.sy - ridgeSpan * (TILE_H * 0.5) * z - ridgeLift,
  };
  const r2 = {
    sx: center.sx + ridgeSpan * (TILE_W * 0.5) * z,
    sy: center.sy + ridgeSpan * (TILE_H * 0.5) * z - ridgeLift,
  };

  // Versant Nord-Ouest (le plus éclairé)
  ctx.fillStyle = colorLight;
  ctx.beginPath();
  ctx.moveTo(eTop.sx, eTop.sy);
  ctx.lineTo(eLeft.sx, eLeft.sy);
  ctx.lineTo(r1.sx, r1.sy);
  ctx.closePath();
  ctx.fill();

  // Versant Sud-Ouest (lumière chaude)
  ctx.fillStyle = colorBase;
  ctx.beginPath();
  ctx.moveTo(eLeft.sx, eLeft.sy);
  ctx.lineTo(eBottom.sx, eBottom.sy);
  ctx.lineTo(r2.sx, r2.sy);
  ctx.lineTo(r1.sx, r1.sy);
  ctx.closePath();
  ctx.fill();

  // Versant Sud-Est (ombré)
  ctx.fillStyle = colorDark;
  ctx.beginPath();
  ctx.moveTo(eBottom.sx, eBottom.sy);
  ctx.lineTo(eRight.sx, eRight.sy);
  ctx.lineTo(r2.sx, r2.sy);
  ctx.closePath();
  ctx.fill();

  // Versant Nord-Est
  ctx.fillStyle = colorBase;
  ctx.beginPath();
  ctx.moveTo(eTop.sx, eTop.sy);
  ctx.lineTo(r1.sx, r1.sy);
  ctx.lineTo(r2.sx, r2.sy);
  ctx.lineTo(eRight.sx, eRight.sy);
  ctx.closePath();
  ctx.fill();

  // Stries de tuiles canal & rangs horizontaux de tuiles (LOD z >= 0.50)
  if (z >= 0.5) {
    ctx.strokeStyle = lineColor;
    ctx.lineWidth = Math.max(0.55, 0.8 * z);
    const tileCols = Math.max(3, Math.min(8, Math.round((w + h) * 1.4)));
    for (let i = 1; i < tileCols; i++) {
      const t = i / tileCols;
      const bx = eLeft.sx + (eBottom.sx - eLeft.sx) * t;
      const by = eLeft.sy + (eBottom.sy - eLeft.sy) * t;
      const tx = r1.sx + (r2.sx - r1.sx) * t;
      const ty = r1.sy + (r2.sy - r1.sy) * t;
      ctx.beginPath();
      ctx.moveTo(bx, by);
      ctx.lineTo(tx, ty);
      ctx.stroke();
    }
    // Stries sur versant NE
    for (let i = 1; i < Math.max(3, tileCols - 1); i++) {
      const t = i / Math.max(3, tileCols - 1);
      const bx = eTop.sx + (eRight.sx - eTop.sx) * t;
      const by = eTop.sy + (eRight.sy - eTop.sy) * t;
      const tx = r1.sx + (r2.sx - r1.sx) * t;
      const ty = r1.sy + (r2.sy - r1.sy) * t;
      ctx.beginPath();
      ctx.moveTo(bx, by);
      ctx.lineTo(tx, ty);
      ctx.stroke();
    }
    // Reflet horizontal de recouvrement de tuiles en zoom proche
    if (z >= 0.78) {
      ctx.strokeStyle = 'rgba(255, 222, 188, 0.28)';
      ctx.lineWidth = Math.max(0.45, 0.7 * z);
      for (const f of [0.35, 0.68]) {
        const lx = eLeft.sx + (r1.sx - eLeft.sx) * f;
        const ly = eLeft.sy + (r1.sy - eLeft.sy) * f;
        const rx = eBottom.sx + (r2.sx - eBottom.sx) * f;
        const ry = eBottom.sy + (r2.sy - eBottom.sy) * f;
        ctx.beginPath();
        ctx.moveTo(lx, ly);
        ctx.lineTo(rx, ry);
        ctx.stroke();
      }
    }
  }

  // Faîtage lumineux
  ctx.strokeStyle = ridgeColor;
  ctx.lineWidth = Math.max(1.1, (goldTrim ? 2.2 : 1.5) * z);
  ctx.beginPath();
  ctx.moveTo(r1.sx, r1.sy);
  ctx.lineTo(r2.sx, r2.sy);
  ctx.stroke();

  if (goldTrim) {
    ctx.strokeStyle = PALETTE.goldBase;
    ctx.lineWidth = Math.max(0.9, 1.5 * z);
    ctx.beginPath();
    ctx.moveTo(eLeft.sx, eLeft.sy);
    ctx.lineTo(eBottom.sx, eBottom.sy);
    ctx.lineTo(eRight.sx, eRight.sy);
    ctx.stroke();
  }

  if (acroteria && z >= 0.5) {
    ctx.fillStyle = PALETTE.goldLight;
    const pts = [
      [r1.sx, r1.sy - 1.5 * z, 2.2 * z],
      [r2.sx, r2.sy - 1.5 * z, 2.2 * z],
      [eBottom.sx, eBottom.sy - 1.2 * z, 1.6 * z],
    ];
    for (const [ax, ay, ar] of pts) {
      ctx.beginPath();
      ctx.arc(ax, ay, ar, 0, Math.PI * 2);
      ctx.fill();
    }
  }
}

/**
 * Toit grec à 2 pentes + vrai fronton triangulaire sculpté (temples, villas, collège, percepteur).
 */
export function drawGabledRoof(ctx, gx, gy, w, h, baseZ, roofH, cam, opts = {}) {
  const z = cam.zoom;
  const {
    overhang = 0.08,
    colorLight = '#e88652',
    colorBase = '#ca623a',
    colorDark = '#923a1e',
    lineColor = '#7d2f17',
    tympanumColor = '#1e5c8a',
    pedimentFrame = '#f7f2e6',
    goldTrim = false,
    acroteria = true,
  } = opts;

  const d = getFootprintDiamond(
    gx - overhang,
    gy - overhang,
    w + overhang * 2,
    h + overhang * 2,
    cam
  );
  const lift = baseZ * z;
  const apexLift = (baseZ + roofH) * z;

  const eTop = { sx: d.top.sx, sy: d.top.sy - lift };
  const eRight = { sx: d.right.sx, sy: d.right.sy - lift };
  const eBottom = { sx: d.bottom.sx, sy: d.bottom.sy - lift };
  const eLeft = { sx: d.left.sx, sy: d.left.sy - lift };

  // Faîtage du pignon arrière (entre top & left) vers le pignon avant (entre bottom & right)
  const backMid = {
    sx: (eTop.sx + eLeft.sx) * 0.5,
    sy: (eTop.sy + eLeft.sy) * 0.5 - (apexLift - lift),
  };
  const frontMid = {
    sx: (eBottom.sx + eRight.sx) * 0.5,
    sy: (eBottom.sy + eRight.sy) * 0.5 - (apexLift - lift),
  };

  // Ombre sous avant-toit
  ctx.strokeStyle = 'rgba(40, 28, 18, 0.34)';
  ctx.lineWidth = Math.max(1.2, 2.3 * z);
  ctx.beginPath();
  ctx.moveTo(eLeft.sx, eLeft.sy + 1.5 * z);
  ctx.lineTo(eBottom.sx, eBottom.sy + 1.5 * z);
  ctx.lineTo(eRight.sx, eRight.sy + 1.5 * z);
  ctx.stroke();

  // Versant Nord-Est (arrière haut)
  ctx.fillStyle = colorLight;
  ctx.beginPath();
  ctx.moveTo(eTop.sx, eTop.sy);
  ctx.lineTo(eRight.sx, eRight.sy);
  ctx.lineTo(frontMid.sx, frontMid.sy);
  ctx.lineTo(backMid.sx, backMid.sy);
  ctx.closePath();
  ctx.fill();

  // Versant Sud-Ouest (avant gauche ensoleillé)
  ctx.fillStyle = colorBase;
  ctx.beginPath();
  ctx.moveTo(eLeft.sx, eLeft.sy);
  ctx.lineTo(eBottom.sx, eBottom.sy);
  ctx.lineTo(frontMid.sx, frontMid.sy);
  ctx.lineTo(backMid.sx, backMid.sy);
  ctx.closePath();
  ctx.fill();

  // Stries de tuiles canal sur les deux rampants (LOD z >= 0.50)
  if (z >= 0.5) {
    ctx.strokeStyle = lineColor;
    ctx.lineWidth = Math.max(0.55, 0.8 * z);
    const cols = Math.max(4, Math.min(10, Math.round(w * 2.4)));
    for (let i = 1; i < cols; i++) {
      const t = i / cols;
      const b1x = eLeft.sx + (eBottom.sx - eLeft.sx) * t;
      const b1y = eLeft.sy + (eBottom.sy - eLeft.sy) * t;
      const r1x = backMid.sx + (frontMid.sx - backMid.sx) * t;
      const r1y = backMid.sy + (frontMid.sy - backMid.sy) * t;
      ctx.beginPath();
      ctx.moveTo(b1x, b1y);
      ctx.lineTo(r1x, r1y);
      ctx.stroke();

      const b2x = eTop.sx + (eRight.sx - eTop.sx) * t;
      const b2y = eTop.sy + (eRight.sy - eTop.sy) * t;
      ctx.beginPath();
      ctx.moveTo(b2x, b2y);
      ctx.lineTo(r1x, r1y);
      ctx.stroke();
    }
  }

  // Fronton triangulaire avant (face SE : eBottom -> eRight -> frontMid)
  ctx.fillStyle = pedimentFrame;
  ctx.beginPath();
  ctx.moveTo(eBottom.sx, eBottom.sy);
  ctx.lineTo(eRight.sx, eRight.sy);
  ctx.lineTo(frontMid.sx, frontMid.sy);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = 'rgba(72, 62, 48, 0.35)';
  ctx.lineWidth = Math.max(0.7, 1.0 * z);
  ctx.stroke();

  // Tympan sculpté encastré
  const inset = 0.18;
  const cx = (eBottom.sx + eRight.sx + frontMid.sx) / 3;
  const cy = (eBottom.sy + eRight.sy + frontMid.sy) / 3;
  const inPt = (p) => ({ sx: p.sx + (cx - p.sx) * inset, sy: p.sy + (cy - p.sy) * inset });
  const tB = inPt(eBottom);
  const tR = inPt(eRight);
  const tA = inPt(frontMid);

  ctx.fillStyle = tympanumColor;
  ctx.beginPath();
  ctx.moveTo(tB.sx, tB.sy);
  ctx.lineTo(tR.sx, tR.sy);
  ctx.lineTo(tA.sx, tA.sy);
  ctx.closePath();
  ctx.fill();

  // Emblème doré au cœur du fronton
  if (z >= 0.55) {
    ctx.fillStyle = PALETTE.goldLight;
    ctx.beginPath();
    ctx.arc(cx, cy + 0.5 * z, Math.max(1.5, 2.3 * z), 0, Math.PI * 2);
    ctx.fill();
  }

  // Faîtage & corniches rampantes dorées ou crème
  ctx.strokeStyle = goldTrim ? PALETTE.goldLight : '#f2dfbf';
  ctx.lineWidth = Math.max(1.2, (goldTrim ? 2.2 : 1.6) * z);
  ctx.beginPath();
  ctx.moveTo(backMid.sx, backMid.sy);
  ctx.lineTo(frontMid.sx, frontMid.sy);
  ctx.stroke();

  if (goldTrim) {
    ctx.strokeStyle = PALETTE.goldBase;
    ctx.lineWidth = Math.max(1.0, 1.6 * z);
    ctx.beginPath();
    ctx.moveTo(eBottom.sx, eBottom.sy);
    ctx.lineTo(frontMid.sx, frontMid.sy);
    ctx.lineTo(eRight.sx, eRight.sy);
    ctx.stroke();
  }

  if (acroteria && z >= 0.5) {
    ctx.fillStyle = goldTrim ? PALETTE.goldLight : PALETTE.terracottaLight;
    const pts = [
      [frontMid.sx, frontMid.sy - 2.2 * z, 2.4 * z],
      [backMid.sx, backMid.sy - 1.8 * z, 2.0 * z],
      [eBottom.sx, eBottom.sy - 1.2 * z, 1.6 * z],
      [eRight.sx, eRight.sy - 1.2 * z, 1.6 * z],
    ];
    for (const [ax, ay, ar] of pts) {
      ctx.beginPath();
      ctx.arc(ax, ay, ar, 0, Math.PI * 2);
      ctx.fill();
    }
  }
}

/**
 * Colonne dorique cannelée avec base, entasis, chapiteau (échine + abaque) et ombre portée.
 */
export function drawDoricColumn(ctx, sx, sy, heightPx, radiusPx, z, opts = {}) {
  const { color = 'marble', shadow = true } = opts;
  const h = heightPx * z;
  const r = Math.max(1.15, radiusPx * z);

  const palettes = {
    marble: { light: '#faf6ee', shade: '#d4ccbd', cap: '#ffffff', base: '#beb5a4', flute: 'rgba(130, 122, 108, 0.35)' },
    stone: { light: '#efe7d6', shade: '#c7bba3', cap: '#f8f2e4', base: '#a89c86', flute: 'rgba(110, 98, 80, 0.35)' },
    cretan: { light: '#c95c3a', shade: '#923a20', cap: '#e6b85c', base: '#d9ccb2', flute: 'rgba(66, 22, 12, 0.3)' },
    wood: { light: '#9e6b3d', shade: '#6f4623', cap: '#b5814e', base: '#5a381b', flute: 'rgba(54, 30, 14, 0.3)' },
  };
  const pal = palettes[color] || palettes.marble;

  if (shadow) {
    ctx.fillStyle = 'rgba(30, 38, 24, 0.22)';
    ctx.beginPath();
    ctx.ellipse(sx + r * 1.4, sy + r * 0.4, r * 1.8, r * 0.75, 0.15, 0, Math.PI * 2);
    ctx.fill();
  }

  // Base
  ctx.fillStyle = pal.base;
  ctx.fillRect(sx - r * 1.35, sy - r * 0.65, r * 2.7, r * 0.75);

  // Fût légèrement galbé (entasis) : gauche lumineux, droite ombrée
  const rTop = r * 0.86;
  ctx.fillStyle = pal.light;
  ctx.beginPath();
  ctx.moveTo(sx - r, sy - r * 0.55);
  ctx.lineTo(sx - rTop, sy - h);
  ctx.lineTo(sx + rTop, sy - h);
  ctx.lineTo(sx + r, sy - r * 0.55);
  ctx.closePath();
  ctx.fill();

  ctx.fillStyle = pal.shade;
  ctx.beginPath();
  ctx.moveTo(sx, sy - r * 0.55);
  ctx.lineTo(sx, sy - h);
  ctx.lineTo(sx + rTop, sy - h);
  ctx.lineTo(sx + r, sy - r * 0.55);
  ctx.closePath();
  ctx.fill();

  // Cannelures fines (LOD z >= 0.65)
  if (z >= 0.65 && r >= 1.5) {
    ctx.strokeStyle = pal.flute;
    ctx.lineWidth = Math.max(0.45, 0.55 * z);
    ctx.beginPath();
    ctx.moveTo(sx - r * 0.45, sy - r * 0.6);
    ctx.lineTo(sx - rTop * 0.45, sy - h + r * 0.2);
    ctx.moveTo(sx + r * 0.4, sy - r * 0.6);
    ctx.lineTo(sx + rTop * 0.4, sy - h + r * 0.2);
    ctx.stroke();
  }

  // Chapiteau dorique (échine + abaque)
  ctx.fillStyle = pal.shade;
  ctx.fillRect(sx - r * 1.18, sy - h - r * 0.32, r * 2.36, r * 0.45);
  ctx.fillStyle = pal.cap;
  ctx.fillRect(sx - r * 1.48, sy - h - r * 0.82, r * 2.96, r * 0.6);
}

/**
 * Porte cintrée, fenêtre à volets bleu égéen ou arche projetée en vraie perspective isométrique
 * sur la face gauche ('left', SW) ou droite ('right', SE) d'un bâtiment.
 */
export function drawWindowDoor(ctx, b, face, posAlong, baseZ, wRatio, hPx, cam, kind = 'door') {
  const z = cam.zoom;
  if (z < 0.45 && kind !== 'door' && kind !== 'arch') return;

  const d = getFootprintDiamond(b.gx, b.gy, b.w, b.h, cam);
  const pA = face === 'left' ? d.left : d.bottom;
  const pB = face === 'left' ? d.bottom : d.right;

  const t0 = Math.max(0.05, posAlong - wRatio * 0.5);
  const t1 = Math.min(0.95, posAlong + wRatio * 0.5);

  const b0 = { sx: pA.sx + (pB.sx - pA.sx) * t0, sy: pA.sy + (pB.sy - pA.sy) * t0 - baseZ * z };
  const b1 = { sx: pA.sx + (pB.sx - pA.sx) * t1, sy: pA.sy + (pB.sy - pA.sy) * t1 - baseZ * z };
  const hLift = hPx * z;
  const u0 = { sx: b0.sx, sy: b0.sy - hLift };
  const u1 = { sx: b1.sx, sy: b1.sy - hLift };

  if (kind === 'arch') {
    const midTop = { sx: (u0.sx + u1.sx) * 0.5, sy: (u0.sy + u1.sy) * 0.5 - hLift * 0.28 };
    ctx.fillStyle = 'rgba(42, 34, 26, 0.72)';
    ctx.beginPath();
    ctx.moveTo(b0.sx, b0.sy);
    ctx.lineTo(u0.sx, u0.sy + hLift * 0.25);
    ctx.quadraticCurveTo(midTop.sx, midTop.sy, u1.sx, u1.sy + hLift * 0.25);
    ctx.lineTo(b1.sx, b1.sy);
    ctx.closePath();
    ctx.fill();
    return;
  }

  // Cadre principal
  const fillCol =
    kind === 'window_blue'
      ? '#21699a'
      : kind === 'window_wood'
        ? '#6a4425'
        : kind === 'door_bronze'
          ? '#6f4b23'
          : '#5c3a1e';
  ctx.fillStyle = fillCol;
  ctx.beginPath();
  ctx.moveTo(b0.sx, b0.sy);
  ctx.lineTo(u0.sx, u0.sy);
  ctx.lineTo(u1.sx, u1.sy);
  ctx.lineTo(b1.sx, b1.sy);
  ctx.closePath();
  ctx.fill();

  // Linteau clair en pierre/marbre
  ctx.strokeStyle = kind === 'window_blue' ? '#58a8da' : '#e6dbc4';
  ctx.lineWidth = Math.max(0.7, 1.1 * z);
  ctx.beginPath();
  ctx.moveTo(u0.sx, u0.sy);
  ctx.lineTo(u1.sx, u1.sy);
  ctx.stroke();

  // Volets ou division centrale en zoom proche
  if (z >= 0.65) {
    const mx = (b0.sx + b1.sx) * 0.5;
    const myB = (b0.sy + b1.sy) * 0.5;
    const myU = (u0.sy + u1.sy) * 0.5;
    ctx.strokeStyle = kind === 'window_blue' ? '#b7e2fa' : 'rgba(224, 194, 146, 0.55)';
    ctx.lineWidth = Math.max(0.5, 0.75 * z);
    ctx.beginPath();
    ctx.moveTo(mx, myB);
    ctx.lineTo(mx, myU);
    ctx.stroke();
  }
}

/**
 * Cour dallée méditerranéenne (pierre chaude, marbre, mosaïque bleue & or, piste sable, terre).
 */
export function drawCourtyard(ctx, gx, gy, w, h, baseZ, cam, style = 'stone') {
  const z = cam.zoom;
  const d = getFootprintDiamond(gx, gy, w, h, cam);
  const lift = baseZ * z;
  const liftPt = (p) => ({ sx: p.sx, sy: p.sy - lift });
  const top = liftPt(d.top);
  const right = liftPt(d.right);
  const bottom = liftPt(d.bottom);
  const left = liftPt(d.left);

  const bgMap = {
    stone: '#e4dac4',
    marble: '#eee7d6',
    mosaic: '#e8dfcc',
    sand: '#e5c686',
    earth: '#c7b082',
  };
  ctx.fillStyle = bgMap[style] || bgMap.stone;
  diamondPath(ctx, top, right, bottom, left);
  ctx.fill();

  // Travertin ensoleillé & variation chaude de dalles (zéro béton gris terne)
  if ((style === 'stone' || style === 'marble') && z >= 0.48) {
    const inner = getFootprintDiamond(gx + w * 0.14, gy + h * 0.14, w * 0.72, h * 0.72, cam);
    ctx.fillStyle = style === 'marble' ? 'rgba(255, 251, 240, 0.44)' : 'rgba(244, 236, 216, 0.44)';
    diamondPath(ctx, liftPt(inner.top), liftPt(inner.right), liftPt(inner.bottom), liftPt(inner.left));
    ctx.fill();
  }

  ctx.strokeStyle = style === 'marble' ? 'rgba(148, 138, 118, 0.42)' : 'rgba(116, 102, 78, 0.34)';
  ctx.lineWidth = Math.max(0.6, 0.9 * z);
  diamondPath(ctx, top, right, bottom, left);
  ctx.stroke();

  if (style === 'mosaic') {
    const inner = getFootprintDiamond(gx + w * 0.22, gy + h * 0.22, w * 0.56, h * 0.56, cam);
    ctx.fillStyle = '#246b9a';
    diamondPath(ctx, liftPt(inner.top), liftPt(inner.right), liftPt(inner.bottom), liftPt(inner.left));
    ctx.fill();
    ctx.strokeStyle = PALETTE.goldBase;
    ctx.lineWidth = Math.max(0.8, 1.3 * z);
    ctx.stroke();
  } else if ((style === 'stone' || style === 'marble') && z >= 0.5) {
    // Appareil de dalles travertin & joints croisés fins
    const div = Math.max(2, Math.min(5, Math.round(Math.max(w, h) * 1.6)));
    ctx.strokeStyle = style === 'marble' ? 'rgba(154, 144, 124, 0.30)' : 'rgba(122, 108, 84, 0.30)';
    ctx.lineWidth = Math.max(0.5, 0.72 * z);
    ctx.beginPath();
    for (let i = 1; i < div; i++) {
      const f = i / div;
      ctx.moveTo(top.sx + (left.sx - top.sx) * f, top.sy + (left.sy - top.sy) * f);
      ctx.lineTo(right.sx + (bottom.sx - right.sx) * f, right.sy + (bottom.sy - right.sy) * f);
      ctx.moveTo(top.sx + (right.sx - top.sx) * f, top.sy + (right.sy - top.sy) * f);
      ctx.lineTo(left.sx + (bottom.sx - left.sx) * f, left.sy + (bottom.sy - left.sy) * f);
    }
    ctx.stroke();

    // Ombre intérieure portée par les murs NW/NE sur la cour dallée
    const shF = 0.22;
    const pL = { sx: left.sx + (right.sx - left.sx) * shF * 0.5, sy: left.sy + (right.sy - left.sy) * shF * 0.5 };
    const pT = { sx: top.sx + (bottom.sx - top.sx) * shF, sy: top.sy + (bottom.sy - top.sy) * shF };
    const pR = { sx: right.sx + (left.sx - right.sx) * shF * 0.5, sy: right.sy + (left.sy - right.sy) * shF * 0.5 };
    ctx.fillStyle = 'rgba(26, 40, 56, 0.12)';
    ctx.beginPath();
    ctx.moveTo(left.sx, left.sy);
    ctx.lineTo(top.sx, top.sy);
    ctx.lineTo(right.sx, right.sy);
    ctx.lineTo(pR.sx, pR.sy);
    ctx.lineTo(pT.sx, pT.sy);
    ctx.lineTo(pL.sx, pL.sy);
    ctx.closePath();
    ctx.fill();
  }
}

/**
 * Amphore grecque galbée en terre cuite avec anses & reflet.
 */
export function drawAmphora(ctx, sx, sy, z, color = '#c4633c') {
  if (z < 0.45) return;
  ctx.fillStyle = 'rgba(34, 42, 26, 0.2)';
  ctx.beginPath();
  ctx.ellipse(sx + 1.1 * z, sy + 0.5 * z, 2.2 * z, 1.0 * z, 0, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.ellipse(sx, sy - 2.6 * z, 2.0 * z, 2.8 * z, 0, 0, Math.PI * 2);
  ctx.fill();

  // Col
  ctx.fillRect(sx - 0.85 * z, sy - 6.0 * z, 1.7 * z, 1.5 * z);
  // Reflet
  ctx.fillStyle = 'rgba(255, 232, 198, 0.55)';
  ctx.beginPath();
  ctx.ellipse(sx - 0.7 * z, sy - 3.0 * z, 0.6 * z, 1.3 * z, -0.2, 0, Math.PI * 2);
  ctx.fill();
}

/**
 * Brasero en bronze doré avec flamme vacillante animée.
 */
export function drawBrazier(ctx, sx, sy, z, animTime, seed = 0) {
  const flicker = Math.sin(animTime * 8.5 + seed * 1.9);

  // Pied trépied & vasque en bronze
  ctx.fillStyle = '#5e4422';
  ctx.fillRect(sx - 1.2 * z, sy - 4.2 * z, 2.4 * z, 4.2 * z);
  ctx.fillStyle = PALETTE.goldDark;
  ctx.beginPath();
  ctx.ellipse(sx, sy - 4.8 * z, 3.2 * z, 1.5 * z, 0, 0, Math.PI * 2);
  ctx.fill();

  // Halo lumineux
  ctx.fillStyle = `rgba(255, 196, 78, ${(0.24 + 0.08 * flicker).toFixed(2)})`;
  ctx.beginPath();
  ctx.arc(sx, sy - 7.8 * z, (5.2 + 0.8 * flicker) * z, 0, Math.PI * 2);
  ctx.fill();

  // Flamme extérieure
  ctx.fillStyle = '#f07b28';
  ctx.beginPath();
  ctx.moveTo(sx - 2.0 * z, sy - 5.2 * z);
  ctx.quadraticCurveTo(sx + flicker * 0.9 * z, sy - (10.5 + flicker * 1.1) * z, sx + 2.0 * z, sy - 5.2 * z);
  ctx.closePath();
  ctx.fill();

  // Cœur jaune lumineux
  ctx.fillStyle = '#fff099';
  ctx.beginPath();
  ctx.moveTo(sx - 1.0 * z, sy - 5.4 * z);
  ctx.quadraticCurveTo(sx + flicker * 0.5 * z, sy - (8.4 + flicker * 0.7) * z, sx + 1.0 * z, sy - 5.4 * z);
  ctx.closePath();
  ctx.fill();
}
