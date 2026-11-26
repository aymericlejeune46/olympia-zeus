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

export function getAdjacentRoadTiles(sim, gx, gy, w = 1, h = 1) {
  const seen = new Set();
  const result = [];
  const tryAdd = (rx, ry) => {
    if (!isRoadTile(sim, rx, ry)) return;
    const k = tileKey(rx, ry);
    if (seen.has(k)) return;
    seen.add(k);
    result.push({ gx: rx, gy: ry });
  };

  for (let x = gx; x < gx + w; x++) {
    tryAdd(x, gy - 1);
    tryAdd(x, gy + h);
  }
  for (let y = gy; y < gy + h; y++) {
    tryAdd(gx - 1, y);
    tryAdd(gx + w, y);
  }
  return result;
}

export function getRoadTilesWithinDistance(sim, gx, gy, w, h, maxDist = 2) {
  const result = [];
  const minX = Math.max(0, gx - maxDist);
  const maxX = Math.min(sim.width - 1, gx + w - 1 + maxDist);
  const minY = Math.max(0, gy - maxDist);
  const maxY = Math.min(sim.height - 1, gy + h - 1 + maxDist);

  for (let y = minY; y <= maxY; y++) {
    for (let x = minX; x <= maxX; x++) {
      if (!isRoadTile(sim, x, y)) continue;
      const dx = x < gx ? gx - x : x > gx + w - 1 ? x - (gx + w - 1) : 0;
      const dy = y < gy ? gy - y : y > gy + h - 1 ? y - (gy + h - 1) : 0;
      const dist = Math.max(dx, dy); // Chebyshev <= maxDist
      if (dist > 0 && dist <= maxDist) {
        result.push({ gx: x, gy: y });
      }
    }
  }
  return result;
}

export function findRoadPath(sim, start, targetOrTargets, options = {}) {
  const { ignoreRoadblocks = true, maxVisited = 2500 } = options;
  if (!start || !isRoadTile(sim, start.gx, start.gy)) return null;

  const w = sim.width;
  const h = sim.height;
  const total = w * h;
  const roads = sim.roads;
  const roadblocks = sim.roadblocks;

  const targetIndices = new Set();
  if (Array.isArray(targetOrTargets)) {
    for (const t of targetOrTargets) {
      if (t && isRoadTile(sim, t.gx, t.gy)) {
        targetIndices.add(t.gy * w + t.gx);
      }
    }
  } else if (targetOrTargets && isRoadTile(sim, targetOrTargets.gx, targetOrTargets.gy)) {
    targetIndices.add(targetOrTargets.gy * w + targetOrTargets.gx);
  }

  if (targetIndices.size === 0) return null;

  const startIdx = start.gy * w + start.gx;
  if (targetIndices.has(startIdx)) {
    return [{ gx: start.gx, gy: start.gy }];
  }

  // -1 = non visité, -2 = départ, >= 0 = index parent
  const parent = new Int32Array(total);
  parent.fill(-1);
  parent[startIdx] = -2;

  const queue = new Int32Array(Math.min(total, maxVisited + 64));
  let head = 0;
  let tail = 0;
  queue[tail++] = startIdx;
  let visited = 0;

  while (head < tail && visited < maxVisited) {
    const curIdx = queue[head++];
    visited++;

    const cx = curIdx % w;
    const cy = (curIdx - cx) / w;

    for (let d = 0; d < 4; d++) {
      const dir = CARDINAL_DIRS[d];
      const nx = cx + dir.dx;
      const ny = cy + dir.dy;
      if (nx < 0 || ny < 0 || nx >= w || ny >= h) continue;
      const nIdx = ny * w + nx;
      if (roads[nIdx] !== 1) continue;
      if (!ignoreRoadblocks && roadblocks[nIdx] === 1) continue;
      if (parent[nIdx] !== -1) continue;

      parent[nIdx] = curIdx;

      if (targetIndices.has(nIdx)) {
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

      if (tail < queue.length) {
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
