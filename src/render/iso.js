import { TILE_H, TILE_W } from '../data/constants.js';

export const HALF_W = TILE_W / 2;
export const HALF_H = TILE_H / 2;

/**
 * Convertit des coordonnées grille (gx, gy) — correspondant au centre de la tuile (gx, gy) —
 * en coordonnées monde isométriques non-zoomées.
 */
export function gridToWorld(gx, gy) {
  return {
    wx: (gx - gy) * HALF_W,
    wy: (gx + gy) * HALF_H,
  };
}

/**
 * Convertit des coordonnées monde isométriques en coordonnées écran pixels
 * en tenant compte de la caméra { x, y, zoom, viewW, viewH }.
 */
export function worldIsoToScreen(wx, wy, cam) {
  const zoom = cam.zoom || 1;
  const cx = (cam.viewW || 0) * 0.5;
  const cy = (cam.viewH || 0) * 0.5;
  return {
    sx: (wx - (cam.x || 0)) * zoom + cx,
    sy: (wy - (cam.y || 0)) * zoom + cy,
  };
}

/**
 * Projette le centre de la tuile (gx, gy) vers l'écran.
 */
export function gridToScreen(gx, gy, cam) {
  const { wx, wy } = gridToWorld(gx, gy);
  return worldIsoToScreen(wx, wy, cam);
}

/**
 * Projette des coordonnées continues de promeneur (wx, wy) où (gx + 0.5, gy + 0.5)
 * correspond au centre de la tuile (gx, gy).
 */
export function entityPosToScreen(entityX, entityY, cam) {
  return gridToScreen(entityX - 0.5, entityY - 0.5, cam);
}

/**
 * Convertit des coordonnées écran (sx, sy) en coordonnées grille entières { gx, gy }.
 * Garantie exacte : screenToGrid(gridToScreen(gx, gy, cam), cam) === { gx, gy }.
 */
export function screenToGrid(sx, sy, cam) {
  const zoom = cam.zoom || 1;
  const cx = (cam.viewW || 0) * 0.5;
  const cy = (cam.viewH || 0) * 0.5;
  const wx = (sx - cx) / zoom + (cam.x || 0);
  const wy = (sy - cy) / zoom + (cam.y || 0);

  const fx = (wx / HALF_W + wy / HALF_H) * 0.5;
  const fy = (wy / HALF_H - wx / HALF_W) * 0.5;

  return {
    gx: Math.floor(fx + 0.5),
    gy: Math.floor(fy + 0.5),
  };
}

export function screenToWorldIso(sx, sy, cam) {
  const zoom = cam.zoom || 1;
  const cx = (cam.viewW || 0) * 0.5;
  const cy = (cam.viewH || 0) * 0.5;
  return {
    wx: (sx - cx) / zoom + (cam.x || 0),
    wy: (sy - cy) / zoom + (cam.y || 0),
  };
}

/**
 * Retourne les 4 sommets écran du losange d'une empreinte (gx, gy, w, h).
 * Sommets dans l'ordre : Haut (N), Droite (E), Bas (S), Gauche (W).
 */
export function getFootprintDiamond(gx, gy, w, h, cam) {
  const top = gridToScreen(gx - 0.5, gy - 0.5, cam);
  const right = gridToScreen(gx + w - 0.5, gy - 0.5, cam);
  const bottom = gridToScreen(gx + w - 0.5, gy + h - 0.5, cam);
  const left = gridToScreen(gx - 0.5, gy + h - 0.5, cam);
  return { top, right, bottom, left };
}

/**
 * D2 : Frustum culling analytique isométrique exact.
 * Retourne les bornes strictes en (sum = gx + gy, diff = gx - gy) et (gx, gy)
 * couvrant le viewport écran avec une marge minimale pour les reliefs et arbres.
 */
export function getVisibleTileBounds(sim, cam, padTiles = 2) {
  const zoom = cam.zoom || 1;
  const viewW = cam.viewW || 1280;
  const viewH = cam.viewH || 720;
  const cx = viewW * 0.5;
  const cy = viewH * 0.5;

  const minWx = -cx / zoom + (cam.x || 0);
  const maxWx = (viewW - cx) / zoom + (cam.x || 0);
  const minWy = -cy / zoom + (cam.y || 0);
  const maxWy = (viewH - cy) / zoom + (cam.y || 0);

  const padH = Math.max(1.2, padTiles * 0.75);
  const minDiff = minWx / HALF_W - padH;
  const maxDiff = maxWx / HALF_W + padH;

  const maxSumLimit = sim.width - 1 + (sim.height - 1);
  const minSum = Math.max(0, Math.ceil(minWy / HALF_H) - 1);
  const maxSum = Math.min(maxSumLimit, Math.floor(maxWy / HALF_H) + padTiles);

  const cTL = screenToGrid(0, 0, cam);
  const cTR = screenToGrid(viewW, 0, cam);
  const cBR = screenToGrid(viewW, viewH, cam);
  const cBL = screenToGrid(0, viewH, cam);

  const minGx = Math.max(0, Math.min(cTL.gx, cTR.gx, cBR.gx, cBL.gx) - padTiles);
  const maxGx = Math.min(sim.width - 1, Math.max(cTL.gx, cTR.gx, cBR.gx, cBL.gx) + padTiles);
  const minGy = Math.max(0, Math.min(cTL.gy, cTR.gy, cBR.gy, cBL.gy) - padTiles);
  const maxGy = Math.min(sim.height - 1, Math.max(cTL.gy, cTR.gy, cBR.gy, cBL.gy) + padTiles);

  return { minGx, maxGx, minGy, maxGy, minSum, maxSum, minDiff, maxDiff };
}

