import {
  DEBT_FLOOR,
  DEFAULT_SEED,
  FOOD_RESOURCES,
  GREEK_MONTHS,
  HOUSE_TIERS,
  INITIAL_DRACHMAE,
  INITIAL_YEAR,
  MAP_HEIGHT,
  MAP_WIDTH,
  MONTH_DURATION,
  RESOURCE,
  RESOURCE_LABELS,
  STOREHOUSE_BAY_RESERVE,
  STOREHOUSE_RESOURCES,
  TERRAIN,
  WAGE_PER_WORKER_MONTH,
  WORKFORCE_RATIO,
} from '../data/constants.js';
import { BUILDINGS } from '../data/buildings.js';
import { WALKERS } from '../data/walkers.js';
import { getBestTradeOffer, TRADABLE_RESOURCES } from '../data/trade.js';
import { RNG } from './rng.js';
import { generateMap } from './mapGen.js';
import {
  CARDINAL_DIRS,
  chooseNextPatrolStep,
  findRoadPath,
  getAdjacentRoadTiles,
  getRoadTilesWithinDistance,
  hasAdjacentRoad,
  hasRoadblock,
  hasRoadWithinDistance,
  isInBounds,
  isRoadTile,
} from './pathfinding.js';

const BUILDABLE_TERRAINS = new Set([
  TERRAIN.GRASS,
  TERRAIN.FERTILE,
  TERRAIN.TREES,
  TERRAIN.SAND,
]);

const QUARRY_TERRAINS = new Set([
  TERRAIN.GRASS,
  TERRAIN.FERTILE,
  TERRAIN.TREES,
  TERRAIN.SAND,
  TERRAIN.ROCK,
  TERRAIN.MARBLE,
]);

const ESSENTIAL_FOOD_TYPES = new Set([
  'wheat_farm',
  'fishery',
  'hunting_lodge',
  'granary',
  'agora_food',
]);

export function isFoodResource(resource) {
  return resource === RESOURCE.WHEAT || resource === RESOURCE.FISH || resource === RESOURCE.GAME;
}

function isFoodCarrier(type) {
  return type === 'wheat_carrier' || type === 'fish_carrier' || type === 'hunter';
}

function isProducerCarrier(type) {
  return isFoodCarrier(type) || type === 'goods_carrier';
}

export function syncGranaryStock(b) {
  if (!b || b.type !== 'granary') return 0;
  if (!b.stocks) {
    b.stocks = { wheat: b.stock || 0, fish: 0, game: 0 };
  }
  b.stock = (b.stocks.wheat || 0) + (b.stocks.fish || 0) + (b.stocks.game || 0);
  return b.stock;
}

export function addFoodToGranary(granary, resource, amount) {
  if (!granary || granary.ruined || granary.type !== 'granary' || amount <= 0) return 0;
  const res = isFoodResource(resource) ? resource : RESOURCE.WHEAT;
  const cur = syncGranaryStock(granary);
  const space = Math.max(0, BUILDINGS.granary.storageCap - cur);
  const put = Math.min(amount, space);
  if (put > 0) {
    granary.stocks[res] = (granary.stocks[res] || 0) + put;
    syncGranaryStock(granary);
  }
  return put;
}

export function takeFoodFromGranary(granary, maxTake) {
  if (!granary || granary.ruined || granary.type !== 'granary' || maxTake <= 0) return 0;
  syncGranaryStock(granary);
  let remaining = maxTake;
  let taken = 0;
  for (const res of FOOD_RESOURCES) {
    if (remaining <= 0) break;
    const avail = granary.stocks[res] || 0;
    if (avail <= 0) continue;
    const take = Math.min(remaining, avail);
    granary.stocks[res] = avail - take;
    remaining -= take;
    taken += take;
  }
  if (taken > 0) {
    syncGranaryStock(granary);
  }
  return taken;
}

export function computeResourceBonus(sim, b) {
  if (!sim || !b || b.ruined) return 0;
  if (b.type === 'fishery') {
    const r = 4;
    const minX = Math.max(0, b.gx - r);
    const maxX = Math.min(sim.width - 1, b.gx + b.w - 1 + r);
    const minY = Math.max(0, b.gy - r);
    const maxY = Math.min(sim.height - 1, b.gy + b.h - 1 + r);
    for (let y = minY; y <= maxY; y++) {
      for (let x = minX; x <= maxX; x++) {
        const tile = sim.getTile(x, y);
        if (tile && tile.hasFish) return 0.35;
      }
    }
    return 0;
  }
  if (b.type === 'hunting_lodge') {
    const r = 5;
    const minX = Math.max(0, b.gx - r);
    const maxX = Math.min(sim.width - 1, b.gx + b.w - 1 + r);
    const minY = Math.max(0, b.gy - r);
    const maxY = Math.min(sim.height - 1, b.gy + b.h - 1 + r);
    for (let y = minY; y <= maxY; y++) {
      for (let x = minX; x <= maxX; x++) {
        const tile = sim.getTile(x, y);
        if (tile && tile.hasGame) return 0.35;
      }
    }
    return 0;
  }
  return 0;
}

export function getStorehouseTotal(b) {
  if (!b || !b.stocks) return 0;
  return (b.stocks.wool || 0) + (b.stocks.olive_oil || 0) + (b.stocks.marble || 0);
}

/**
 * Calcule l'espace disponible dans un Entrepôt pour une ressource donnée
 * en garantissant 8 places réservées par ressource (Laine, Huile, Marbre)
 * plus 8 places partagées sur le 4e quai (total 32).
 * Empêche qu'une ressource (ex. Laine + Marbre) ne bloque définitivement l'Huile d'olive.
 */
export function getStorehouseFreeSpaceFor(b, resource) {
  if (!b || b.ruined || !b.stocks || !STOREHOUSE_RESOURCES.includes(resource)) return 0;
  const cap = BUILDINGS.storehouse.storageCap;
  const used = getStorehouseTotal(b);
  let reservedForOthers = 0;
  for (const other of STOREHOUSE_RESOURCES) {
    if (other === resource) continue;
    reservedForOthers += Math.max(0, STOREHOUSE_BAY_RESERVE - (b.stocks[other] || 0));
  }
  return Math.max(0, cap - used - reservedForOthers);
}

export function boxChebyshevDist(a, b) {
  const dx = Math.max(0, b.gx - (a.gx + a.w - 1), a.gx - (b.gx + b.w - 1));
  const dy = Math.max(0, b.gy - (a.gy + a.h - 1), a.gy - (b.gy + b.h - 1));
  return Math.max(dx, dy);
}

/**
 * Calcule le bonus de récolte d'olives autour d'un Pressoir à olives :
 * - Oliveraies cultivées (olive_grove) à ≤ 4 tuiles : +45 % chacune (max 3 => +135 %)
 * - Jardins d'oliviers (garden) à ≤ 3 tuiles : +15 % chacun (max 2 => +30 %)
 * - Oliviers sauvages (TERRAIN.TREES, treeKind='olive') à ≤ 3 tuiles : +10 % chacun (max 3 => +30 %)
 * Total plafonné à +150 % (rendement 2,5×).
 */
export function computeOliveGroveBonus(sim, press) {
  if (!sim || !press || press.ruined || press.type !== 'olive_press') {
    return { bonus: 0, groveCount: 0, gardenCount: 0, wildCount: 0 };
  }

  let groveCount = 0;
  let gardenCount = 0;
  for (const b of sim.buildings) {
    if (b.ruined || b.id === press.id) continue;
    if (b.type === 'olive_grove') {
      const radius = BUILDINGS.olive_grove.groveRadius || 4;
      if (boxChebyshevDist(press, b) <= radius) groveCount++;
    } else if (b.type === 'garden') {
      if (boxChebyshevDist(press, b) <= 3) gardenCount++;
    }
  }

  let wildCount = 0;
  const minX = Math.max(0, press.gx - 3);
  const maxX = Math.min(sim.width - 1, press.gx + press.w - 1 + 3);
  const minY = Math.max(0, press.gy - 3);
  const maxY = Math.min(sim.height - 1, press.gy + press.h - 1 + 3);
  for (let y = minY; y <= maxY; y++) {
    for (let x = minX; x <= maxX; x++) {
      if (x >= press.gx && x < press.gx + press.w && y >= press.gy && y < press.gy + press.h) {
        continue;
      }
      const tile = sim.getTile(x, y);
      if (tile && tile.terrain === TERRAIN.TREES && tile.treeKind === 'olive') {
        wildCount++;
      }
    }
  }

  const groveBonusVal = BUILDINGS.olive_grove.groveYieldBonus || 0.45;
  const grovePart = Math.min(3, groveCount) * groveBonusVal;
  const gardenPart = Math.min(2, gardenCount) * 0.15;
  const wildPart = Math.min(3, wildCount) * 0.1;
  const bonus = Math.round(Math.min(1.5, grovePart + gardenPart + wildPart) * 100) / 100;
  return { bonus, groveCount, gardenCount, wildCount };
}

export function countActiveDisciplines(house) {
  if (!house || !house.cultureTimers) return 0;
  return (
    (house.cultureTimers.philosophy > 0 ? 1 : 0) +
    (house.cultureTimers.athletics > 0 ? 1 : 0) +
    (house.cultureTimers.drama > 0 ? 1 : 0)
  );
}

export class GameSimulation {
  constructor({ seed = DEFAULT_SEED, width = MAP_WIDTH, height = MAP_HEIGHT, onEvent = null } = {}) {
    this.seed = seed;
    this.onEvent = onEvent;
    this.rng = new RNG(seed + 101);
    const map = generateMap(seed, width, height);
    this.width = map.width;
    this.height = map.height;
    this.tiles = map.tiles;
    this.entryTile = { ...map.entryTile };
    this.startFocusTile = map.startFocusTile
      ? { ...map.startFocusTile }
      : { gx: Math.min(this.width - 1, map.entryTile.gx + 12), gy: map.entryTile.gy };

    this.roads = new Uint8Array(this.width * this.height);
    this.roadIndices = new Set();
    this.roadblocks = new Uint8Array(this.width * this.height);
    this.buildingGrid = new Array(this.width * this.height).fill(null);
    this.appealGrid = new Float32Array(this.width * this.height);

    for (const r of map.initialRoads) {
      const idx = r.gy * this.width + r.gx;
      this.roads[idx] = 1;
      this.roadIndices.add(idx);
    }

    this.buildings = [];
    this.buildingById = new Map();
    this.walkers = [];
    this.floatingTexts = [];
    this.notifications = [];
    this._wfGroups = [[], [], [], []];
    this._patrolVisited = new Set();
    this._ruinedCount = 0;
    this._nobleHouseCount = 0;
    this._completedSanctCount = 0;

    this.nextBuildingId = 1;
    this.nextWalkerId = 1;
    this.nextNotificationId = 1;

    this.drachmae = INITIAL_DRACHMAE;
    this.totalTaxesCollected = 0;
    this.totalWagesPaid = 0;
    this.monthTaxesAccum = 0;
    this.lastMonthNet = 0;
    this.totalMonthsElapsed = 0;
    this.lastTreasuryAlertMonth = -999;

    this.time = 0;
    this.monthIndex = 0;
    this.year = INITIAL_YEAR;
    this.monthTimer = 0;
    this.immigrantTimer = 0.5;
    this.tradeTimer = 3.5;
    this.tradeOrderCursor = 0;
    this.tradePostCursor = 0;
    this.speed = 1;
    this.paused = false;

    this.victoryReached = false;
    this.victoryAcknowledged = false;

    this.tradeOrders = {
      [RESOURCE.WHEAT]: 'none',
      [RESOURCE.WOOL]: 'none',
      [RESOURCE.OLIVE_OIL]: 'none',
      [RESOURCE.MARBLE]: 'none',
    };

    this.stats = {
      population: 0,
      maxPopulation: 0,
      workforce: 0,
      workersEmployed: 0,
      workersNeeded: 0,
      unemployed: 0,
      foodInGranaries: 0,
      wheatInGranaries: 0,
      fishInGranaries: 0,
      gameInGranaries: 0,
      woolInStorehouses: 0,
      oilInStorehouses: 0,
      marbleInStorehouses: 0,
      totalWheatProduced: 0,
      totalFishProduced: 0,
      totalGameProduced: 0,
      totalWheatDelivered: 0,
      totalWheatDistributed: 0,
      totalWoolProduced: 0,
      totalOilProduced: 0,
      totalMarbleProduced: 0,
      totalTradeRevenue: 0,
      totalTradeSpent: 0,
    };

    this.mapVersion = 1;
    this._terrainBaseVersion = 1;
    this._fullInvalidationVersion = 1;
    this._terrainChanges = [];

    this.pushNotification(
      'info',
      'Bienvenue à Olympia ! Bâtissez votre cité, érigez un Sanctuaire olympien et ouvrez le commerce hellénique.'
    );
  }

  markTerrainDirty(minGx, minGy, maxGx, maxGy) {
    this.mapVersion++;
    if (this._terrainChanges.length >= 64) {
      this._terrainChanges.length = 0;
      this._fullInvalidationVersion = this.mapVersion;
    } else {
      this._terrainChanges.push({
        version: this.mapVersion,
        minGx: Math.max(0, minGx),
        minGy: Math.max(0, minGy),
        maxGx: Math.min(this.width - 1, maxGx),
        maxGy: Math.min(this.height - 1, maxGy),
      });
    }
  }

  emitEvent(name, payload = null) {
    if (typeof this.onEvent === 'function') {
      try {
        this.onEvent(name, payload);
      } catch (_) {
        // Ne jamais interrompre la simulation sur un callback audio/UI
      }
    }
  }

  idx(gx, gy) {
    return gy * this.width + gx;
  }

  getTile(gx, gy) {
    if (!isInBounds(this, gx, gy)) return null;
    return this.tiles[this.idx(gx, gy)];
  }

  getBuildingAt(gx, gy) {
    if (!isInBounds(this, gx, gy)) return null;
    return this.buildingGrid[this.idx(gx, gy)];
  }

  getBuildingById(id) {
    const cached = this.buildingById.get(id);
    if (cached !== undefined) return cached;
    for (let i = 0; i < this.buildings.length; i++) {
      if (this.buildings[i].id === id) return this.buildings[i];
    }
    return null;
  }

  getDateString() {
    return `${GREEK_MONTHS[this.monthIndex]} ${this.year} av. J.-C.`;
  }

  getMonthKey() {
    return `${this.year}-${this.monthIndex}`;
  }

  setTradeOrder(resource, mode) {
    if (!Object.prototype.hasOwnProperty.call(this.tradeOrders, resource)) return false;
    if (!['none', 'export', 'import'].includes(mode)) return false;
    this.tradeOrders[resource] = mode;
    if (mode !== 'none' && this.tradeTimer > 2.0) {
      this.tradeTimer = 2.0;
    }
    return true;
  }

  getObjectives() {
    const nobleHouses = this.buildings.filter(
      (b) => b.type === 'common_house' && !b.ruined && b.level >= 4
    ).length;
    const completedSanctuaries = this.buildings.filter(
      (b) => BUILDINGS[b.type].isSanctuary && !b.ruined && b.completed
    ).length;

    const items = [
      {
        id: 'population',
        title: 'Peupler la cité',
        detail: `${this.stats.population} / 160 habitants`,
        done: this.stats.population >= 160,
        progress: Math.min(1, this.stats.population / 160),
      },
      {
        id: 'noble_houses',
        title: 'Quartiers nobles',
        detail: `${nobleHouses} / 4 maisons Niv. 4+`,
        done: nobleHouses >= 4,
        progress: Math.min(1, nobleHouses / 4),
      },
      {
        id: 'prosperity',
        title: 'Prospérité & Négoce',
        detail:
          this.stats.totalTradeRevenue >= 120
            ? `Négoce : ${this.stats.totalTradeRevenue} Dr`
            : `${Math.floor(this.drachmae)} / 3 000 Dr (ou 120 Dr de commerce)`,
        done: this.drachmae >= 3000 || this.stats.totalTradeRevenue >= 120,
        progress: Math.min(
          1,
          Math.max(Math.max(0, this.drachmae) / 3000, this.stats.totalTradeRevenue / 120)
        ),
      },
      {
        id: 'sanctuary',
        title: 'Gloire de l’Olympe',
        detail: `${completedSanctuaries} / 1 Sanctuaire achevé`,
        done: completedSanctuaries >= 1,
        progress: Math.min(1, completedSanctuaries),
      },
    ];

    const completedCount = items.filter((o) => o.done).length;
    return {
      items,
      completedCount,
      totalCount: items.length,
      allCompleted: completedCount === items.length,
    };
  }

  pushNotification(level, text) {
    this.notifications.unshift({
      id: this.nextNotificationId++,
      time: this.time,
      dateStr: this.getDateString(),
      level,
      text,
    });
    if (this.notifications.length > 24) {
      this.notifications.length = 24;
    }
  }

  addFloatingText(wx, wy, text, color = '#c99738') {
    this.floatingTexts.push({
      wx,
      wy,
      text,
      color,
      age: 0,
      duration: 2.2,
    });
    if (this.floatingTexts.length > 48) {
      this.floatingTexts.shift();
    }
  }

  checkTreasuryAlert() {
    if (this.totalMonthsElapsed - this.lastTreasuryAlertMonth < 3) return;
    if (this.drachmae <= 0) {
      this.lastTreasuryAlertMonth = this.totalMonthsElapsed;
      this.pushNotification(
        'danger',
        `Trésorerie en déficit (${Math.floor(this.drachmae)} Dr) ! Développez vos habitations, percepteurs ou exportations.`
      );
    } else if (this.drachmae < 100) {
      this.lastTreasuryAlertMonth = this.totalMonthsElapsed;
      this.pushNotification(
        'danger',
        `Réserves faibles (${Math.floor(this.drachmae)} Dr) : surveillez les salaires et collectez des impôts.`
      );
    }
  }

  canPlaceBuilding(typeId, gx, gy, { ignoreFunds = false } = {}) {
    const def = BUILDINGS[typeId];
    if (!def) return { ok: false, reason: 'Bâtiment inconnu' };

    if (def.unique && this.buildings.some((b) => b.type === typeId && !b.ruined)) {
      return { ok: false, reason: 'Déjà présent dans la cité' };
    }

    for (let dy = 0; dy < def.h; dy++) {
      for (let dx = 0; dx < def.w; dx++) {
        if (!isInBounds(this, gx + dx, gy + dy)) {
          return { ok: false, reason: 'Hors de la carte' };
        }
      }
    }

    if (def.isRoadblock) {
      if (gx === this.entryTile.gx && gy === this.entryTile.gy) {
        return { ok: false, reason: 'Route royale protégée' };
      }
      if (!isRoadTile(this, gx, gy)) {
        return { ok: false, reason: 'Route requise' };
      }
      if (hasRoadblock(this, gx, gy)) {
        return { ok: false, reason: 'Espace occupé' };
      }
      if (!ignoreFunds && this.drachmae < def.cost) {
        return { ok: false, reason: 'Drachmes insuffisantes' };
      }
      return { ok: true, reason: null };
    }

    if (def.isRoad) {
      const tile = this.getTile(gx, gy);
      if (isRoadTile(this, gx, gy) || this.getBuildingAt(gx, gy)) {
        return { ok: false, reason: 'Espace occupé' };
      }
      if (!BUILDABLE_TERRAINS.has(tile.terrain)) {
        return { ok: false, reason: 'Terrain non constructible' };
      }
      if (!ignoreFunds && this.drachmae < def.cost) {
        return { ok: false, reason: 'Drachmes insuffisantes' };
      }
      return { ok: true, reason: null };
    }

    const allowedTerrains = def.requiresRockOrMarbleMin ? QUARRY_TERRAINS : BUILDABLE_TERRAINS;
    let fertileCount = 0;
    let rockMarbleCount = 0;

    for (let dy = 0; dy < def.h; dy++) {
      for (let dx = 0; dx < def.w; dx++) {
        const tx = gx + dx;
        const ty = gy + dy;
        const tile = this.getTile(tx, ty);
        if (isRoadTile(this, tx, ty) || this.getBuildingAt(tx, ty)) {
          return { ok: false, reason: 'Espace occupé' };
        }
        if (!allowedTerrains.has(tile.terrain)) {
          return { ok: false, reason: 'Terrain non constructible' };
        }
        if (tile.terrain === TERRAIN.FERTILE) fertileCount++;
        if (tile.terrain === TERRAIN.ROCK || tile.terrain === TERRAIN.MARBLE) rockMarbleCount++;
      }
    }

    if (def.requiresFertileMin && fertileCount < def.requiresFertileMin) {
      return { ok: false, reason: 'Terrain fertile requis' };
    }
    if (def.requiresRockOrMarbleMin && rockMarbleCount < def.requiresRockOrMarbleMin) {
      return { ok: false, reason: 'Gisement de marbre ou roche requis' };
    }
    if (def.requiresCoastAdjacent) {
      let hasCoast = false;
      const minX = Math.max(0, gx - 1);
      const maxX = Math.min(this.width - 1, gx + def.w);
      const minY = Math.max(0, gy - 1);
      const maxY = Math.min(this.height - 1, gy + def.h);
      for (let y = minY; y <= maxY && !hasCoast; y++) {
        for (let x = minX; x <= maxX; x++) {
          if (x >= gx && x < gx + def.w && y >= gy && y < gy + def.h) continue;
          const nt = this.getTile(x, y);
          if (nt && (nt.terrain === TERRAIN.COAST || nt.terrain === TERRAIN.WATER)) {
            hasCoast = true;
            break;
          }
        }
      }
      if (!hasCoast) {
        return { ok: false, reason: 'Bord de mer ou rivage adjacent requis' };
      }
    }
    if (def.requiresGameOrTreesNearby) {
      let hasGameOrTrees = false;
      const r = 5;
      const minX = Math.max(0, gx - r);
      const maxX = Math.min(this.width - 1, gx + def.w - 1 + r);
      const minY = Math.max(0, gy - r);
      const maxY = Math.min(this.height - 1, gy + def.h - 1 + r);
      for (let y = minY; y <= maxY && !hasGameOrTrees; y++) {
        for (let x = minX; x <= maxX; x++) {
          const nt = this.getTile(x, y);
          if (nt && (nt.hasGame || nt.terrain === TERRAIN.TREES)) {
            hasGameOrTrees = true;
            break;
          }
        }
      }
      if (!hasGameOrTrees) {
        return { ok: false, reason: 'Forêt ou gibier requis à proximité (≤ 5 tuiles)' };
      }
    }

    if (!ignoreFunds && this.drachmae < def.cost) {
      return { ok: false, reason: 'Drachmes insuffisantes' };
    }

    return { ok: true, reason: null };
  }

  placeBuilding(typeId, gx, gy) {
    const check = this.canPlaceBuilding(typeId, gx, gy);
    if (!check.ok) {
      return { ok: false, building: null, reason: check.reason };
    }

    const def = BUILDINGS[typeId];
    this.drachmae -= def.cost;
    this.markTerrainDirty(gx - 1, gy - 1, gx + def.w, gy + def.h);

    if (def.isRoad) {
      const tile = this.getTile(gx, gy);
      let clearedTrees = false;
      if (tile.terrain === TERRAIN.TREES) {
        tile.terrain = TERRAIN.GRASS;
        this._terrainBaseVersion++;
        clearedTrees = true;
      }
      const roadIdx = this.idx(gx, gy);
      this.roads[roadIdx] = 1;
      this.roadIndices.add(roadIdx);
      this.refreshRoadAccess();
      if (clearedTrees) {
        this.recomputeGroveBonuses();
      }
      this.updateWorkforce(true);
      this.emitEvent('build', { type: 'road' });
      return { ok: true, building: null, reason: null };
    }

    if (def.isRoadblock) {
      this.roadblocks[this.idx(gx, gy)] = 1;
      this.emitEvent('build', { type: 'roadblock' });
      return { ok: true, building: null, reason: null };
    }

    const building = {
      id: this.nextBuildingId++,
      type: typeId,
      gx,
      gy,
      w: def.w,
      h: def.h,
      workersAssigned: 0,
      workersNeeded: def.workers,
      efficiency: def.workers === 0 ? 1 : 0,
      hasRoadAccess: false,
      damage: 0,
      ruined: false,
      stock: 0,
      stocks: def.isStorehouse
        ? { wool: 0, olive_oil: 0, marble: 0 }
        : typeId === 'granary'
          ? { wheat: 0, fish: 0, game: 0 }
          : null,
      prodProgress: 0,
      groveBonus: 0,
      nearbyGroveCount: 0,
      resourceBonus: 0,
      spawnCooldown: 0.6,
      dispatchCooldown: 0,
      activeWalkerId: null,
      activeBuyerId: null,
      // Sanctuaires & bénédictions divines
      marbleDelivered: 0,
      marbleNeeded: def.marbleNeeded || 0,
      completed: !def.isSanctuary,
      blessedTimer: 0,
      blessedBy: null,
      // Spécifique maisons
      level: 0,
      inhabitants: 0,
      water: 0,
      food: 0,
      wool: 0,
      oil: 0,
      hygiene: 100,
      culture: 0,
      cultureTimers: { philosophy: 0, athletics: 0, drama: 0 },
      appeal: 0,
      evolutionTimer: 0,
      growthProgress: 0,
      lastTaxMonthKey: null,
    };

    for (let dy = 0; dy < def.h; dy++) {
      for (let dx = 0; dx < def.w; dx++) {
        const tx = gx + dx;
        const ty = gy + dy;
        const tile = this.getTile(tx, ty);
        if (tile.terrain === TERRAIN.TREES) {
          tile.terrain = TERRAIN.GRASS;
          this._terrainBaseVersion++;
        }
        this.buildingGrid[this.idx(tx, ty)] = building;
      }
    }

    building.resourceBonus = computeResourceBonus(this, building);

    this.buildings.push(building);
    this.buildingById.set(building.id, building);
    this.refreshRoadAccess();
    this.recomputeAppeal();
    this.recomputeGroveBonuses();
    this.updateWorkforce(true);
    this.updateStats();
    this.emitEvent('build', { type: typeId });

    if (def.isSanctuary) {
      this.pushNotification(
        'info',
        `Chantier ouvert : ${def.name} requiert ${def.marbleNeeded} blocs de Marbre depuis un Entrepôt.`
      );
    }

    return { ok: true, building, reason: null };
  }

  placeRoadLine(coords) {
    let placed = 0;
    let cost = 0;
    for (const { gx, gy } of coords) {
      const res = this.placeBuilding('road', gx, gy);
      if (res.ok) {
        placed++;
        cost += BUILDINGS.road.cost;
      }
    }
    return { placed, cost };
  }

  demolishTile(gx, gy) {
    if (!isInBounds(this, gx, gy)) {
      return { ok: false, reason: 'Hors de la carte' };
    }
    if (gx === this.entryTile.gx && gy === this.entryTile.gy) {
      return { ok: false, reason: 'Route royale protégée' };
    }

    const i = this.idx(gx, gy);

    if (this.roadblocks[i] === 1) {
      this.roadblocks[i] = 0;
      this.markTerrainDirty(gx - 1, gy - 1, gx + 1, gy + 1);
      this.emitEvent('demolish');
      return { ok: true, removed: 'roadblock' };
    }

    const building = this.buildingGrid[i];
    if (building) {
      for (let dy = 0; dy < building.h; dy++) {
        for (let dx = 0; dx < building.w; dx++) {
          this.buildingGrid[this.idx(building.gx + dx, building.gy + dy)] = null;
        }
      }
      this.buildings = this.buildings.filter((b) => b.id !== building.id);
      this.buildingById.delete(building.id);

      for (let wIdx = this.walkers.length - 1; wIdx >= 0; wIdx--) {
        const w = this.walkers[wIdx];
        if (w.homeBuildingId === building.id) {
          this.removeWalker(w);
        } else if (w.targetBuildingId === building.id) {
          w.targetBuildingId = null;
          if (w.state === 'returning') {
            // Déjà en chemin vers son bâtiment d'origine : conserver la cargaison !
            continue;
          }
          if (
            isProducerCarrier(w.type) &&
            w.cargo > 0 &&
            w.homeBuildingId
          ) {
            w.state = 'returning';
            const ok = this.routeWalkerToBuilding(w, w.homeBuildingId, true);
            if (!ok) {
              this.removeWalker(w);
            } else if (!w.nextTile) {
              this.onWalkerArrived(w);
            }
          } else {
            this.removeWalker(w);
          }
        }
      }

      this.markTerrainDirty(building.gx - 1, building.gy - 1, building.gx + building.w, building.gy + building.h);
      this.recomputeAppeal();
      this.recomputeGroveBonuses();
      this.updateWorkforce();
      this.updateStats();
      this.emitEvent('demolish');
      return { ok: true, removed: building.type };
    }

    if (this.roads[i] === 1) {
      this.roads[i] = 0;
      this.roadIndices.delete(i);
      this.roadblocks[i] = 0;
      this.markTerrainDirty(gx - 1, gy - 1, gx + 1, gy + 1);
      this.handleRoadDemolished(gx, gy);
      this.refreshRoadAccess();
      this.updateWorkforce(true);
      this.emitEvent('demolish');
      return { ok: true, removed: 'road' };
    }

    const tile = this.getTile(gx, gy);
    if (tile.terrain === TERRAIN.TREES) {
      tile.terrain = TERRAIN.GRASS;
      this._terrainBaseVersion++;
      this.markTerrainDirty(gx - 1, gy - 1, gx + 1, gy + 1);
      this.recomputeGroveBonuses();
      this.emitEvent('demolish');
      return { ok: true, removed: 'trees' };
    }

    return { ok: false, reason: 'Rien à démolir' };
  }

  refreshRoadAccess() {
    const houseMaxDist = BUILDINGS.common_house.maxRoadDist;
    const buildings = this.buildings;
    for (let i = 0; i < buildings.length; i++) {
      const b = buildings[i];
      if (b.type === 'common_house') {
        b.hasRoadAccess = hasRoadWithinDistance(this, b.gx, b.gy, b.w, b.h, houseMaxDist);
      } else {
        b.hasRoadAccess = hasAdjacentRoad(this, b.gx, b.gy, b.w, b.h);
      }
    }
  }

  handleRoadDemolished(gx, gy) {
    for (let i = this.walkers.length - 1; i >= 0; i--) {
      const w = this.walkers[i];
      const onDeleted =
        (w.gx === gx && w.gy === gy) ||
        (w.nextTile && w.nextTile.gx === gx && w.nextTile.gy === gy);
      const pathAffected =
        Array.isArray(w.path) && w.path.some((p) => p.gx === gx && p.gy === gy);

      if (!onDeleted && !pathAffected) continue;

      let anchor = null;
      if (isRoadTile(this, w.gx, w.gy)) {
        anchor = { gx: w.gx, gy: w.gy };
      } else {
        for (const dir of CARDINAL_DIRS) {
          if (isRoadTile(this, w.gx + dir.dx, w.gy + dir.dy)) {
            anchor = { gx: w.gx + dir.dx, gy: w.gy + dir.dy };
            break;
          }
        }
      }

      if (!anchor) {
        this.removeWalker(w);
        continue;
      }

      w.gx = anchor.gx;
      w.gy = anchor.gy;
      w.wx = anchor.gx + 0.5;
      w.wy = anchor.gy + 0.5;
      w.moveProgress = 0;
      w.nextTile = null;

      if (w.mode === 'patrol') {
        if (w.state === 'returning') {
          const ok = this.routeWalkerToBuilding(w, w.homeBuildingId, true);
          if (!ok) this.removeWalker(w);
        } else {
          const step = chooseNextPatrolStep(this, anchor, null, this.rng);
          if (step) {
            w.nextTile = step;
          } else {
            const ok = this.routeWalkerToBuilding(w, w.homeBuildingId, true);
            if (!ok) this.removeWalker(w);
          }
        }
      } else if (w.type === 'trade_caravan' && w.state === 'returning') {
        const path = findRoadPath(this, anchor, this.entryTile, { ignoreRoadblocks: true });
        if (!path) {
          this.removeWalker(w);
        } else {
          w.path = path;
          w.pathIndex = 1;
          w.nextTile = path.length > 1 ? path[1] : null;
        }
      } else {
        const targetId = w.state === 'returning' ? w.homeBuildingId : w.targetBuildingId;
        const ok = this.routeWalkerToBuilding(w, targetId, true);
        if (!ok) {
          if (
            w.state === 'outbound' &&
            isProducerCarrier(w.type) &&
            w.cargo > 0 &&
            w.homeBuildingId
          ) {
            w.state = 'returning';
            w.targetBuildingId = null;
            const backOk = this.routeWalkerToBuilding(w, w.homeBuildingId, true);
            if (!backOk) {
              this.removeWalker(w);
            } else if (!w.nextTile) {
              this.onWalkerArrived(w);
            }
          } else {
            this.removeWalker(w);
          }
        }
      }
    }
  }

  recomputeAppeal() {
    this.appealGrid.fill(0);
    for (const b of this.buildings) {
      if (b.ruined) continue;
      const def = BUILDINGS[b.type];
      if (!def || !def.appeal || !def.appealRadius) continue;
      const appealVal = def.isSanctuary && !b.completed ? def.appeal * 0.25 : def.appeal;

      const r = def.appealRadius;
      const minX = Math.max(0, b.gx - r);
      const maxX = Math.min(this.width - 1, b.gx + b.w - 1 + r);
      const minY = Math.max(0, b.gy - r);
      const maxY = Math.min(this.height - 1, b.gy + b.h - 1 + r);

      for (let y = minY; y <= maxY; y++) {
        for (let x = minX; x <= maxX; x++) {
          const dx = x < b.gx ? b.gx - x : x > b.gx + b.w - 1 ? x - (b.gx + b.w - 1) : 0;
          const dy = y < b.gy ? b.gy - y : y > b.gy + b.h - 1 ? y - (b.gy + b.h - 1) : 0;
          const dist = Math.hypot(dx, dy);
          if (dist > r) continue;
          const factor = dist <= 1 ? 1 : Math.max(0, 1 - (dist - 1) / (r + 0.25));
          this.appealGrid[this.idx(x, y)] += appealVal * factor;
        }
      }
    }

    for (const b of this.buildings) {
      if (b.type !== 'common_house') continue;
      let sum = 0;
      const count = b.w * b.h;
      for (let dy = 0; dy < b.h; dy++) {
        for (let dx = 0; dx < b.w; dx++) {
          sum += this.appealGrid[this.idx(b.gx + dx, b.gy + dy)];
        }
      }
      b.appeal = Math.round((sum / count) * 10) / 10;
    }
  }

  recomputeGroveBonuses() {
    for (const b of this.buildings) {
      if (b.type === 'olive_press' && !b.ruined) {
        const res = computeOliveGroveBonus(this, b);
        b.groveBonus = res.bonus;
        b.nearbyGroveCount = res.groveCount;
      } else {
        b.groveBonus = 0;
        b.nearbyGroveCount = 0;
      }
    }
  }

  pickPatrolStartRoad(adjRoads) {
    if (!adjRoads || adjRoads.length === 0) return null;
    const open = adjRoads.filter((r) => !hasRoadblock(this, r.gx, r.gy));
    return this.rng.pick(open.length > 0 ? open : adjRoads);
  }

  updateWorkforce(skipRoadRefresh = false) {
    if (!skipRoadRefresh) {
      this.refreshRoadAccess();
    }

    const g0 = this._wfGroups[0];
    const g1 = this._wfGroups[1];
    const g2 = this._wfGroups[2];
    const g3 = this._wfGroups[3];
    g0.length = 0;
    g1.length = 0;
    g2.length = 0;
    g3.length = 0;

    let population = 0;
    let ruinedCount = 0;
    let completedSanctCount = 0;
    const buildings = this.buildings;

    for (let i = 0; i < buildings.length; i++) {
      const b = buildings[i];
      const def = BUILDINGS[b.type];
      if (b.ruined) {
        ruinedCount++;
        b.workersAssigned = 0;
        b.efficiency = 0;
        continue;
      }

      if (b.type === 'common_house') {
        population += b.inhabitants;
        continue;
      }

      if (def.isSanctuary) {
        if (b.completed) {
          completedSanctCount++;
          b.workersNeeded = 0;
          b.workersAssigned = 0;
          b.efficiency = 1;
          continue;
        }
        b.workersNeeded = def.workers;
      }

      if (b.workersNeeded <= 0) continue;
      if (!b.hasRoadAccess) {
        b.workersAssigned = 0;
        b.efficiency = 0;
        continue;
      }

      // Sous-passes : Services vitaux (1) -> Chaîne alimentaire Blé (2a) -> Industrie/Négoce (2b) -> Culture/Impôts/Chantiers (3)
      if (def.priority === 1) {
        g0.push(b);
      } else if (def.priority === 2) {
        if (ESSENTIAL_FOOD_TYPES.has(b.type)) g1.push(b);
        else g2.push(b);
      } else if (def.priority === 3) {
        g3.push(b);
      }
    }

    const workforce = Math.floor(population * WORKFORCE_RATIO);
    let remaining = workforce;
    let totalNeeded = 0;
    let totalEmployed = 0;

    for (let gi = 0; gi < 4; gi++) {
      const group = this._wfGroups[gi];
      const glen = group.length;
      if (glen === 0) continue;

      let tierNeed = 0;
      for (let i = 0; i < glen; i++) tierNeed += group[i].workersNeeded;
      totalNeeded += tierNeed;
      if (tierNeed === 0) continue;

      if (remaining >= tierNeed) {
        for (let i = 0; i < glen; i++) {
          const b = group[i];
          b.workersAssigned = b.workersNeeded;
          b.efficiency = 1;
          totalEmployed += b.workersAssigned;
        }
        remaining -= tierNeed;
      } else if (remaining > 0) {
        const ratio = remaining / tierNeed;
        let used = 0;
        for (let i = 0; i < glen; i++) {
          const b = group[i];
          const alloc = Math.min(b.workersNeeded, Math.floor(b.workersNeeded * ratio));
          b.workersAssigned = alloc;
          used += alloc;
        }
        let leftover = remaining - used;
        for (let i = 0; i < glen && leftover > 0; i++) {
          const b = group[i];
          if (b.workersAssigned < b.workersNeeded) {
            b.workersAssigned++;
            leftover--;
            used++;
          }
        }
        for (let i = 0; i < glen; i++) {
          const b = group[i];
          b.efficiency =
            b.workersAssigned > 0
              ? Math.max(0.25, b.workersAssigned / b.workersNeeded)
              : 0;
          totalEmployed += b.workersAssigned;
        }
        remaining = 0;
      } else {
        for (let i = 0; i < glen; i++) {
          const b = group[i];
          b.workersAssigned = 0;
          b.efficiency = 0;
        }
      }
    }

    this._wfPopSnapshot = population;
    this._wfRuinedSnapshot = ruinedCount;
    this._wfSanctSnapshot = completedSanctCount;

    this.stats.workforce = workforce;
    this.stats.workersNeeded = totalNeeded;
    this.stats.workersEmployed = totalEmployed;
    this.stats.unemployed = Math.max(0, workforce - totalEmployed);
  }

  updateStats() {
    let population = 0;
    let maxPopulation = 0;
    let foodInGranaries = 0;
    let wheatInGranaries = 0;
    let fishInGranaries = 0;
    let gameInGranaries = 0;
    let woolInStorehouses = 0;
    let oilInStorehouses = 0;
    let marbleInStorehouses = 0;
    let ruinedCount = 0;
    let nobleHouses = 0;
    let completedSanctuaries = 0;

    const buildings = this.buildings;
    for (let i = 0; i < buildings.length; i++) {
      const b = buildings[i];
      if (b.ruined) {
        ruinedCount++;
        continue;
      }
      if (b.type === 'common_house') {
        population += b.inhabitants;
        if (b.level >= 4) nobleHouses++;
        const tier = HOUSE_TIERS[b.level] || HOUSE_TIERS[0];
        maxPopulation += Math.max(tier.maxPop, b.level === 0 ? HOUSE_TIERS[1].maxPop : tier.maxPop);
      } else if (b.type === 'granary') {
        syncGranaryStock(b);
        wheatInGranaries += b.stocks.wheat || 0;
        fishInGranaries += b.stocks.fish || 0;
        gameInGranaries += b.stocks.game || 0;
        foodInGranaries += b.stock;
      } else if (b.type === 'storehouse' && b.stocks) {
        woolInStorehouses += b.stocks.wool || 0;
        oilInStorehouses += b.stocks.olive_oil || 0;
        marbleInStorehouses += b.stocks.marble || 0;
      } else if (b.completed && BUILDINGS[b.type].isSanctuary) {
        completedSanctuaries++;
      }
    }

    this._ruinedCount = ruinedCount;
    this._nobleHouseCount = nobleHouses;
    this._completedSanctCount = completedSanctuaries;

    this.stats.population = population;
    this.stats.maxPopulation = maxPopulation;
    this.stats.foodInGranaries = foodInGranaries;
    this.stats.wheatInGranaries = wheatInGranaries;
    this.stats.fishInGranaries = fishInGranaries;
    this.stats.gameInGranaries = gameInGranaries;
    this.stats.woolInStorehouses = woolInStorehouses;
    this.stats.oilInStorehouses = oilInStorehouses;
    this.stats.marbleInStorehouses = marbleInStorehouses;
  }

  step(rawDt) {
    if (this.paused || rawDt <= 0) return;
    const dt = Math.min(rawDt, 0.5);
    this.time += dt;

    // 1. Calendrier & salaires mensuels
    this.monthTimer += dt;
    while (this.monthTimer >= MONTH_DURATION) {
      this.monthTimer -= MONTH_DURATION;
      this.monthIndex++;
      this.totalMonthsElapsed++;
      if (this.monthIndex >= GREEK_MONTHS.length) {
        this.monthIndex = 0;
        this.year--;
      }
      const wages = Math.round(this.stats.workersEmployed * WAGE_PER_WORKER_MONTH);
      if (wages > 0) {
        this.drachmae = Math.max(DEBT_FLOOR, this.drachmae - wages);
        this.totalWagesPaid += wages;
      }
      this.lastMonthNet = this.monthTaxesAccum - wages;
      this.monthTaxesAccum = 0;
      this.checkTreasuryAlert();
    }

    // 2. Main-d'œuvre
    this.updateWorkforce(false);

    // 3. Immigration & Caravanes marchandes
    this.immigrantTimer -= dt;
    if (this.immigrantTimer <= 0) {
      this.immigrantTimer = 2.6;
      this.trySpawnImmigrant();
    }

    this.tradeTimer -= dt;
    if (this.tradeTimer <= 0) {
      const dispatched = this.trySpawnTradeCaravan();
      let activePosts = 0;
      for (let i = 0; i < this.buildings.length; i++) {
        const b = this.buildings[i];
        if (b.type === 'trading_post' && !b.ruined && b.hasRoadAccess && b.efficiency > 0) {
          activePosts++;
        }
      }
      this.tradeTimer = dispatched ? Math.max(6.0, 18.0 / Math.max(1, activePosts)) : 3.0;
    }

    // 4. Bâtiments
    const buildings = this.buildings;
    for (let i = 0; i < buildings.length; i++) {
      const b = buildings[i];
      if (b.ruined) continue;
      this.updateBuilding(b, dt);
    }

    // 5. Promeneurs
    for (let i = this.walkers.length - 1; i >= 0; i--) {
      const w = this.walkers[i];
      if (!w) continue;
      this.updateWalker(w, dt);
    }

    // 6. Textes flottants
    for (let i = this.floatingTexts.length - 1; i >= 0; i--) {
      const ft = this.floatingTexts[i];
      ft.age += dt;
      if (ft.age >= ft.duration) {
        this.floatingTexts.splice(i, 1);
      }
    }

    this.updateStats();
    if (
      this.stats.population !== this._wfPopSnapshot ||
      this._ruinedCount !== this._wfRuinedSnapshot ||
      this._completedSanctCount !== this._wfSanctSnapshot
    ) {
      this.updateWorkforce(true);
    }

    // 7. Vérification Victoire d'épisode (O(1) sans allocation)
    if (
      !this.victoryReached &&
      this.stats.population >= 160 &&
      this._nobleHouseCount >= 4 &&
      (this.drachmae >= 3000 || this.stats.totalTradeRevenue >= 120) &&
      this._completedSanctCount >= 1
    ) {
      this.victoryReached = true;
      this.pushNotification(
        'success',
        'VICTOIRE ! Olympia rayonne sur toute la Grèce antique — vous êtes Le Maître de l’Olympe !'
      );
      this.emitEvent('victory');
    }
  }

  trySpawnImmigrant() {
    if (!isRoadTile(this, this.entryTile.gx, this.entryTile.gy)) return;

    const targetedHouseIds = new Set(
      this.walkers.filter((w) => w.type === 'immigrant').map((w) => w.targetBuildingId)
    );

    const candidateHouses = this.buildings.filter((b) => {
      if (b.type !== 'common_house' || b.ruined || !b.hasRoadAccess) return false;
      if (targetedHouseIds.has(b.id)) return false;
      const cap = b.level === 0 ? HOUSE_TIERS[1].maxPop : HOUSE_TIERS[b.level].maxPop;
      return b.inhabitants < cap;
    });

    if (candidateHouses.length === 0) return;
    candidateHouses.sort((a, b) => a.level - b.level || a.inhabitants - b.inhabitants);

    for (const house of candidateHouses) {
      const roadTargets = getRoadTilesWithinDistance(
        this,
        house.gx,
        house.gy,
        house.w,
        house.h,
        BUILDINGS.common_house.maxRoadDist
      );
      if (roadTargets.length === 0) continue;

      const path = findRoadPath(this, this.entryTile, roadTargets, { ignoreRoadblocks: true });
      if (!path) continue;

      const cap = house.level === 0 ? HOUSE_TIERS[1].maxPop : HOUSE_TIERS[house.level].maxPop;
      const needed = Math.min(8, cap - house.inhabitants);
      this.spawnTargetedWalker('immigrant', this.entryTile, path, {
        targetBuildingId: house.id,
        cargo: needed,
      });
      return;
    }
  }

  getCityStock(resource) {
    if (isFoodResource(resource)) {
      return this.buildings
        .filter((b) => b.type === 'granary' && !b.ruined && b.hasRoadAccess)
        .reduce((sum, b) => {
          syncGranaryStock(b);
          return sum + (b.stocks[resource] || 0);
        }, 0);
    }
    return this.buildings
      .filter((b) => b.type === 'storehouse' && !b.ruined && b.hasRoadAccess && b.stocks)
      .reduce((sum, b) => sum + (b.stocks[resource] || 0), 0);
  }

  getCityFreeSpace(resource) {
    if (isFoodResource(resource)) {
      return this.buildings
        .filter((b) => b.type === 'granary' && !b.ruined && b.hasRoadAccess)
        .reduce((sum, b) => sum + Math.max(0, BUILDINGS.granary.storageCap - syncGranaryStock(b)), 0);
    }
    return this.buildings
      .filter((b) => b.type === 'storehouse' && !b.ruined && b.hasRoadAccess && b.stocks)
      .reduce((sum, b) => sum + getStorehouseFreeSpaceFor(b, resource), 0);
  }

  trySpawnTradeCaravan() {
    if (!isRoadTile(this, this.entryTile.gx, this.entryTile.gy)) return false;

    const posts = this.buildings.filter(
      (b) => b.type === 'trading_post' && !b.ruined && b.hasRoadAccess && b.efficiency > 0 && !b.activeWalkerId
    );
    if (posts.length === 0) return false;

    // Sélection équitable en tourniquet (round-robin) parmi tous les ordres actifs faisables
    let chosenOrder = null;
    let chosenIdx = -1;
    const count = TRADABLE_RESOURCES.length;
    const startIdx = ((this.tradeOrderCursor || 0) % count + count) % count;

    for (let offset = 0; offset < count; offset++) {
      const idx = (startIdx + offset) % count;
      const res = TRADABLE_RESOURCES[idx];
      const mode = this.tradeOrders[res];
      if (!mode || mode === 'none') continue;
      const offer = getBestTradeOffer(res, mode);
      if (!offer) continue;

      if (mode === 'export' && this.getCityStock(res) >= 1) {
        chosenOrder = { resource: res, mode, price: offer.price, cityName: offer.city.name };
        chosenIdx = idx;
        break;
      }
      if (mode === 'import' && this.getCityFreeSpace(res) >= 1 && this.drachmae >= offer.price) {
        chosenOrder = { resource: res, mode, price: offer.price, cityName: offer.city.name };
        chosenIdx = idx;
        break;
      }
    }

    if (!chosenOrder) return false;

    // Rotation équitable entre plusieurs Comptoirs de commerce actifs
    const postStart = ((this.tradePostCursor || 0) % posts.length + posts.length) % posts.length;
    for (let pOffset = 0; pOffset < posts.length; pOffset++) {
      const pIdx = (postStart + pOffset) % posts.length;
      const post = posts[pIdx];
      const pRoads = getAdjacentRoadTiles(this, post.gx, post.gy, post.w, post.h);
      if (pRoads.length === 0) continue;
      const path = findRoadPath(this, this.entryTile, pRoads, { ignoreRoadblocks: true });
      if (!path) continue;

      const w = this.spawnTargetedWalker('trade_caravan', this.entryTile, path, {
        homeBuildingId: post.id,
        targetBuildingId: post.id,
        cargo: 0,
        resource: chosenOrder.resource,
      });
      w.tradeAction = chosenOrder;
      post.activeWalkerId = w.id;
      this.tradeOrderCursor = (chosenIdx + 1) % count;
      this.tradePostCursor = (pIdx + 1) % posts.length;
      return true;
    }
    return false;
  }

  executeTradeAtPost(post, tradeAction) {
    if (!post || post.ruined || !tradeAction) return;
    const { resource, mode, price, cityName } = tradeAction;
    const maxQty = 4;

    if (mode === 'export') {
      let remaining = maxQty;
      let sold = 0;
      if (isFoodResource(resource)) {
        for (const g of this.buildings) {
          if (g.type !== 'granary' || g.ruined || !g.hasRoadAccess || remaining <= 0) continue;
          syncGranaryStock(g);
          const avail = g.stocks[resource] || 0;
          if (avail <= 0) continue;
          const take = Math.min(remaining, avail);
          g.stocks[resource] = avail - take;
          syncGranaryStock(g);
          remaining -= take;
          sold += take;
        }
      } else {
        for (const s of this.buildings) {
          if (s.type !== 'storehouse' || s.ruined || !s.hasRoadAccess || !s.stocks || remaining <= 0) continue;
          const avail = s.stocks[resource] || 0;
          if (avail <= 0) continue;
          const take = Math.min(remaining, avail);
          s.stocks[resource] = avail - take;
          remaining -= take;
          sold += take;
        }
      }
      if (sold > 0) {
        const gain = sold * price;
        this.drachmae += gain;
        this.stats.totalTradeRevenue += gain;
        this.monthTaxesAccum += gain;
        this.addFloatingText(
          post.gx + post.w * 0.5,
          post.gy + post.h * 0.5,
          `+${gain} Dr (${cityName})`,
          '#b57c18'
        );
        this.emitEvent('coin');
      }
    } else if (mode === 'import') {
      const affordable = Math.floor(Math.max(0, this.drachmae) / price);
      let remaining = Math.min(maxQty, affordable);
      let bought = 0;
      if (isFoodResource(resource)) {
        for (const g of this.buildings) {
          if (g.type !== 'granary' || g.ruined || !g.hasRoadAccess || remaining <= 0) continue;
          const put = addFoodToGranary(g, resource, remaining);
          remaining -= put;
          bought += put;
        }
      } else {
        for (const s of this.buildings) {
          if (s.type !== 'storehouse' || s.ruined || !s.hasRoadAccess || !s.stocks || remaining <= 0) continue;
          const space = getStorehouseFreeSpaceFor(s, resource);
          const put = Math.min(remaining, space);
          s.stocks[resource] = (s.stocks[resource] || 0) + put;
          remaining -= put;
          bought += put;
        }
      }
      if (bought > 0) {
        const cost = bought * price;
        this.drachmae -= cost;
        this.stats.totalTradeSpent += cost;
        this.monthTaxesAccum -= cost;
        this.addFloatingText(
          post.gx + post.w * 0.5,
          post.gy + post.h * 0.5,
          `-${cost} Dr (Import ${RESOURCE_LABELS[resource]})`,
          '#1d5d8a'
        );
        this.emitEvent('coin');
      }
    }
  }

  updateBuilding(b, dt) {
    const def = BUILDINGS[b.type];

    if (b.blessedTimer > 0) {
      b.blessedTimer = Math.max(0, b.blessedTimer - dt);
      if (b.blessedTimer === 0) b.blessedBy = null;
    }

    // Usure / maintenance (C5 : nettoyage des références promeneurs au passage en ruines)
    if (def.wearable && !(b.type === 'common_house' && b.level === 0)) {
      const wearRate = b.type === 'common_house' && b.level <= 1 ? 0.28 : 0.45;
      b.damage += wearRate * dt;
      if (b.damage >= 100) {
        b.damage = 100;
        b.ruined = true;
        b.inhabitants = 0;
        b.stock = 0;
        if (b.stocks) {
          for (const key of Object.keys(b.stocks)) {
            b.stocks[key] = 0;
          }
        }
        b.workersAssigned = 0;
        b.efficiency = 0;
        b.activeWalkerId = null;
        b.activeBuyerId = null;
        b.blessedTimer = 0;
        b.blessedBy = null;
        for (let i = this.walkers.length - 1; i >= 0; i--) {
          if (this.walkers[i].homeBuildingId === b.id) {
            this.removeWalker(this.walkers[i]);
          }
        }
        this.markTerrainDirty(b.gx - 1, b.gy - 1, b.gx + b.w, b.gy + b.h);
        this.recomputeAppeal();
        this.recomputeGroveBonuses();
        this.pushNotification(
          'danger',
          `Effondrement ! ${def.name} est tombé en ruines faute de maintenance.`
        );
        return;
      }
    }

    if (b.type === 'common_house') {
      this.updateHouse(b, dt);
      return;
    }

    if (b.dispatchCooldown > 0) {
      b.dispatchCooldown = Math.max(0, b.dispatchCooldown - dt);
    }

    if (!b.hasRoadAccess) return;

    // Sanctuaires Olympiens : livraisons de Marbre (nécessite ouvriers) puis invocation du Dieu (permanente une fois achevé)
    if (def.isSanctuary) {
      if (!b.completed) {
        if (b.efficiency <= 0) return;
        if (!b.activeBuyerId && b.dispatchCooldown <= 0) {
          const adjRoads = getAdjacentRoadTiles(this, b.gx, b.gy, b.w, b.h);
          if (adjRoads.length === 0) return;
          const sent = this.tryDispatchSanctuaryBuilder(b, adjRoads);
          if (!sent) b.dispatchCooldown = 1.5;
        }
        return;
      }

      const godRate = Math.max(0.5, b.efficiency);
      b.spawnCooldown = Math.max(0, b.spawnCooldown - dt * godRate);
      if (!b.activeWalkerId && b.spawnCooldown <= 0) {
        const adjRoads = getAdjacentRoadTiles(this, b.gx, b.gy, b.w, b.h);
        if (adjRoads.length === 0) return;
        const startRoad = this.pickPatrolStartRoad(adjRoads);
        const god = this.spawnPatrolWalker(def.godType, startRoad, b.id, 0);
        god.blessCount = 0;
        b.activeWalkerId = god.id;
        b.spawnCooldown = def.patrolCooldown;
      }
      return;
    }

    if (b.efficiency <= 0) return;

    // Producteurs (bonus Zeus +40% / Athéna +50% sur Pressoirs & Bergeries + bonus Oliveraies sur Pressoirs)
    if (def.produces) {
      let blessMult = 1;
      if (b.blessedTimer > 0) {
        if (b.blessedBy === 'athena' && (b.type === 'olive_press' || b.type === 'sheep_farm')) {
          blessMult = 1.5;
        } else if (b.blessedBy === 'zeus') {
          blessMult = 1.4;
        }
      }
      const groveMult = b.type === 'olive_press' ? 1 + (b.groveBonus || 0) : 1;
      const resourceMult =
        b.type === 'fishery' || b.type === 'hunting_lodge' ? 1 + (b.resourceBonus || 0) : 1;
      if (b.stock < def.storageCap) {
        b.prodProgress += (dt / def.produceInterval) * b.efficiency * blessMult * groveMult * resourceMult;
        while (b.prodProgress >= 1 && b.stock < def.storageCap) {
          b.prodProgress -= 1;
          b.stock++;
          if (def.produces === RESOURCE.WHEAT) this.stats.totalWheatProduced++;
          else if (def.produces === RESOURCE.FISH) this.stats.totalFishProduced++;
          else if (def.produces === RESOURCE.GAME) this.stats.totalGameProduced++;
          else if (def.produces === RESOURCE.WOOL) this.stats.totalWoolProduced++;
          else if (def.produces === RESOURCE.OLIVE_OIL) this.stats.totalOilProduced++;
          else if (def.produces === RESOURCE.MARBLE) this.stats.totalMarbleProduced++;
        }
      }

      const minDispatch = Math.min(4, def.batchSize);
      if (b.stock >= minDispatch && !b.activeWalkerId && b.dispatchCooldown <= 0) {
        const adjRoads = getAdjacentRoadTiles(this, b.gx, b.gy, b.w, b.h);
        if (adjRoads.length === 0) return;
        const sent = this.tryDispatchProducerCarrier(b, adjRoads, def.produces);
        if (!sent) b.dispatchCooldown = 1.5;
      }
      return;
    }

    // Agoras (prend en compte la cargaison en cours de patrouille pour éviter tout sur-achat destructif)
    if (def.isAgora) {
      let adjRoads = null;
      if (
        !b.activeBuyerId &&
        b.dispatchCooldown <= 0 &&
        this.getAgoraEffectiveStock(b) < def.buyThreshold
      ) {
        adjRoads = getAdjacentRoadTiles(this, b.gx, b.gy, b.w, b.h);
        if (adjRoads.length === 0) return;
        const sent = this.tryDispatchAgoraBuyer(b, adjRoads, def.agoraResource);
        if (!sent) b.dispatchCooldown = 1.5;
      }
      b.spawnCooldown = Math.max(0, b.spawnCooldown - dt * b.efficiency);
      if (b.stock >= 1 && !b.activeWalkerId && b.spawnCooldown <= 0) {
        if (!adjRoads) adjRoads = getAdjacentRoadTiles(this, b.gx, b.gy, b.w, b.h);
        if (adjRoads.length === 0) return;
        const startRoad = this.pickPatrolStartRoad(adjRoads);
        const take = Math.min(10, b.stock);
        b.stock -= take;
        const w = this.spawnPatrolWalker(def.patrolWalker, startRoad, b.id, take, def.agoraResource);
        b.activeWalkerId = w.id;
        b.spawnCooldown = def.patrolCooldown;
      }
      return;
    }

    // Services & Culture en patrouille
    if (def.patrolWalker) {
      b.spawnCooldown = Math.max(0, b.spawnCooldown - dt * b.efficiency);
      if (!b.activeWalkerId && b.spawnCooldown <= 0) {
        const adjRoads = getAdjacentRoadTiles(this, b.gx, b.gy, b.w, b.h);
        if (adjRoads.length === 0) return;
        const startRoad = this.pickPatrolStartRoad(adjRoads);
        const w = this.spawnPatrolWalker(def.patrolWalker, startRoad, b.id, 0);
        b.activeWalkerId = w.id;
        b.spawnCooldown = def.patrolCooldown;
      }
    }
  }

  tryDispatchSanctuaryBuilder(sanctuary, adjRoads) {
    const sources = this.buildings.filter(
      (b) => b.type === 'storehouse' && !b.ruined && b.stocks && (b.stocks.marble || 0) > 0
    );
    if (sources.length === 0) return false;

    let best = null;
    for (const src of sources) {
      const sRoads = getAdjacentRoadTiles(this, src.gx, src.gy, src.w, src.h);
      if (sRoads.length === 0) continue;
      for (const start of adjRoads) {
        const path = findRoadPath(this, start, sRoads, { ignoreRoadblocks: true });
        if (path && (!best || path.length < best.path.length)) {
          best = { src, start, path };
        }
      }
    }

    if (!best) return false;
    const w = this.spawnTargetedWalker('sanctuary_builder', best.start, best.path, {
      homeBuildingId: sanctuary.id,
      targetBuildingId: best.src.id,
      cargo: 0,
      resource: RESOURCE.MARBLE,
    });
    sanctuary.activeBuyerId = w.id;
    return true;
  }

  updateHouse(house, dt) {
    if (house.level > 0 && house.inhabitants > 0) {
      house.water = Math.max(0, house.water - 0.75 * dt);
      const foodDecay = Math.min(1.05, 0.02 * house.inhabitants);
      house.food = Math.max(0, house.food - foodDecay * dt);
      if (house.level >= 3) {
        house.hygiene = Math.max(0, house.hygiene - 0.85 * dt);
      }
      if (house.level >= 4) {
        house.wool = Math.max(0, house.wool - 0.32 * dt);
      }
      if (house.level >= 5) {
        house.oil = Math.max(0, house.oil - 0.28 * dt);
      }
      house.culture = Math.max(0, house.culture - 0.65 * dt);
      house.cultureTimers.philosophy = Math.max(0, house.cultureTimers.philosophy - dt);
      house.cultureTimers.athletics = Math.max(0, house.cultureTimers.athletics - dt);
      house.cultureTimers.drama = Math.max(0, house.cultureTimers.drama - dt);
    }

    const disciplines = countActiveDisciplines(house);
    let targetLevel = 0;
    if (house.inhabitants > 0) {
      targetLevel = 1;
      for (let lvl = 2; lvl < HOUSE_TIERS.length; lvl++) {
        const req = HOUSE_TIERS[lvl];
        if (
          house.water >= req.reqWater &&
          house.food >= req.reqFood &&
          house.wool >= req.reqWool &&
          house.oil >= req.reqOil &&
          house.hygiene >= req.reqHygiene &&
          house.culture >= req.reqCulture &&
          disciplines >= req.reqDisciplines &&
          house.appeal >= req.reqAppeal
        ) {
          targetLevel = lvl;
        } else {
          break;
        }
      }
    }

    if (house.level === 0 && house.inhabitants > 0) {
      house.level = 1;
      house.evolutionTimer = 0;
    } else if (targetLevel > house.level) {
      house.evolutionTimer = Math.max(0, house.evolutionTimer) + dt;
      if (house.evolutionTimer >= 4.0) {
        house.level++;
        house.evolutionTimer = 0;
        const tier = HOUSE_TIERS[house.level];
        this.addFloatingText(
          house.gx + house.w * 0.5,
          house.gy + house.h * 0.5,
          `${tier.name} !`,
          house.level >= 5 ? '#9d6a12' : '#1d5d8a'
        );
        this.emitEvent('upgrade', { level: house.level });
        if (house.level >= 4) {
          this.pushNotification('success', `Une demeure atteint le rang : ${tier.name} !`);
        }
      }
    } else if (targetLevel < house.level) {
      house.evolutionTimer = Math.min(0, house.evolutionTimer) - dt;
      if (house.evolutionTimer <= -8.0) {
        house.level = Math.max(1, house.level - 1);
        house.evolutionTimer = 0;
        const cap = HOUSE_TIERS[house.level].maxPop;
        house.inhabitants = Math.min(house.inhabitants, cap);
      }
    } else {
      if (house.evolutionTimer > 0) house.evolutionTimer = Math.max(0, house.evolutionTimer - dt);
      if (house.evolutionTimer < 0) house.evolutionTimer = Math.min(0, house.evolutionTimer + dt);
    }

    if (house.level >= 1 && house.hasRoadAccess && targetLevel >= house.level) {
      const cap = HOUSE_TIERS[house.level].maxPop;
      if (house.inhabitants < cap && (house.level === 1 || house.water >= 15)) {
        house.growthProgress += dt * 0.85;
        while (house.growthProgress >= 1 && house.inhabitants < cap) {
          house.growthProgress -= 1;
          house.inhabitants++;
        }
      }
    }
  }

  tryDispatchProducerCarrier(producer, adjRoads, resource) {
    const isFood = isFoodResource(resource);
    const def = BUILDINGS[producer.type];
    const amount = Math.min(def.batchSize, producer.stock);
    if (amount <= 0) return false;

    const destinations = this.buildings.filter((b) => {
      if (b.ruined) return false;
      if (isFood) return b.type === 'granary' && syncGranaryStock(b) < BUILDINGS.granary.storageCap;
      return b.type === 'storehouse' && getStorehouseFreeSpaceFor(b, resource) > 0;
    });
    if (destinations.length === 0) return false;

    let bestFull = null;
    let bestPartial = null;
    for (const dest of destinations) {
      const dRoads = getAdjacentRoadTiles(this, dest.gx, dest.gy, dest.w, dest.h);
      if (dRoads.length === 0) continue;
      const space = isFood
        ? Math.max(0, BUILDINGS.granary.storageCap - syncGranaryStock(dest))
        : getStorehouseFreeSpaceFor(dest, resource);
      if (space <= 0) continue;
      for (const start of adjRoads) {
        const path = findRoadPath(this, start, dRoads, { ignoreRoadblocks: true });
        if (!path) continue;
        if (space >= amount) {
          if (!bestFull || path.length < bestFull.path.length) {
            bestFull = { dest, start, path, space };
          }
        } else if (!bestPartial || path.length < bestPartial.path.length) {
          bestPartial = { dest, start, path, space };
        }
      }
    }

    const best = bestFull || bestPartial;
    if (!best) return false;
    const load = Math.min(amount, best.space);
    if (load <= 0) return false;
    producer.stock -= load;
    const walkerType =
      resource === RESOURCE.WHEAT
        ? 'wheat_carrier'
        : resource === RESOURCE.FISH
          ? 'fish_carrier'
          : resource === RESOURCE.GAME
            ? 'hunter'
            : 'goods_carrier';
    const w = this.spawnTargetedWalker(walkerType, best.start, best.path, {
      homeBuildingId: producer.id,
      targetBuildingId: best.dest.id,
      cargo: load,
      resource,
    });
    producer.activeWalkerId = w.id;
    return true;
  }

  getAgoraEffectiveStock(agora) {
    if (!agora || agora.ruined) return 0;
    let total = agora.stock || 0;
    for (const w of this.walkers) {
      if (w.homeBuildingId === agora.id && w.cargo > 0) {
        total += w.cargo;
      }
    }
    return total;
  }

  tryDispatchAgoraBuyer(agora, adjRoads, resource) {
    const isFood = isFoodResource(resource);
    const sources = this.buildings.filter((b) => {
      if (b.ruined) return false;
      if (isFood) return b.type === 'granary' && syncGranaryStock(b) > 0;
      return b.type === 'storehouse' && b.stocks && (b.stocks[resource] || 0) > 0;
    });
    if (sources.length === 0) return false;

    let best = null;
    for (const src of sources) {
      const sRoads = getAdjacentRoadTiles(this, src.gx, src.gy, src.w, src.h);
      if (sRoads.length === 0) continue;
      for (const start of adjRoads) {
        const path = findRoadPath(this, start, sRoads, { ignoreRoadblocks: true });
        if (path && (!best || path.length < best.path.length)) {
          best = { src, start, path };
        }
      }
    }

    if (!best) return false;
    const w = this.spawnTargetedWalker('agora_buyer', best.start, best.path, {
      homeBuildingId: agora.id,
      targetBuildingId: best.src.id,
      cargo: 0,
      resource,
    });
    agora.activeBuyerId = w.id;
    return true;
  }

  spawnPatrolWalker(type, startRoad, homeBuildingId, cargo = 0, resource = null) {
    const def = WALKERS[type];
    const w = {
      id: this.nextWalkerId++,
      type,
      mode: 'patrol',
      state: 'patrol',
      gx: startRoad.gx,
      gy: startRoad.gy,
      wx: startRoad.gx + 0.5,
      wy: startRoad.gy + 0.5,
      prevTile: null,
      nextTile: null,
      moveProgress: 0,
      stepsLeft: def.maxSteps,
      path: null,
      pathIndex: 0,
      homeBuildingId,
      targetBuildingId: null,
      cargo,
      resource,
      facing: 1,
    };
    this.walkers.push(w);
    this.applyPatrolEffectAt(w, startRoad.gx, startRoad.gy);
    return w;
  }

  spawnTargetedWalker(
    type,
    startRoad,
    path,
    { homeBuildingId = null, targetBuildingId = null, cargo = 0, resource = null }
  ) {
    const w = {
      id: this.nextWalkerId++,
      type,
      mode: 'targeted',
      state: 'outbound',
      gx: startRoad.gx,
      gy: startRoad.gy,
      wx: startRoad.gx + 0.5,
      wy: startRoad.gy + 0.5,
      prevTile: null,
      nextTile: path.length > 1 ? path[1] : null,
      moveProgress: 0,
      stepsLeft: 0,
      path,
      pathIndex: 1,
      homeBuildingId,
      targetBuildingId,
      cargo,
      resource,
      facing: 1,
    };
    this.walkers.push(w);
    return w;
  }

  removeWalker(w) {
    const home = w.homeBuildingId ? this.getBuildingById(w.homeBuildingId) : null;
    if (home) {
      if (home.activeWalkerId === w.id) home.activeWalkerId = null;
      if (home.activeBuyerId === w.id) home.activeBuyerId = null;
    }
    const idx = this.walkers.indexOf(w);
    if (idx !== -1) {
      this.walkers.splice(idx, 1);
    }
  }

  routeWalkerToBuilding(w, buildingId, ignoreRoadblocks = true) {
    const target = this.getBuildingById(buildingId);
    if (!target || target.ruined) return false;
    const roadTargets =
      target.type === 'common_house'
        ? getRoadTilesWithinDistance(this, target.gx, target.gy, target.w, target.h, 2)
        : getAdjacentRoadTiles(this, target.gx, target.gy, target.w, target.h);
    if (roadTargets.length === 0) return false;

    const path = findRoadPath(this, { gx: w.gx, gy: w.gy }, roadTargets, { ignoreRoadblocks });
    if (!path) return false;

    w.path = path;
    w.pathIndex = 1;
    w.nextTile = path.length > 1 ? path[1] : null;
    w.moveProgress = 0;
    return true;
  }

  updateWalker(w, dt) {
    const def = WALKERS[w.type];

    if (!w.nextTile) {
      if (w.mode === 'patrol' && w.state === 'patrol') {
        const isVendorEmpty =
          (w.type === 'market_lady' || w.type === 'wool_lady' || w.type === 'oil_lady') &&
          w.cargo <= 0;
        if (w.stepsLeft <= 0 || isVendorEmpty) {
          w.state = 'returning';
          const ok = this.routeWalkerToBuilding(w, w.homeBuildingId, true);
          if (!ok) {
            this.removeWalker(w);
            return;
          }
          if (!w.nextTile) {
            this.onWalkerArrived(w);
            return;
          }
        } else {
          const next = chooseNextPatrolStep(this, { gx: w.gx, gy: w.gy }, w.prevTile, this.rng);
          if (!next) {
            w.state = 'returning';
            const ok = this.routeWalkerToBuilding(w, w.homeBuildingId, true);
            if (!ok) {
              this.removeWalker(w);
              return;
            }
            if (!w.nextTile) {
              this.onWalkerArrived(w);
              return;
            }
          } else {
            w.nextTile = next;
          }
        }
      } else {
        this.onWalkerArrived(w);
        return;
      }
    }

    if (!w.nextTile) return;

    if (!isRoadTile(this, w.nextTile.gx, w.nextTile.gy)) {
      this.handleRoadDemolished(w.nextTile.gx, w.nextTile.gy);
      return;
    }

    // Si un barrage routier vient d'être posé devant un patrouilleur en plein pas, le rediriger immédiatement
    if (
      w.mode === 'patrol' &&
      w.state === 'patrol' &&
      hasRoadblock(this, w.nextTile.gx, w.nextTile.gy)
    ) {
      w.nextTile = null;
      w.moveProgress = 0;
      w.wx = w.gx + 0.5;
      w.wy = w.gy + 0.5;
      const alt = chooseNextPatrolStep(this, { gx: w.gx, gy: w.gy }, w.prevTile, this.rng);
      if (alt) {
        w.nextTile = alt;
      } else {
        w.state = 'returning';
        const ok = this.routeWalkerToBuilding(w, w.homeBuildingId, true);
        if (!ok) {
          this.removeWalker(w);
        } else if (!w.nextTile) {
          this.onWalkerArrived(w);
        }
      }
      return;
    }

    const stepDelta = def.speed * dt;
    w.moveProgress += stepDelta;

    const dx = w.nextTile.gx - w.gx;
    const dy = w.nextTile.gy - w.gy;
    if (dx - dy !== 0) {
      w.facing = dx - dy > 0 ? 1 : -1;
    }

    if (w.moveProgress >= 1) {
      w.prevTile = { gx: w.gx, gy: w.gy };
      w.gx = w.nextTile.gx;
      w.gy = w.nextTile.gy;
      w.wx = w.gx + 0.5;
      w.wy = w.gy + 0.5;
      w.moveProgress = 0;
      w.nextTile = null;

      if (w.mode === 'patrol' && w.state === 'patrol') {
        w.stepsLeft--;
        this.applyPatrolEffectAt(w, w.gx, w.gy);
      } else if (Array.isArray(w.path)) {
        w.pathIndex++;
        if (w.pathIndex < w.path.length) {
          w.nextTile = w.path[w.pathIndex];
        } else {
          this.onWalkerArrived(w);
        }
      }
    } else {
      const t = Math.max(0, Math.min(1, w.moveProgress));
      w.wx = w.gx + dx * t + 0.5;
      w.wy = w.gy + dy * t + 0.5;
    }
  }

  deliverMarbleToSanctuary(sanctuary, amount) {
    if (!sanctuary || sanctuary.ruined || sanctuary.completed || amount <= 0) return;
    sanctuary.marbleDelivered = Math.min(sanctuary.marbleNeeded, sanctuary.marbleDelivered + amount);
    this.addFloatingText(
      sanctuary.gx + sanctuary.w * 0.5,
      sanctuary.gy + sanctuary.h * 0.5,
      `Marbre ${sanctuary.marbleDelivered}/${sanctuary.marbleNeeded}`,
      '#1d5d8a'
    );
    if (sanctuary.marbleDelivered >= sanctuary.marbleNeeded) {
      sanctuary.completed = true;
      sanctuary.workersNeeded = 0;
      sanctuary.workersAssigned = 0;
      sanctuary.efficiency = 1;
      sanctuary.spawnCooldown = 0.25;
      const def = BUILDINGS[sanctuary.type];
      this.recomputeAppeal();
      this.pushNotification(
        'success',
        `Gloire ! Le ${def.name} est achevé — la divinité descend arpenter les rues d’Olympia !`
      );
      this.addFloatingText(
        sanctuary.gx + sanctuary.w * 0.5,
        sanctuary.gy + sanctuary.h * 0.5,
        sanctuary.type === 'sanctuary_zeus' ? '⚡ Zeus veille !' : '🦉 Athéna veille !',
        '#b57c18'
      );
      this.emitEvent('sanctuary_complete', { type: sanctuary.type });
    }
  }

  onWalkerArrived(w) {
    if (w.type === 'immigrant') {
      const house = this.getBuildingById(w.targetBuildingId);
      if (house && !house.ruined) {
        const cap = house.level === 0 ? HOUSE_TIERS[1].maxPop : HOUSE_TIERS[house.level].maxPop;
        const added = Math.min(w.cargo, Math.max(0, cap - house.inhabitants));
        house.inhabitants += added;
        if (house.level === 0 && house.inhabitants > 0) {
          house.level = 1;
          this.addFloatingText(
            house.gx + house.w * 0.5,
            house.gy + house.h * 0.5,
            `+${added} hab.`,
            '#5a7a4a'
          );
        }
      }
      this.removeWalker(w);
      return;
    }

    // Caravane marchande
    if (w.type === 'trade_caravan') {
      if (w.state === 'outbound') {
        const post = this.getBuildingById(w.targetBuildingId);
        this.executeTradeAtPost(post, w.tradeAction);
        w.state = 'returning';
        const backPath = findRoadPath(this, { gx: w.gx, gy: w.gy }, this.entryTile, {
          ignoreRoadblocks: true,
        });
        if (!backPath || backPath.length <= 1) {
          this.removeWalker(w);
        } else {
          w.path = backPath;
          w.pathIndex = 1;
          w.nextTile = backPath[1];
          w.moveProgress = 0;
        }
      } else {
        this.removeWalker(w);
      }
      return;
    }

    // Porteur de marbre pour Sanctuaire
    if (w.type === 'sanctuary_builder') {
      if (w.state === 'outbound') {
        const src = this.getBuildingById(w.targetBuildingId);
        const sanctuary = this.getBuildingById(w.homeBuildingId);
        if (src && !src.ruined && src.stocks && sanctuary && !sanctuary.ruined) {
          const need = Math.max(0, sanctuary.marbleNeeded - sanctuary.marbleDelivered);
          const taken = Math.min(2, need, src.stocks.marble || 0);
          src.stocks.marble = (src.stocks.marble || 0) - taken;
          w.cargo = taken;
        }
        w.state = 'returning';
        const ok = this.routeWalkerToBuilding(w, w.homeBuildingId, true);
        if (ok && !w.nextTile) {
          this.deliverMarbleToSanctuary(this.getBuildingById(w.homeBuildingId), w.cargo);
          this.removeWalker(w);
        } else if (!ok) {
          this.removeWalker(w);
        }
      } else {
        this.deliverMarbleToSanctuary(this.getBuildingById(w.homeBuildingId), w.cargo);
        this.removeWalker(w);
      }
      return;
    }

    // Livreurs de producteurs
    if (isProducerCarrier(w.type)) {
      if (w.state === 'outbound') {
        const dest = this.getBuildingById(w.targetBuildingId);
        if (dest && !dest.ruined) {
          if (isFoodCarrier(w.type) && dest.type === 'granary') {
            const res = w.resource || RESOURCE.WHEAT;
            const delivered = addFoodToGranary(dest, res, w.cargo);
            w.cargo -= delivered;
            this.stats.totalWheatDelivered += delivered;
          } else if (dest.type === 'storehouse' && dest.stocks && w.resource) {
            const space = getStorehouseFreeSpaceFor(dest, w.resource);
            const delivered = Math.min(w.cargo, space);
            dest.stocks[w.resource] = (dest.stocks[w.resource] || 0) + delivered;
            w.cargo -= delivered;
          }
        }
        w.state = 'returning';
        const ok = this.routeWalkerToBuilding(w, w.homeBuildingId, true);
        if (ok && !w.nextTile) {
          const home = this.getBuildingById(w.homeBuildingId);
          if (home && !home.ruined && w.cargo > 0) {
            const cap = BUILDINGS[home.type].storageCap || 12;
            home.stock = Math.min(cap, home.stock + w.cargo);
          }
          this.removeWalker(w);
        } else if (!ok) {
          this.removeWalker(w);
        }
      } else {
        const home = this.getBuildingById(w.homeBuildingId);
        if (home && !home.ruined && w.cargo > 0) {
          const cap = BUILDINGS[home.type].storageCap || 12;
          home.stock = Math.min(cap, home.stock + w.cargo);
        }
        this.removeWalker(w);
      }
      return;
    }

    // Acheteuse d'Agora (ne prélève jamais plus que la capacité libre réelle, cargaison des patrouilleurs incluse)
    if (w.type === 'agora_buyer') {
      if (w.state === 'outbound') {
        const src = this.getBuildingById(w.targetBuildingId);
        const agoraHome = this.getBuildingById(w.homeBuildingId);
        const agoraCap = agoraHome ? BUILDINGS[agoraHome.type].storageCap || 12 : 12;
        const agoraSpace =
          agoraHome && !agoraHome.ruined
            ? Math.max(0, agoraCap - this.getAgoraEffectiveStock(agoraHome))
            : 0;
        const maxTake = Math.min(12, agoraSpace);
        if (src && !src.ruined && maxTake > 0) {
          if (src.type === 'granary' && syncGranaryStock(src) > 0) {
            const taken = takeFoodFromGranary(src, maxTake);
            w.cargo = taken;
          } else if (src.type === 'storehouse' && src.stocks && w.resource) {
            const avail = src.stocks[w.resource] || 0;
            const taken = Math.min(maxTake, avail);
            src.stocks[w.resource] = avail - taken;
            w.cargo = taken;
          }
        }
        w.state = 'returning';
        const ok = this.routeWalkerToBuilding(w, w.homeBuildingId, true);
        if (ok && !w.nextTile) {
          const agora = this.getBuildingById(w.homeBuildingId);
          if (agora && !agora.ruined && w.cargo > 0) {
            const cap = BUILDINGS[agora.type].storageCap || 12;
            agora.stock = Math.min(cap, agora.stock + w.cargo);
          }
          this.removeWalker(w);
        } else if (!ok) {
          this.removeWalker(w);
        }
      } else {
        const agora = this.getBuildingById(w.homeBuildingId);
        if (agora && !agora.ruined && w.cargo > 0) {
          const cap = BUILDINGS[agora.type].storageCap || 12;
          agora.stock = Math.min(cap, agora.stock + w.cargo);
        }
        this.removeWalker(w);
      }
      return;
    }

    // Retour d'un patrouilleur
    if (w.mode === 'patrol' && w.state === 'returning') {
      if (
        (w.type === 'market_lady' || w.type === 'wool_lady' || w.type === 'oil_lady') &&
        w.cargo > 0
      ) {
        const agora = this.getBuildingById(w.homeBuildingId);
        if (agora && !agora.ruined) {
          const cap = BUILDINGS[agora.type].storageCap || 12;
          agora.stock = Math.min(cap, agora.stock + w.cargo);
        }
      }
      this.removeWalker(w);
    }
  }

  applyPatrolEffectAt(w, gx, gy) {
    const radius = WALKERS[w.type].serviceRadius || 2;
    const visited = this._patrolVisited;
    visited.clear();

    const minX = Math.max(0, gx - radius);
    const maxX = Math.min(this.width - 1, gx + radius);
    const minY = Math.max(0, gy - radius);
    const maxY = Math.min(this.height - 1, gy + radius);

    for (let y = minY; y <= maxY; y++) {
      for (let x = minX; x <= maxX; x++) {
        const b = this.buildingGrid[this.idx(x, y)];
        if (!b || b.ruined || visited.has(b.id)) continue;
        visited.add(b.id);

        if (w.type === 'water_carrier' && b.type === 'common_house') {
          b.water = 100;
        } else if (w.type === 'maintainer' && BUILDINGS[b.type].wearable) {
          b.damage = 0;
        } else if (w.type === 'healer' && b.type === 'common_house') {
          b.hygiene = 100;
        } else if (w.type === 'philosopher' && b.type === 'common_house') {
          b.culture = Math.min(100, b.culture + 55);
          b.cultureTimers.philosophy = 90;
        } else if (w.type === 'athlete' && b.type === 'common_house') {
          b.culture = Math.min(100, b.culture + 55);
          b.cultureTimers.athletics = 90;
        } else if (w.type === 'actor' && b.type === 'common_house') {
          b.culture = Math.min(100, b.culture + 75);
          b.cultureTimers.drama = 100;
        } else if (w.type === 'market_lady' && b.type === 'common_house') {
          if (w.cargo > 0 && b.inhabitants > 0 && b.food < 88) {
            b.food = Math.min(100, b.food + 55);
            w.cargo--;
            this.stats.totalWheatDistributed++;
          }
        } else if (w.type === 'wool_lady' && b.type === 'common_house') {
          // C1 : Laine réservée aux maisons Niveau 3+
          if (w.cargo > 0 && b.level >= 3 && b.inhabitants > 0 && b.wool < 75) {
            b.wool = Math.min(100, b.wool + 50);
            w.cargo--;
          }
        } else if (w.type === 'oil_lady' && b.type === 'common_house') {
          // C1 : Huile d'olive réservée aux maisons Niveau 4+
          if (w.cargo > 0 && b.level >= 4 && b.inhabitants > 0 && b.oil < 75) {
            b.oil = Math.min(100, b.oil + 50);
            w.cargo--;
          }
        } else if (w.type === 'god_zeus') {
          const def = BUILDINGS[b.type];
          let blessedNow = false;
          if (b.type === 'common_house' && b.level >= 1) {
            b.water = 100;
            b.culture = Math.min(100, b.culture + 20);
            b.hygiene = Math.min(100, b.hygiene + 20);
            blessedNow = b.blessedTimer < 40;
            b.blessedTimer = 60;
            b.blessedBy = 'zeus';
          } else if (def.wearable && !def.isHouse) {
            b.damage = 0;
            blessedNow = b.blessedTimer < 40;
            b.blessedTimer = 60;
            b.blessedBy = 'zeus';
          }
          if (blessedNow && (w.blessCount || 0) < 3) {
            w.blessCount = (w.blessCount || 0) + 1;
            this.addFloatingText(b.gx + b.w * 0.5, b.gy + b.h * 0.5, '⚡ Bénédiction de Zeus !', '#c99738');
            this.emitEvent('blessing', { god: 'zeus' });
          }
        } else if (w.type === 'god_athena') {
          let blessedNow = false;
          if (b.type === 'olive_press' || b.type === 'sheep_farm') {
            if (b.blessedTimer < 45) {
              b.stock = Math.min(BUILDINGS[b.type].storageCap, b.stock + 1);
              blessedNow = true;
            }
            b.damage = 0;
            b.blessedTimer = 60;
            b.blessedBy = 'athena';
          } else if (b.type === 'common_house' && b.level >= 1) {
            b.culture = 100;
            b.cultureTimers.philosophy = 100;
            b.cultureTimers.drama = 100;
            blessedNow = b.blessedTimer < 40;
            b.blessedTimer = 60;
            b.blessedBy = 'athena';
          }
          if (blessedNow && (w.blessCount || 0) < 3) {
            w.blessCount = (w.blessCount || 0) + 1;
            this.addFloatingText(b.gx + b.w * 0.5, b.gy + b.h * 0.5, '🦉 Grâce d’Athéna !', '#1d5d8a');
            this.emitEvent('blessing', { god: 'athena' });
          }
        } else if (w.type === 'tax_collector' && b.type === 'common_house') {
          const monthKey = this.getMonthKey();
          if (b.level >= 1 && b.inhabitants > 0 && b.lastTaxMonthKey !== monthKey) {
            const tier = HOUSE_TIERS[b.level];
            const fill = tier.maxPop > 0 ? b.inhabitants / tier.maxPop : 1;
            const zeusBonus = b.blessedTimer > 0 && b.blessedBy === 'zeus' ? 1.35 : 1.0;
            const tax = Math.max(1, Math.round(tier.tax * (0.4 + 0.6 * fill) * zeusBonus));
            this.drachmae += tax;
            this.totalTaxesCollected += tax;
            this.monthTaxesAccum += tax;
            b.lastTaxMonthKey = monthKey;
            this.addFloatingText(
              b.gx + b.w * 0.5,
              b.gy + b.h * 0.5,
              `+${tax} Dr`,
              '#b57c18'
            );
            this.emitEvent('coin');
          }
        }
      }
    }
  }

  serialize() {
    const baseMap = generateMap(this.seed, this.width, this.height);
    const modifiedTerrains = [];
    for (let i = 0; i < this.tiles.length; i++) {
      if (this.tiles[i].terrain !== baseMap.tiles[i].terrain) {
        modifiedTerrains.push([i, this.tiles[i].terrain]);
      }
    }

    const roadIndices = [];
    const roadblockIndices = [];
    for (let i = 0; i < this.roads.length; i++) {
      if (this.roads[i] === 1) roadIndices.push(i);
      if (this.roadblocks[i] === 1) roadblockIndices.push(i);
    }

    // Préserver les cargaisons en transit lors de la sauvegarde (y compris débordement producteur -> cible) sans muter l'état vivant
    const shadowById = new Map();
    for (const b of this.buildings) {
      if (b.type === 'granary') syncGranaryStock(b);
      shadowById.set(b.id, {
        b,
        stock: b.stock,
        stocks: b.stocks ? { ...b.stocks } : null,
        marbleDelivered: b.marbleDelivered,
      });
    }

    for (const w of this.walkers) {
      if (!w.cargo || w.cargo <= 0 || !w.homeBuildingId) continue;
      const homeShadow = shadowById.get(w.homeBuildingId);
      if (!homeShadow || homeShadow.b.ruined) continue;
      const homeDef = BUILDINGS[homeShadow.b.type];

      if (w.type === 'sanctuary_builder' && homeDef?.isSanctuary) {
        homeShadow.marbleDelivered = Math.min(
          homeShadow.b.marbleNeeded,
          homeShadow.marbleDelivered + w.cargo
        );
      } else if (
        w.type === 'agora_buyer' ||
        w.type === 'market_lady' ||
        w.type === 'wool_lady' ||
        w.type === 'oil_lady'
      ) {
        const cap = homeDef?.storageCap || 12;
        homeShadow.stock = Math.min(cap, homeShadow.stock + w.cargo);
      } else if (isProducerCarrier(w.type)) {
        const cap = homeDef?.storageCap || 12;
        const spaceHome = Math.max(0, cap - homeShadow.stock);
        const putHome = Math.min(w.cargo, spaceHome);
        homeShadow.stock += putHome;
        const overflow = w.cargo - putHome;
        if (overflow > 0 && w.state === 'outbound' && w.targetBuildingId) {
          const targetShadow = shadowById.get(w.targetBuildingId);
          if (targetShadow && !targetShadow.b.ruined) {
            if (isFoodCarrier(w.type) && targetShadow.b.type === 'granary') {
              const res = w.resource || RESOURCE.WHEAT;
              if (!targetShadow.stocks) {
                targetShadow.stocks = { wheat: targetShadow.stock || 0, fish: 0, game: 0 };
              }
              const gSpace = Math.max(0, BUILDINGS.granary.storageCap - targetShadow.stock);
              const putTarget = Math.min(overflow, gSpace);
              targetShadow.stocks[res] = (targetShadow.stocks[res] || 0) + putTarget;
              targetShadow.stock += putTarget;
            } else if (targetShadow.b.type === 'storehouse' && targetShadow.stocks && w.resource) {
              const fakeStore = { ruined: false, stocks: targetShadow.stocks };
              const sSpace = getStorehouseFreeSpaceFor(fakeStore, w.resource);
              targetShadow.stocks[w.resource] =
                (targetShadow.stocks[w.resource] || 0) + Math.min(overflow, sSpace);
            }
          }
        }
      }
    }

    const buildings = this.buildings.map((b) => {
      const def = BUILDINGS[b.type];
      const sh = shadowById.get(b.id);
      return {
        id: b.id,
        type: b.type,
        gx: b.gx,
        gy: b.gy,
        damage: b.damage,
        ruined: b.ruined,
        stock: sh.stock,
        stocks: sh.stocks ? { ...sh.stocks } : null,
        prodProgress: b.prodProgress,
        marbleDelivered: sh.marbleDelivered,
        completed: def?.isSanctuary ? b.completed || sh.marbleDelivered >= b.marbleNeeded : b.completed,
        blessedTimer: b.blessedTimer,
        blessedBy: b.blessedBy,
        level: b.level,
        inhabitants: b.inhabitants,
        water: b.water,
        food: b.food,
        wool: b.wool,
        oil: b.oil,
        hygiene: b.hygiene,
        culture: b.culture,
        cultureTimers: { ...b.cultureTimers },
        evolutionTimer: b.evolutionTimer,
        growthProgress: b.growthProgress,
        lastTaxMonthKey: b.lastTaxMonthKey,
      };
    });

    return {
      version: 3,
      width: this.width,
      height: this.height,
      mapWidth: this.width,
      mapHeight: this.height,
      mapSize: this.width,
      seed: this.seed,
      time: this.time,
      monthIndex: this.monthIndex,
      year: this.year,
      monthTimer: this.monthTimer,
      totalMonthsElapsed: this.totalMonthsElapsed,
      drachmae: this.drachmae,
      totalTaxesCollected: this.totalTaxesCollected,
      totalWagesPaid: this.totalWagesPaid,
      monthTaxesAccum: this.monthTaxesAccum,
      lastMonthNet: this.lastMonthNet,
      lastTreasuryAlertMonth: this.lastTreasuryAlertMonth,
      tradeOrderCursor: this.tradeOrderCursor,
      tradePostCursor: this.tradePostCursor,
      victoryReached: this.victoryReached,
      victoryAcknowledged: this.victoryAcknowledged,
      tradeOrders: { ...this.tradeOrders },
      stats: { ...this.stats },
      modifiedTerrains,
      roads: roadIndices,
      roadblocks: roadblockIndices,
      buildings,
    };
  }

  static deserialize(data, options = {}) {
    if (!data || typeof data !== 'object' || (data.version !== undefined && (typeof data.version !== 'number' || data.version < 1))) {
      throw new Error('Format de sauvegarde invalide.');
    }
    const savedW = Math.max(16, Math.floor(data.mapWidth || data.width || data.mapSize || 80));
    const savedH = Math.max(16, Math.floor(data.mapHeight || data.height || data.mapSize || 80));
    const sim = new GameSimulation({
      seed: data.seed ?? DEFAULT_SEED,
      width: savedW,
      height: savedH,
      onEvent: options.onEvent || null,
    });
    sim.roads.fill(0);
    sim.roadIndices.clear();
    sim.roadblocks.fill(0);
    sim.buildingGrid.fill(null);
    sim.buildings = [];
    sim.buildingById.clear();
    sim.walkers = [];
    sim.floatingTexts = [];

    if (Array.isArray(data.modifiedTerrains)) {
      for (const [index, terrain] of data.modifiedTerrains) {
        if (sim.tiles[index]) sim.tiles[index].terrain = terrain;
      }
    }
    if (Array.isArray(data.roads)) {
      for (const i of data.roads) {
        if (i >= 0 && i < sim.roads.length) {
          sim.roads[i] = 1;
          sim.roadIndices.add(i);
        }
      }
    }
    const entryRoadIdx = sim.idx(sim.entryTile.gx, sim.entryTile.gy);
    sim.roads[entryRoadIdx] = 1;
    sim.roadIndices.add(entryRoadIdx);

    if (Array.isArray(data.roadblocks)) {
      for (const i of data.roadblocks) {
        if (i >= 0 && i < sim.roadblocks.length && sim.roads[i] === 1) {
          sim.roadblocks[i] = 1;
        }
      }
    }

    let maxId = 0;
    if (Array.isArray(data.buildings)) {
      for (const raw of data.buildings) {
        if (!raw || typeof raw !== 'object') continue;
        const def = BUILDINGS[raw.type];
        if (!def) continue;
        if (
          typeof raw.gx !== 'number' ||
          typeof raw.gy !== 'number' ||
          raw.gx < 0 ||
          raw.gy < 0 ||
          raw.gx + def.w > sim.width ||
          raw.gy + def.h > sim.height
        ) {
          continue;
        }
        maxId = Math.max(maxId, raw.id || 0);
        const isDoneSanct = def.isSanctuary && Boolean(raw.completed);
        let stocks = null;
        let stock = raw.stock || 0;
        if (def.isStorehouse) {
          stocks = {
            wool: raw.stocks?.wool || 0,
            olive_oil: raw.stocks?.olive_oil || 0,
            marble: raw.stocks?.marble || 0,
          };
        } else if (raw.type === 'granary') {
          if (raw.stocks && typeof raw.stocks === 'object') {
            stocks = {
              wheat: raw.stocks.wheat || 0,
              fish: raw.stocks.fish || 0,
              game: raw.stocks.game || 0,
            };
          } else {
            stocks = {
              wheat: raw.stock || 0,
              fish: 0,
              game: 0,
            };
          }
          stock = stocks.wheat + stocks.fish + stocks.game;
        }

        const b = {
          id: raw.id || ++maxId,
          type: raw.type,
          gx: raw.gx,
          gy: raw.gy,
          w: def.w,
          h: def.h,
          workersAssigned: 0,
          workersNeeded: isDoneSanct ? 0 : def.workers,
          efficiency: def.workers === 0 || isDoneSanct ? 1 : 0,
          hasRoadAccess: false,
          damage: raw.damage || 0,
          ruined: Boolean(raw.ruined),
          stock,
          stocks,
          prodProgress: raw.prodProgress || 0,
          groveBonus: 0,
          nearbyGroveCount: 0,
          resourceBonus: 0,
          spawnCooldown: 0.8,
          dispatchCooldown: 0,
          activeWalkerId: null,
          activeBuyerId: null,
          marbleDelivered: raw.marbleDelivered || 0,
          marbleNeeded: def.marbleNeeded || 0,
          completed: def.isSanctuary ? Boolean(raw.completed) : true,
          blessedTimer: raw.blessedTimer || 0,
          blessedBy: raw.blessedBy || null,
          level: raw.level || 0,
          inhabitants: raw.inhabitants || 0,
          water: raw.water || 0,
          food: raw.food || 0,
          wool: raw.wool || 0,
          oil: raw.oil || 0,
          hygiene: raw.hygiene ?? 100,
          culture: raw.culture || 0,
          cultureTimers: {
            philosophy: raw.cultureTimers?.philosophy || 0,
            athletics: raw.cultureTimers?.athletics || 0,
            drama: raw.cultureTimers?.drama || 0,
          },
          appeal: 0,
          evolutionTimer: raw.evolutionTimer || 0,
          growthProgress: raw.growthProgress || 0,
          lastTaxMonthKey: raw.lastTaxMonthKey || null,
        };

        b.resourceBonus = computeResourceBonus(sim, b);

        for (let dy = 0; dy < b.h; dy++) {
          for (let dx = 0; dx < b.w; dx++) {
            sim.buildingGrid[sim.idx(b.gx + dx, b.gy + dy)] = b;
          }
        }
        sim.buildings.push(b);
        sim.buildingById.set(b.id, b);
      }
    }

    sim.nextBuildingId = maxId + 1;
    sim.time = data.time || 0;
    sim.monthIndex = data.monthIndex || 0;
    sim.year = data.year ?? INITIAL_YEAR;
    sim.monthTimer = data.monthTimer || 0;
    sim.totalMonthsElapsed = data.totalMonthsElapsed || 0;
    sim.drachmae = data.drachmae ?? INITIAL_DRACHMAE;
    sim.totalTaxesCollected = data.totalTaxesCollected || 0;
    sim.totalWagesPaid = data.totalWagesPaid || 0;
    sim.monthTaxesAccum = data.monthTaxesAccum || 0;
    sim.lastMonthNet = data.lastMonthNet || 0;
    sim.lastTreasuryAlertMonth = data.lastTreasuryAlertMonth ?? -999;
    sim.tradeOrderCursor = data.tradeOrderCursor || 0;
    sim.tradePostCursor = data.tradePostCursor || 0;
    sim.victoryReached = Boolean(data.victoryReached);
    sim.victoryAcknowledged = Boolean(data.victoryAcknowledged);
    if (data.tradeOrders) {
      for (const res of TRADABLE_RESOURCES) {
        if (data.tradeOrders[res]) sim.tradeOrders[res] = data.tradeOrders[res];
      }
    }
    if (data.stats) {
      sim.stats = { ...sim.stats, ...data.stats };
    }

    sim.refreshRoadAccess();
    sim.recomputeAppeal();
    sim.recomputeGroveBonuses();
    sim.updateWorkforce(true);
    sim.updateStats();
    sim.mapVersion++;
    sim._fullInvalidationVersion = sim.mapVersion;
    sim._terrainChanges.length = 0;
    sim.pushNotification('success', 'Partie chargée avec succès !');
    return sim;
  }

  hasReachableBuilding(fromBuilding, predicate) {
    const startRoads = getAdjacentRoadTiles(this, fromBuilding.gx, fromBuilding.gy, fromBuilding.w, fromBuilding.h);
    if (startRoads.length === 0) return false;
    const targets = this.buildings.filter((t) => !t.ruined && t.id !== fromBuilding.id && predicate(t));
    if (targets.length === 0) return false;
    const allTargetRoads = [];
    for (const t of targets) {
      const tr = getAdjacentRoadTiles(this, t.gx, t.gy, t.w, t.h);
      for (const r of tr) allTargetRoads.push(r);
    }
    if (allTargetRoads.length === 0) return false;
    for (const s of startRoads) {
      if (findRoadPath(this, s, allTargetRoads, { ignoreRoadblocks: true })) return true;
    }
    return false;
  }

  getBuildingDiagnosis(b) {
    if (!b) return '';
    const def = BUILDINGS[b.type];

    if (b.ruined) {
      return 'Édifice effondré ! Déblayez les ruines gratuitement puis placez un Poste de maintenance à proximité.';
    }

    if (b.type === 'common_house') {
      if (!b.hasRoadAccess) {
        return 'Aucune route à moins de 2 tuiles : les immigrants et services ne peuvent pas accéder à cette maison.';
      }
      if (b.level === 0) {
        const nearbyRoads = getRoadTilesWithinDistance(this, b.gx, b.gy, b.w, b.h, 2);
        const path = findRoadPath(this, this.entryTile, nearbyRoads, { ignoreRoadblocks: true });
        if (!path) {
          return 'La route voisine n’est pas reliée à la route royale d’entrée : les immigrants ne peuvent pas arriver.';
        }
        return 'En attente d’immigrants depuis la route royale.';
      }

      const nextTier = HOUSE_TIERS[b.level + 1];
      if (!nextTier) {
        return 'Villa de l’Olympe prestigieuse ! Maintenez tous les services pour conserver un revenu fiscal maximal.';
      }

      const missing = [];
      if (b.water < nextTier.reqWater) missing.push(`eau ≥ ${nextTier.reqWater}%`);
      if (b.food < nextTier.reqFood) missing.push(`nourriture ≥ ${nextTier.reqFood}%`);
      if (b.wool < nextTier.reqWool) missing.push(`laine ≥ ${nextTier.reqWool}% (Bergerie → Entrepôt → Étal de laine)`);
      if (b.oil < nextTier.reqOil) missing.push(`huile ≥ ${nextTier.reqOil}% (Pressoir + Oliveraies → Entrepôt → Étal d’huile)`);
      if (b.hygiene < nextTier.reqHygiene) missing.push(`hygiène ≥ ${nextTier.reqHygiene}% (Infirmerie)`);
      if (b.culture < nextTier.reqCulture) missing.push(`culture ≥ ${nextTier.reqCulture}%`);
      const disc = countActiveDisciplines(b);
      if (disc < nextTier.reqDisciplines) {
        missing.push(`${nextTier.reqDisciplines} discipline(s) culturelle(s) (Collège/Gymnase/Théâtre)`);
      }
      if (b.appeal < nextTier.reqAppeal) {
        missing.push(`attrait ≥ ${nextTier.reqAppeal} (actuel : ${b.appeal.toFixed(1)})`);
      }

      if (missing.length === 0) {
        return `Conditions réunies ! Évolution imminente vers ${nextTier.name}.`;
      }
      return `Pour atteindre ${nextTier.name} : ${missing.join(', ')}.`;
    }

    if (def.isOliveGrove) {
      const radius = def.groveRadius || 4;
      const pressesInRange = this.buildings.filter(
        (other) => !other.ruined && other.type === 'olive_press' && boxChebyshevDist(b, other) <= radius
      );
      if (pressesInRange.length === 0) {
        return `Aucun Pressoir à olives à portée (≤ ${radius} tuiles) : bâtissez un Pressoir à olives à proximité pour transformer ces olives en huile.`;
      }
      return `Oliveraie productive : alimente ${pressesInRange.length} Pressoir(s) à olives voisin(s) (+${Math.round((def.groveYieldBonus || 0.45) * 100)} % de rendement chacun).`;
    }

    if (def.isSanctuary) {
      if (!b.hasRoadAccess) {
        return 'Tracez une route contre ce Sanctuaire pour permettre les livraisons de Marbre et le passage divin.';
      }
      if (!b.completed) {
        if (b.workersAssigned === 0) {
          return `Chantier à l’arrêt : aucun ouvrier affecté (0/${b.workersNeeded}). Augmentez votre population pour acheminer le Marbre.`;
        }
        const hasMarble = this.hasReachableBuilding(
          b,
          (t) => t.type === 'storehouse' && t.stocks && (t.stocks.marble || 0) > 0
        );
        if (!hasMarble && !b.activeBuyerId) {
          return `En attente de Marbre (${b.marbleDelivered}/${b.marbleNeeded}) : extrayez du Marbre (Carrière → Entrepôt relié) ou importez-en par le Commerce (T).`;
        }
        return `Construction en cours : ${b.marbleDelivered} / ${b.marbleNeeded} blocs de Marbre livrés depuis l’Entrepôt.`;
      }
      return b.type === 'sanctuary_zeus'
        ? 'Sanctuaire achevé ! Zeus arpente vos rues, bénissant impôts (+35 %) et ateliers (+40 %).'
        : 'Sanctuaire achevé ! Athéna répand la culture (100 %) et bénit Pressoirs et Bergeries (+50 %).';
    }

    if (def.isTradingPost) {
      if (!b.hasRoadAccess) {
        return 'Reliez ce Comptoir à la route royale pour recevoir les caravanes grecques.';
      }
      if (b.workersAssigned === 0) {
        return `Aucun ouvrier affecté (0/${b.workersNeeded}) : augmentez votre main-d’œuvre pour ouvrir ce Comptoir aux caravanes.`;
      }
      const adjRoads = getAdjacentRoadTiles(this, b.gx, b.gy, b.w, b.h);
      const royalPath = findRoadPath(this, this.entryTile, adjRoads, { ignoreRoadblocks: true });
      if (!royalPath) {
        return 'Ce Comptoir n’est pas relié à la route royale d’entrée : les caravanes ne peuvent pas y accéder.';
      }
      const activeOrders = TRADABLE_RESOURCES.filter((r) => this.tradeOrders[r] !== 'none');
      if (activeOrders.length === 0) {
        return 'Aucun ordre actif : ouvrez la Carte de la Grèce (Commerce ou touche T) pour exporter ou importer.';
      }
      return `Comptoir actif (${activeOrders.length} route(s) ouverte(s)). Les caravanes arrivent par la route royale.`;
    }

    if (def.workers > 0) {
      if (!b.hasRoadAccess) {
        return 'Aucune route connectée : tracez une route contre ce bâtiment pour y affecter des ouvriers.';
      }
      if (b.workersAssigned === 0) {
        return 'Aucun ouvrier disponible : construisez ou faites évoluer vos maisons pour accroître la main-d’œuvre.';
      }

      if (def.produces) {
        const isFood = isFoodResource(def.produces);
        const destType = isFood ? 'granary' : 'storehouse';
        const destName = isFood ? 'Grenier' : 'Entrepôt';
        const resLabel = RESOURCE_LABELS[def.produces] || def.produces;

        const anyDest = this.buildings.some((t) => !t.ruined && t.type === destType);
        if (!anyDest) {
          return `Aucun ${destName} bâti ! Construisez un ${destName} relié par la route pour stocker votre ${resLabel}.`;
        }
        const anyReachableDest = this.hasReachableBuilding(b, (t) => t.type === destType);
        if (!anyReachableDest) {
          return `Aucun ${destName} relié par la route : raccordez ce bâtiment à un ${destName} pour livrer la production.`;
        }
        if (b.stock >= def.batchSize && !b.activeWalkerId) {
          const hasFreeSpace = this.hasReachableBuilding(b, (t) =>
            isFood
              ? t.type === 'granary' && syncGranaryStock(t) < BUILDINGS.granary.storageCap
              : t.type === 'storehouse' && getStorehouseFreeSpaceFor(t, def.produces) > 0
          );
          if (!hasFreeSpace) {
            const canExport = Boolean(getBestTradeOffer(def.produces, 'export'));
            if (canExport) {
              return `${destName} plein pour ${resLabel} ! Bâtissez un 2e ${destName}, distribuez via un Étal ou exportez via le Commerce (T).`;
            }
            return `${destName} plein pour ${resLabel} ! Bâtissez un 2e ${destName}, ajoutez une Agora (Nourriture) ou construisez plus de maisons.`;
          }
        }

        const staffNote =
          b.workersAssigned < b.workersNeeded
            ? ` · effectif ${b.workersAssigned}/${b.workersNeeded} (${Math.round(b.efficiency * 100)} %)`
            : '';

        if (b.type === 'olive_press') {
          const bonusPct = Math.round((b.groveBonus || 0) * 100);
          if (bonusPct > 0) {
            return `Pressoir actif (+${bonusPct} % grâce aux oliveraies voisines${staffNote}). Expédie l’huile par lots de ${def.batchSize} vers l’Entrepôt.`;
          }
          return `Pressoir actif (rendement de base${staffNote}). Plantez jusqu’à 3 Oliveraies à ≤ 4 tuiles pour booster la récolte (+45 % chacune) !`;
        }

        if (b.type === 'fishery') {
          const bonusPct = Math.round((b.resourceBonus || 0) * 100);
          if (bonusPct > 0) {
            return `Quai de pêche actif (+${bonusPct} % grâce au banc de poissons voisin${staffNote}). Expédie le poisson par lots de ${def.batchSize} vers le Grenier.`;
          }
          return `Quai de pêche actif (rendement de base${staffNote}). Expédie le poisson par lots de ${def.batchSize} vers le Grenier.`;
        }

        if (b.type === 'hunting_lodge') {
          const bonusPct = Math.round((b.resourceBonus || 0) * 100);
          if (bonusPct > 0) {
            return `Pavillon de chasse actif (+${bonusPct} % grâce à la harde de gibier voisine${staffNote}). Expédie le gibier par lots de ${def.batchSize} vers le Grenier.`;
          }
          return `Pavillon de chasse actif (rendement de base${staffNote}). Expédie le gibier par lots de ${def.batchSize} vers le Grenier.`;
        }

        if (b.workersAssigned < b.workersNeeded) {
          return `Effectif partiel (${b.workersAssigned}/${b.workersNeeded}) : rendement réduit à ${Math.round(b.efficiency * 100)} %.`;
        }
        return `Production active : expédie ${resLabel} par lots de ${def.batchSize} vers le ${destName}.`;
      }

      if (def.isAgora) {
        const isFood = isFoodResource(def.agoraResource);
        const srcName = isFood ? 'Grenier' : 'Entrepôt';
        const resName = isFood ? 'Vivres' : RESOURCE_LABELS[def.agoraResource] || def.agoraResource;
        const effStock = this.getAgoraEffectiveStock(b);
        if (effStock === 0 && !b.activeBuyerId) {
          const hasSupply = this.hasReachableBuilding(b, (t) =>
            isFood
              ? t.type === 'granary' && syncGranaryStock(t) > 0
              : t.type === 'storehouse' && t.stocks && (t.stocks[def.agoraResource] || 0) > 0
          );
          if (!hasSupply) {
            if (def.agoraResource === RESOURCE.OLIVE_OIL) {
              return 'Étal vide : aucune Huile d’olive dans un Entrepôt relié. Bâtissez un Pressoir à olives (+ Oliveraies) et un Entrepôt reliés par la route.';
            }
            if (def.agoraResource === RESOURCE.WOOL) {
              return 'Étal vide : aucune Laine dans un Entrepôt relié. Bâtissez une Bergerie et un Entrepôt reliés par la route.';
            }
            return `Étal vide : assurez-vous qu’un ${srcName} relié par la route stocke des vivres (Blé, Poisson ou Gibier).`;
          }
        }
        if (b.workersAssigned < b.workersNeeded) {
          return `Effectif partiel (${b.workersAssigned}/${b.workersNeeded}) : rendement réduit à ${Math.round(b.efficiency * 100)} %.`;
        }
        if (def.agoraResource === RESOURCE.OLIVE_OIL) {
          const hasEligible = this.buildings.some((h) => h.type === 'common_house' && !h.ruined && h.level >= 4);
          if (!hasEligible) {
            return `Stock prêt (${effStock}/${def.storageCap}). L’huile d’olive ravitaille les maisons de Niveau 4+ (Résidences crétoises et supérieures).`;
          }
        } else if (def.agoraResource === RESOURCE.WOOL) {
          const hasEligible = this.buildings.some((h) => h.type === 'common_house' && !h.ruined && h.level >= 3);
          if (!hasEligible) {
            return `Stock prêt (${effStock}/${def.storageCap}). La laine ravitaille les maisons de Niveau 3+ (Maisons de briques et supérieures).`;
          }
        }
        return `Distribution active (${effStock}/${def.storageCap} ${resName}) sur les routes voisines.`;
      }

      if (b.type === 'granary') {
        const total = syncGranaryStock(b);
        const w = b.stocks.wheat || 0;
        const f = b.stocks.fish || 0;
        const g = b.stocks.game || 0;
        if (total >= def.storageCap) {
          return `Grenier plein (${total}/${def.storageCap} — Blé ${w}, Poisson ${f}, Gibier ${g}) ! Bâtissez un second Grenier ou une Agora (Nourriture).`;
        }
        return `Grenier actif (${total}/${def.storageCap} — Blé ${w}, Poisson ${f}, Gibier ${g}). Approvisionne les Agoras (Nourriture).`;
      }

      if (def.isStorehouse) {
        const total = getStorehouseTotal(b);
        const freeWool = getStorehouseFreeSpaceFor(b, RESOURCE.WOOL);
        const freeOil = getStorehouseFreeSpaceFor(b, RESOURCE.OLIVE_OIL);
        const freeMarble = getStorehouseFreeSpaceFor(b, RESOURCE.MARBLE);
        if (total >= def.storageCap) {
          return `Entrepôt plein (${total}/${def.storageCap}) ! Construisez un second Entrepôt, distribuez via les Étals ou exportez via le Commerce (T).`;
        }
        return `Entrepôt actif (${total}/${def.storageCap} — places libres : Laine ${freeWool}, Huile ${freeOil}, Marbre ${freeMarble} ; ${STOREHOUSE_BAY_RESERVE} places garanties par ressource).`;
      }

      if (b.workersAssigned < b.workersNeeded) {
        return `Effectif partiel (${b.workersAssigned}/${b.workersNeeded}) : rendement réduit à ${Math.round(b.efficiency * 100)} %.`;
      }
      return 'Fonctionnement nominal. Les promeneurs assurent le service sur les routes voisines.';
    }

    return def.description;
  }
}
