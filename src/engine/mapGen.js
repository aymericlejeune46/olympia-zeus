import { DEFAULT_SEED, MAP_HEIGHT, MAP_WIDTH, TERRAIN } from '../data/constants.js';
import { RNG } from './rng.js';

function smoothNoise2D(x, y, seed) {
  const xi = Math.floor(x);
  const yi = Math.floor(y);
  const xf = x - xi;
  const yf = y - yi;

  const hash = (ix, iy) => {
    let h = Math.imul(ix, 374761393) + Math.imul(iy, 668265263) + Math.imul(seed, 1442695041);
    h = (h ^ (h >>> 13)) * 1274126177;
    return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
  };

  const u = xf * xf * (3 - 2 * xf);
  const v = yf * yf * (3 - 2 * yf);

  const a = hash(xi, yi);
  const b = hash(xi + 1, yi);
  const c = hash(xi, yi + 1);
  const d = hash(xi + 1, yi + 1);

  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}

function fbm2D(x, y, seed) {
  const n1 = smoothNoise2D(x, y, seed);
  const n2 = smoothNoise2D(x * 2.03 + 17.3, y * 2.03 + 11.7, seed + 13);
  const n3 = smoothNoise2D(x * 4.11 + 31.1, y * 4.11 + 23.9, seed + 29);
  return n1 * 0.58 + n2 * 0.29 + n3 * 0.13;
}

function isWaterTerrain(t) {
  return t === TERRAIN.WATER || t === TERRAIN.COAST;
}

function isRockTerrain(t) {
  return t === TERRAIN.ROCK || t === TERRAIN.MARBLE;
}

export function generateMap(seed = DEFAULT_SEED, width = MAP_WIDTH, height = MAP_HEIGHT) {
  const rng = new RNG(seed);
  const total = width * height;
  const tiles = new Array(total);

  const scaleX = width / 80;
  const scaleY = height / 80;
  const invScaleX = 80 / width;
  const invScaleY = 80 / height;

  const entryGy = Math.max(0, Math.min(height - 1, Math.round(36 * scaleY)));
  const focusGx = Math.max(0, Math.min(width - 1, Math.round(14 * scaleX)));
  const roadEndGx = Math.max(1, Math.min(width - 1, Math.round(8 * scaleX)));

  const entryTile = { gx: 0, gy: entryGy };
  const startFocusTile = { gx: focusGx, gy: entryGy };
  const initialRoads = [];
  for (let gx = 0; gx <= roadEndGx; gx++) {
    initialRoads.push({ gx, gy: entryGy });
  }

  // Pass 1 : Géographie hellénique dynamique (baie égéenne, péninsule, îlots, vallée fertile, 3 massifs)
  for (let gy = 0; gy < height; gy++) {
    const ny = gy * invScaleY;
    for (let gx = 0; gx < width; gx++) {
      const nx = gx * invScaleX;
      const idx = gy * width + gx;
      const macroNoise = fbm2D(nx * 0.055, ny * 0.055, seed);
      const midNoise = smoothNoise2D(nx * 0.12 + 9.2, ny * 0.12 + 4.7, seed + 7);
      const fineNoise = smoothNoise2D(nx * 0.24 + 27.1, ny * 0.24 + 19.3, seed + 19);
      const noise = macroNoise * 0.62 + midNoise * 0.26 + fineNoise * 0.12;

      // Teinte douce à grande échelle pour éviter tout aspect damier
      const tint = Math.max(
        0,
        Math.min(1, smoothNoise2D(nx * 0.07 + 3.1, ny * 0.07 + 8.4, seed + 41) * 0.72 + midNoise * 0.28)
      );

      // 1. Grande baie de la Mer Égée (Sud & Sud-Est)
      const baseCoast =
        65.5 -
        Math.sin(nx * 0.095 + 0.4) * 4.2 -
        Math.max(0, nx - 52) * 0.62 +
        (macroNoise - 0.5) * 6.5;

      // Grande baie navigable au centre-sud
      const bayDist = Math.hypot((nx - 35) / 14.5, (ny - 66.5) / 8.8);
      // Crique portuaire naturelle à l'est de la péninsule
      const harborDist = Math.hypot((nx - 62) / 6.8, (ny - 55.5) / 6.2);
      // Bordure maritime Est-Sud-Est
      const eastSea = nx >= 71 + (macroNoise - 0.5) * 4.2 && ny >= 44 + (midNoise - 0.5) * 3.5;

      let isWater = ny >= baseCoast || bayDist < 1.0 || harborDist < 1.0 || eastSea;

      // Péninsule panoramique s'avançant dans la mer (Sud-Est, idéale pour sanctuaire / quartier noble)
      const penDist = Math.hypot((nx - 50.5) / 7.2, (ny - 60.5) / 7.8);
      if (penDist + (midNoise - 0.5) * 0.32 < 1.0) {
        isWater = false;
      }

      // 3 îlots méditerranéens au large
      const islet1 = Math.hypot((nx - 28) / 3.4, (ny - 73.5) / 2.9) + (fineNoise - 0.5) * 0.28;
      const islet2 = Math.hypot((nx - 60.5) / 3.8, (ny - 72.5) / 3.2) + (fineNoise - 0.5) * 0.28;
      const islet3 = Math.hypot((nx - 74) / 2.8, (ny - 62) / 2.5) + (fineNoise - 0.5) * 0.25;
      const onIslet = islet1 < 1.0 || islet2 < 1.0 || islet3 < 1.0;
      if (onIslet) {
        isWater = false;
      }

      let terrain = TERRAIN.GRASS;
      let elevation = 0;

      if (isWater) {
        terrain = TERRAIN.WATER;
      } else {
        // 2. Vaste vallée fertile alluviale en croissant (Centre-Sud / Ouest-Centre)
        const curveY = 49.5 + Math.sin((nx - 12) * 0.14) * 3.2;
        const fdx = (nx - 25.5) / 14.5;
        const fdy = (ny - curveY) / 5.4;
        const fertileDist = fdx * fdx + fdy * fdy + (macroNoise - 0.5) * 0.45;
        if (fertileDist < 1.0 && !onIslet) {
          terrain = TERRAIN.FERTILE;
        }

        // 3. Massifs calcaires & gisements de marbre du Pentélique
        // 3a. Grand massif principal au Nord-Est
        const neDx = (nx - 62.5) / 11.8;
        const neDy = (ny - 15.5) / 11.2;
        const neDist = neDx * neDx + neDy * neDy + (macroNoise - 0.5) * 0.48;

        // 3b. Contrefort rocheux au Nord-Ouest
        const nwDx = (nx - 15.5) / 7.8;
        const nwDy = (ny - 10.5) / 6.6;
        const nwDist = nwDx * nwDx + nwDy * nwDy + (macroNoise - 0.5) * 0.44;

        // 3c. Promontoire calcaire secondaire à l'Est
        const eDx = (nx - 68.5) / 6.6;
        const eDy = (ny - 35.5) / 6.2;
        const eDist = eDx * eDx + eDy * eDy + (midNoise - 0.5) * 0.42;

        // 3d. Piton rocheux sur l'îlot 1 et l'îlot 3
        const isletRock = (islet1 < 0.55 || islet3 < 0.62) && fineNoise > 0.35;

        const minMassif = Math.min(neDist, nwDist, eDist);
        if (minMassif < 1.0) {
          const isMarbleVein =
            (neDist < 0.52 && midNoise > 0.42) ||
            (eDist < 0.48 && fineNoise > 0.44) ||
            (nwDist < 0.36 && midNoise > 0.52);
          terrain = isMarbleVein ? TERRAIN.MARBLE : TERRAIN.ROCK;
          if (minMassif < 0.24) {
            elevation = 3;
          } else if (minMassif < 0.58) {
            elevation = 2;
          } else {
            elevation = 1;
          }
        } else if (isletRock) {
          terrain = TERRAIN.ROCK;
          elevation = 1;
        }
      }

      const detailSeed = Math.floor(rng.next() * 0x7fffffff);
      tiles[idx] = {
        gx,
        gy,
        terrain,
        elevation,
        variant: rng.next(),
        noise,
        tint,
        moisture: terrain === TERRAIN.FERTILE ? 0.9 : 0.3,
        waterDepth: 0,
        coastMask: 0,
        landWaterMask: 0,
        rockMask: 0,
        rockConnMask: 0,
        detailSeed,
        treeKind: rng.next() < 0.52 ? 'cypress' : 'olive',
        treeCount: 2 + Math.floor(rng.next() * 3),
        hasFish: false,
        hasGame: false,
      };
    }
  }

  // Garantir la plaine de départ dégagée autour de la route royale
  const plainMaxX = Math.min(width - 1, Math.round(26 * scaleX));
  const plainMinY = Math.max(0, Math.round(26 * scaleY));
  const plainMaxY = Math.min(height - 1, Math.round(44 * scaleY));
  for (let gy = plainMinY; gy <= plainMaxY; gy++) {
    for (let gx = 0; gx <= plainMaxX; gx++) {
      const t = tiles[gy * width + gx];
      if (isRockTerrain(t.terrain)) {
        t.terrain = TERRAIN.GRASS;
        t.elevation = 0;
      }
    }
  }

  // Pass 2 : Lissage des élévations rocheuses pour des gradins cohérents (1 -> 2 -> 3)
  const smoothElev = new Uint8Array(total);
  for (let gy = 0; gy < height; gy++) {
    for (let gx = 0; gx < width; gx++) {
      const idx = gy * width + gx;
      const t = tiles[idx];
      if (!isRockTerrain(t.terrain)) continue;
      let rockNeighbors = 0;
      let maxN = 0;
      for (let dy = -1; dy <= 1; dy++) {
        for (let dx = -1; dx <= 1; dx++) {
          if (dx === 0 && dy === 0) continue;
          const nx = gx + dx;
          const ny = gy + dy;
          if (nx < 0 || ny < 0 || nx >= width || ny >= height) continue;
          const nt = tiles[ny * width + nx];
          if (isRockTerrain(nt.terrain)) {
            rockNeighbors++;
            if (nt.elevation > maxN) maxN = nt.elevation;
          }
        }
      }
      if (rockNeighbors < 3) {
        smoothElev[idx] = 1;
      } else if (rockNeighbors >= 7 && t.elevation >= 3) {
        smoothElev[idx] = 3;
      } else if (rockNeighbors >= 5 && t.elevation >= 2) {
        smoothElev[idx] = 2;
      } else {
        smoothElev[idx] = Math.min(t.elevation, Math.max(1, maxN - 1));
      }
    }
  }
  for (let i = 0; i < total; i++) {
    if (isRockTerrain(tiles[i].terrain)) {
      tiles[i].elevation = Math.max(1, smoothElev[i]);
    }
  }

  const hasNeighborMatch = (gx, gy, predicate, radius = 1) => {
    for (let dy = -radius; dy <= radius; dy++) {
      for (let dx = -radius; dx <= radius; dx++) {
        if (dx === 0 && dy === 0) continue;
        const nx = gx + dx;
        const ny = gy + dy;
        if (nx < 0 || ny < 0 || nx >= width || ny >= height) continue;
        if (predicate(tiles[ny * width + nx])) return true;
      }
    }
    return false;
  };

  // Pass 3 : Eau côtière (COAST) et plages de sable (SAND)
  for (let gy = 0; gy < height; gy++) {
    for (let gx = 0; gx < width; gx++) {
      const tile = tiles[gy * width + gx];
      if (tile.terrain === TERRAIN.WATER && hasNeighborMatch(gx, gy, (nt) => !isWaterTerrain(nt.terrain), 1)) {
        tile.terrain = TERRAIN.COAST;
      }
    }
  }

  for (let gy = 0; gy < height; gy++) {
    for (let gx = 0; gx < width; gx++) {
      const tile = tiles[gy * width + gx];
      if (
        (tile.terrain === TERRAIN.GRASS || tile.terrain === TERRAIN.FERTILE) &&
        hasNeighborMatch(gx, gy, (nt) => isWaterTerrain(nt.terrain), 1)
      ) {
        if (tile.terrain === TERRAIN.GRASS || tile.variant > 0.35) {
          tile.terrain = TERRAIN.SAND;
        }
      }
    }
  }

  // Pass 4 : Bosquets méditerranéens organiques (cyprès & oliviers) hors plaine de départ
  const treeClearMinY = Math.max(0, Math.round(28 * scaleY));
  const treeClearMaxY = Math.min(height - 1, Math.round(42 * scaleY));
  for (let gy = 0; gy < height; gy++) {
    const ny = gy * invScaleY;
    for (let gx = 0; gx < width; gx++) {
      const nx = gx * invScaleX;
      const tile = tiles[gy * width + gx];
      if (tile.terrain !== TERRAIN.GRASS) continue;
      // Garder la grande plaine de départ et la route royale bien dégagées
      if (gx <= plainMaxX && gy >= treeClearMinY && gy <= treeClearMaxY) continue;

      const groveA = smoothNoise2D(nx * 0.14 + 31.4, ny * 0.14 + 5.2, seed + 23);
      const groveB = smoothNoise2D(nx * 0.28 + 11.8, ny * 0.28 + 43.1, seed + 37);
      const nearRock = hasNeighborMatch(gx, gy, (nt) => isRockTerrain(nt.terrain), 2);
      const threshold = nearRock ? 0.57 : 0.64;

      if (groveA * 0.68 + groveB * 0.32 > threshold && tile.variant > 0.22) {
        tile.terrain = TERRAIN.TREES;
        // Oliviers plus fréquents près des vallées/plages, cyprès près des collines
        tile.treeKind = nearRock
          ? tile.variant > 0.32
            ? 'cypress'
            : 'olive'
          : tile.variant > 0.52
            ? 'olive'
            : 'cypress';
      }
    }
  }

  // Garantir que la route royale (0,36) -> (8,36) et startFocusTile (14,36) reposent sur herbe dégagée
  for (const r of initialRoads) {
    const t = tiles[r.gy * width + r.gx];
    t.terrain = TERRAIN.GRASS;
    t.elevation = 0;
  }
  const focusTile = tiles[startFocusTile.gy * width + startFocusTile.gx];
  focusTile.terrain = TERRAIN.GRASS;
  focusTile.elevation = 0;

  // Pass 5 : Calcul BFS de la profondeur d'eau (waterDepth ∈ {0, 1, 2, 3, 4})
  const distGrid = new Int16Array(total);
  distGrid.fill(-1);
  const queue = new Int32Array(total);
  let head = 0;
  let tail = 0;

  for (let i = 0; i < total; i++) {
    if (!isWaterTerrain(tiles[i].terrain)) {
      distGrid[i] = 0;
      queue[tail++] = i;
    }
  }

  const dirs = [
    [0, -1],
    [1, 0],
    [0, 1],
    [-1, 0],
  ];

  while (head < tail) {
    const cur = queue[head++];
    const curDist = distGrid[cur];
    if (curDist >= 4) continue;
    const cx = cur % width;
    const cy = (cur - cx) / width;
    for (let d = 0; d < 4; d++) {
      const nx = cx + dirs[d][0];
      const ny = cy + dirs[d][1];
      if (nx < 0 || ny < 0 || nx >= width || ny >= height) continue;
      const nIdx = ny * width + nx;
      if (distGrid[nIdx] !== -1) continue;
      distGrid[nIdx] = curDist + 1;
      queue[tail++] = nIdx;
    }
  }

  for (let i = 0; i < total; i++) {
    const t = tiles[i];
    if (isWaterTerrain(t.terrain)) {
      const d = distGrid[i];
      t.waterDepth = d <= 0 ? 4 : Math.min(4, d);
    } else {
      t.waterDepth = 0;
    }
  }

  // Pass 6 : Calcul de l'humidité (moisture) et des masques auto-tuilés (coastMask, landWaterMask, rockMask)
  // Bitmask cardinal : N=1 (dy=-1), E=2 (dx=+1), S=4 (dy=+1), W=8 (dx=-1)
  const maskDirs = [
    { dx: 0, dy: -1, bit: 1 },
    { dx: 1, dy: 0, bit: 2 },
    { dx: 0, dy: 1, bit: 4 },
    { dx: -1, dy: 0, bit: 8 },
  ];

  for (let gy = 0; gy < height; gy++) {
    for (let gx = 0; gx < width; gx++) {
      const tile = tiles[gy * width + gx];
      const isWater = isWaterTerrain(tile.terrain);
      const isRock = isRockTerrain(tile.terrain);

      let coastMask = 0;
      let landWaterMask = 0;
      let rockMask = 0;
      let rockConnMask = 0;

      for (let d = 0; d < 4; d++) {
        const md = maskDirs[d];
        const nx = gx + md.dx;
        const ny = gy + md.dy;
        if (nx < 0 || ny < 0 || nx >= width || ny >= height) continue;
        const nt = tiles[ny * width + nx];

        if (isWater && !isWaterTerrain(nt.terrain)) {
          coastMask |= md.bit;
        }
        if (!isWater && isWaterTerrain(nt.terrain)) {
          landWaterMask |= md.bit;
        }
        if (isRock && isRockTerrain(nt.terrain)) {
          rockConnMask |= md.bit;
          if (nt.elevation >= tile.elevation) {
            rockMask |= md.bit;
          }
        }
      }

      tile.coastMask = coastMask;
      tile.landWaterMask = landWaterMask;
      tile.rockMask = rockMask;
      tile.rockConnMask = rockConnMask;

      // Moisture doux pour enrichir la teinte des prairies près de la vallée fertile & de l'eau
      if (tile.terrain === TERRAIN.FERTILE) {
        tile.moisture = 0.92;
      } else if (isWater) {
        tile.moisture = 1.0;
      } else if (isRock) {
        tile.moisture = 0.1;
      } else {
        let m = 0.25 + tile.tint * 0.2;
        if (hasNeighborMatch(gx, gy, (nt) => nt.terrain === TERRAIN.FERTILE, 3)) m += 0.35;
        if (hasNeighborMatch(gx, gy, (nt) => isWaterTerrain(nt.terrain), 2)) m += 0.2;
        if (hasNeighborMatch(gx, gy, (nt) => isRockTerrain(nt.terrain), 2)) m -= 0.18;
        tile.moisture = Math.max(0, Math.min(1, m));
      }
    }
  }

  // Pass 7 : Bancs de poissons côtiers (hasFish) & hardes de gibier en lisière de forêt (hasGame)
  const fishCandidates = [];
  const gameCandidates = [];
  for (let gy = 0; gy < height; gy++) {
    for (let gx = 0; gx < width; gx++) {
      const tile = tiles[gy * width + gx];
      if (
        (tile.terrain === TERRAIN.COAST || tile.terrain === TERRAIN.WATER) &&
        tile.waterDepth >= 1 &&
        tile.waterDepth <= 2
      ) {
        fishCandidates.push(tile);
      } else if (
        tile.terrain === TERRAIN.GRASS &&
        !(gx <= plainMaxX && gy >= treeClearMinY && gy <= treeClearMaxY) &&
        hasNeighborMatch(gx, gy, (nt) => nt.terrain === TERRAIN.TREES, 2)
      ) {
        gameCandidates.push(tile);
      }
    }
  }

  const pickSpacedNodes = (candidates, targetCount, minSpacing) => {
    const picked = [];
    if (candidates.length === 0) return picked;
    // Mélange déterministe (Fisher-Yates partiel)
    const pool = candidates.slice();
    for (let i = pool.length - 1; i > 0; i--) {
      const j = Math.floor(rng.next() * (i + 1));
      const tmp = pool[i];
      pool[i] = pool[j];
      pool[j] = tmp;
    }
    for (const cand of pool) {
      if (picked.length >= targetCount) break;
      let tooClose = false;
      for (const p of picked) {
        if (Math.hypot(cand.gx - p.gx, cand.gy - p.gy) < minSpacing) {
          tooClose = true;
          break;
        }
      }
      if (!tooClose) {
        picked.push(cand);
      }
    }
    return picked;
  };

  const targetFish = Math.max(12, Math.min(24, Math.round(22 * Math.sqrt(scaleX * scaleY))));
  const targetGame = Math.max(12, Math.min(24, Math.round(22 * Math.sqrt(scaleX * scaleY))));
  const minFishSpacing = Math.max(3, Math.round(4 * Math.sqrt(scaleX * scaleY)));
  const minGameSpacing = Math.max(4, Math.round(5 * Math.sqrt(scaleX * scaleY)));

  for (const ft of pickSpacedNodes(fishCandidates, targetFish, minFishSpacing)) {
    ft.hasFish = true;
  }
  for (const gt of pickSpacedNodes(gameCandidates, targetGame, minGameSpacing)) {
    gt.hasGame = true;
  }

  return {
    seed,
    width,
    height,
    tiles,
    entryTile,
    startFocusTile,
    initialRoads,
  };
}
