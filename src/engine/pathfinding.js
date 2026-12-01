export const CARDINAL_DIRS = [
  { dx: 0, dy: -1, bit: 1 }, // N
  { dx: 1, dy: 0, bit: 2 },  // E
  { dx: 0, dy: 1, bit: 4 },  // S
  { dx: -1, dy: 0, bit: 8 }, // W
];

export function tileKey(gx, gy) {
  return `${gx},${gy}`;
}

export function isInBounds(sim, gx, gy) {
  return gx >= 0 && gy >= 0 && gx < sim.width && gy < sim.height;
}

export function isRoadTile(sim, gx, gy) {
  if (!isInBounds(sim, gx, gy)) return false;
  return sim.roads[gy * sim.width + gx] === 1;
}

export function hasRoadblock(sim, gx, gy) {
  if (!isInBounds(sim, gx, gy)) return false;
  return sim.roadblocks[gy * sim.width + gx] === 1;
}

export function hasAdjacentRoad(sim, gx, gy, w = 1, h = 1) {
  const sw = sim.width;
  const sh = sim.height;
  const roads = sim.roads;

  const yTop = gy - 1;
  const yBot = gy + h;
  const xEnd = Math.min(sw, gx + w);
  const xStart = Math.max(0, gx);

  if (yTop >= 0 && yTop < sh) {
    const rowOff = yTop * sw;
    for (let x = xStart; x < xEnd; x++) {
      if (roads[rowOff + x] === 1) return true;
    }
  }
  if (yBot >= 0 && yBot < sh) {
    const rowOff = yBot * sw;
    for (let x = xStart; x < xEnd; x++) {
      if (roads[rowOff + x] === 1) return true;
    }
  }

  const xLeft = gx - 1;
  const xRight = gx + w;
  const yStart = Math.max(0, gy);
  const yEnd = Math.min(sh, gy + h);

  if (xLeft >= 0 && xLeft < sw) {
    for (let y = yStart; y < yEnd; y++) {
      if (roads[y * sw + xLeft] === 1) return true;
    }
  }
  if (xRight >= 0 && xRight < sw) {
    for (let y = yStart; y < yEnd; y++) {
      if (roads[y * sw + xRight] === 1) return true;
    }
  }
  return false;
}

export function hasRoadWithinDistance(sim, gx, gy, w, h, maxDist = 2) {
  const sw = sim.width;
  const sh = sim.height;
  const roads = sim.roads;
  const minX = Math.max(0, gx - maxDist);
  const maxX = Math.min(sw - 1, gx + w - 1 + maxDist);
  const minY = Math.max(0, gy - maxDist);
  const maxY = Math.min(sh - 1, gy + h - 1 + maxDist);
  const xMaxIn = gx + w - 1;
  const yMaxIn = gy + h - 1;

  for (let y = minY; y <= maxY; y++) {
    const rowOff = y * sw;
    const inY = y >= gy && y <= yMaxIn;
    for (let x = minX; x <= maxX; x++) {
      if (roads[rowOff + x] !== 1) continue;
      if (inY && x >= gx && x <= xMaxIn) continue;
      return true;
    }
  }
  return false;
}

export function getAdjacentRoadTiles(sim, gx, gy, w = 1, h = 1) {
  const result = [];
  const sw = sim.width;
  const sh = sim.height;
  const roads = sim.roads;

  // Les 4 arêtes du périmètre d'un rectangle [gx..gx+w-1] × [gy..gy+h-1] sont strictement disjointes
  const yTop = gy - 1;
  const yBot = gy + h;
  const xStart = Math.max(0, gx);
  const xEnd = Math.min(sw, gx + w);
  for (let x = xStart; x < xEnd; x++) {
    if (yTop >= 0 && yTop < sh && roads[yTop * sw + x] === 1) {
      result.push({ gx: x, gy: yTop });
    }
    if (yBot >= 0 && yBot < sh && roads[yBot * sw + x] === 1) {
      result.push({ gx: x, gy: yBot });
    }
  }

  const xLeft = gx - 1;
  const xRight = gx + w;
  const yStart = Math.max(0, gy);
  const yEnd = Math.min(sh, gy + h);
  for (let y = yStart; y < yEnd; y++) {
    const rowOff = y * sw;
    if (xLeft >= 0 && xLeft < sw && roads[rowOff + xLeft] === 1) {
      result.push({ gx: xLeft, gy: y });
    }
    if (xRight >= 0 && xRight < sw && roads[rowOff + xRight] === 1) {
      result.push({ gx: xRight, gy: y });
    }
  }
  return result;
}

export function getRoadTilesWithinDistance(sim, gx, gy, w, h, maxDist = 2) {
  const result = [];
  const sw = sim.width;
  const roads = sim.roads;
  const minX = Math.max(0, gx - maxDist);
  const maxX = Math.min(sw - 1, gx + w - 1 + maxDist);
  const minY = Math.max(0, gy - maxDist);
  const maxY = Math.min(sim.height - 1, gy + h - 1 + maxDist);
  const xMaxIn = gx + w - 1;
  const yMaxIn = gy + h - 1;

  for (let y = minY; y <= maxY; y++) {
    const rowOff = y * sw;
    const inY = y >= gy && y <= yMaxIn;
    for (let x = minX; x <= maxX; x++) {
      if (roads[rowOff + x] !== 1) continue;
      if (inY && x >= gx && x <= xMaxIn) continue;
      result.push({ gx: x, gy: y });
    }
  }
  return result;
}

// Tampons typés réutilisés entre appels BFS (évite 2 × Int32Array(6400) + fill(-1) + Set à chaque requête)
let _bfsCap = 0;
let _bfsStamp = 0;
let _bfsVisited = null;
let _bfsTarget = null;
let _bfsParent = null;
let _bfsQueue = null;

function ensureBfsBuffers(total) {
  if (_bfsCap < total) {
    _bfsCap = total;
    _bfsVisited = new Int32Array(total);
    _bfsTarget = new Int32Array(total);
    _bfsParent = new Int32Array(total);
    _bfsQueue = new Int32Array(total);
    _bfsStamp = 0;
  }
  _bfsStamp++;
  if (_bfsStamp >= 0x7fffffff) {
    _bfsVisited.fill(0);
    _bfsTarget.fill(0);
    _bfsStamp = 1;
  }
  return _bfsStamp;
}

export function findRoadPath(sim, start, targetOrTargets, options = {}) {
  const { ignoreRoadblocks = true, maxVisited = 12000 } = options;
  if (!start || !isRoadTile(sim, start.gx, start.gy)) return null;

  const w = sim.width;
  const h = sim.height;
  const total = w * h;
  const roads = sim.roads;
  const roadblocks = sim.roadblocks;

  const stamp = ensureBfsBuffers(total);
  const visitedStamp = _bfsVisited;
  const targetStamp = _bfsTarget;
  const parent = _bfsParent;
  const queue = _bfsQueue;

  let targetCount = 0;
  if (Array.isArray(targetOrTargets)) {
    for (let i = 0; i < targetOrTargets.length; i++) {
      const t = targetOrTargets[i];
      if (t && t.gx >= 0 && t.gy >= 0 && t.gx < w && t.gy < h) {
        const idx = t.gy * w + t.gx;
        if (roads[idx] === 1) {
          targetStamp[idx] = stamp;
          targetCount++;
        }
      }
    }
  } else if (
    targetOrTargets &&
    targetOrTargets.gx >= 0 &&
    targetOrTargets.gy >= 0 &&
    targetOrTargets.gx < w &&
    targetOrTargets.gy < h
  ) {
    const idx = targetOrTargets.gy * w + targetOrTargets.gx;
    if (roads[idx] === 1) {
      targetStamp[idx] = stamp;
      targetCount = 1;
    }
  }

  if (targetCount === 0) return null;

  const startIdx = start.gy * w + start.gx;
  if (targetStamp[startIdx] === stamp) {
    return [{ gx: start.gx, gy: start.gy }];
  }

  visitedStamp[startIdx] = stamp;
  parent[startIdx] = -2;

  let head = 0;
  let tail = 0;
  queue[tail++] = startIdx;
  let visited = 0;

  while (head < tail && visited < maxVisited) {
    const curIdx = queue[head++];
    visited++;

    const cx = curIdx % w;
    const cy = (curIdx - cx) / w;

    // 4 voisins cardinaux déroulés (N, E, S, W) sans allocation d'objet
    for (let d = 0; d < 4; d++) {
      let nIdx;
      if (d === 0) {
        if (cy === 0) continue;
        nIdx = curIdx - w;
      } else if (d === 1) {
        if (cx + 1 >= w) continue;
        nIdx = curIdx + 1;
      } else if (d === 2) {
        if (cy + 1 >= h) continue;
        nIdx = curIdx + w;
      } else {
        if (cx === 0) continue;
        nIdx = curIdx - 1;
      }

      if (roads[nIdx] !== 1) continue;
      if (!ignoreRoadblocks && roadblocks[nIdx] === 1) continue;
      if (visitedStamp[nIdx] === stamp) continue;

      visitedStamp[nIdx] = stamp;
      parent[nIdx] = curIdx;

      if (targetStamp[nIdx] === stamp) {
        const path = [];
        let idx = nIdx;
        while (idx >= 0) {
          const px = idx % w;
          const py = (idx - px) / w;
          path.push({ gx: px, gy: py });
          idx = parent[idx];
        }
        path.reverse();
        return path;
      }

      if (tail < total) {
        queue[tail++] = nIdx;
      }
    }
  }

  return null;
}

export function chooseNextPatrolStep(sim, current, prev, rng) {
  if (!current || !isInBounds(sim, current.gx, current.gy)) return null;

  const forwardCandidates = [];
  let prevValid = null;

  for (const dir of CARDINAL_DIRS) {
    const nx = current.gx + dir.dx;
    const ny = current.gy + dir.dy;
    if (!isRoadTile(sim, nx, ny)) continue;
    if (hasRoadblock(sim, nx, ny)) continue;

    if (prev && nx === prev.gx && ny === prev.gy) {
      prevValid = { gx: nx, gy: ny };
    } else {
      forwardCandidates.push({ gx: nx, gy: ny });
    }
  }

  if (forwardCandidates.length > 0) {
    if (rng && typeof rng.pick === 'function') {
      return rng.pick(forwardCandidates);
    }
    return forwardCandidates[Math.floor(Math.random() * forwardCandidates.length)];
  }

  return prevValid;
}

export function computeRoadMask(sim, gx, gy) {
  let mask = 0;
  for (const dir of CARDINAL_DIRS) {
    if (isRoadTile(sim, gx + dir.dx, gy + dir.dy)) {
      mask |= dir.bit;
    }
  }
  return mask;
}
