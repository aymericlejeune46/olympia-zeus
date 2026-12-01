export const MAP_WIDTH = 160;
export const MAP_HEIGHT = 160;
export const GRID_SIZE = 160;
export const TILE_W = 64;
export const TILE_H = 32;

export const DEFAULT_SEED = 4201;
export const INITIAL_DRACHMAE = 2500;
export const DEBT_FLOOR = -500;
export const INITIAL_YEAR = 1200; // av. J.-C.
export const MONTH_DURATION = 10; // secondes à vitesse 1x
export const WORKFORCE_RATIO = 0.65;
export const WAGE_PER_WORKER_MONTH = 0.4;

export const TERRAIN = {
  WATER: 'water',
  COAST: 'coast',
  SAND: 'sand',
  GRASS: 'grass',
  FERTILE: 'fertile',
  ROCK: 'rock',
  MARBLE: 'marble',
  TREES: 'trees',
};

export const RESOURCE = {
  WHEAT: 'wheat',
  FISH: 'fish',
  GAME: 'game',
  WOOL: 'wool',
  OLIVE_OIL: 'olive_oil',
  MARBLE: 'marble',
};

export const FOOD_RESOURCES = [
  RESOURCE.WHEAT,
  RESOURCE.FISH,
  RESOURCE.GAME,
];

export const STOREHOUSE_RESOURCES = [
  RESOURCE.WOOL,
  RESOURCE.OLIVE_OIL,
  RESOURCE.MARBLE,
];

// 3 quais dédiés de 10 unités (Laine, Huile, Marbre) + 1 quai partagé de 10 unités = 40 au total
export const STOREHOUSE_BAY_RESERVE = 10;

export const RESOURCE_LABELS = {
  [RESOURCE.WHEAT]: 'Blé',
  [RESOURCE.FISH]: 'Poisson',
  [RESOURCE.GAME]: 'Gibier',
  [RESOURCE.WOOL]: 'Laine',
  [RESOURCE.OLIVE_OIL]: 'Huile d’olive',
  [RESOURCE.MARBLE]: 'Marbre',
};

export const OVERLAY_MODES = [
  { id: 'none', label: 'Normal', key: 'F1' },
  { id: 'water', label: 'Eau', key: 'F2' },
  { id: 'maintenance', label: 'Entretien', key: 'F3' },
  { id: 'appeal', label: 'Attrait', key: 'F4' },
  { id: 'culture', label: 'Culture & Santé', key: 'F5' },
  { id: 'tax', label: 'Impôts', key: 'F6' },
];

export const GREEK_MONTHS = [
  'Hécatombéon',
  'Métagitnion',
  'Boédromion',
  'Pyanepsion',
  'Maimactérion',
  'Posidéon',
  'Gamélion',
  'Anthestérion',
  'Élaphébolion',
  'Munychion',
  'Thargélion',
  'Scirophorion',
];

export const HOUSE_TIERS = [
  {
    level: 0,
    name: 'Terrain réservé',
    maxPop: 0,
    tax: 0,
    reqWater: 0,
    reqFood: 0,
    reqWool: 0,
    reqOil: 0,
    reqHygiene: 0,
    reqCulture: 0,
    reqDisciplines: 0,
    reqAppeal: 0,
  },
  {
    level: 1,
    name: 'Tente de colon',
    maxPop: 8,
    tax: 3,
    reqWater: 0,
    reqFood: 0,
    reqWool: 0,
    reqOil: 0,
    reqHygiene: 0,
    reqCulture: 0,
    reqDisciplines: 0,
    reqAppeal: 0,
  },
  {
    level: 2,
    name: 'Cabane de bois',
    maxPop: 16,
    tax: 6,
    reqWater: 20,
    reqFood: 0,
    reqWool: 0,
    reqOil: 0,
    reqHygiene: 0,
    reqCulture: 0,
    reqDisciplines: 0,
    reqAppeal: 0,
  },
  {
    level: 3,
    name: 'Maison de briques',
    maxPop: 26,
    tax: 11,
    reqWater: 30,
    reqFood: 20,
    reqWool: 0,
    reqOil: 0,
    reqHygiene: 0,
    reqCulture: 0,
    reqDisciplines: 0,
    reqAppeal: 0,
  },
  {
    level: 4,
    name: 'Résidence crétoise',
    maxPop: 38,
    tax: 18,
    reqWater: 40,
    reqFood: 35,
    reqWool: 0,
    reqOil: 0,
    reqHygiene: 0,
    reqCulture: 0,
    reqDisciplines: 0,
    reqAppeal: 6,
  },
  {
    level: 5,
    name: 'Demeure athénienne',
    maxPop: 52,
    tax: 28,
    reqWater: 45,
    reqFood: 40,
    reqWool: 25,
    reqOil: 0,
    reqHygiene: 30,
    reqCulture: 25,
    reqDisciplines: 1,
    reqAppeal: 9,
  },
  {
    level: 6,
    name: 'Villa de l’Olympe',
    maxPop: 68,
    tax: 42,
    reqWater: 50,
    reqFood: 45,
    reqWool: 35,
    reqOil: 25,
    reqHygiene: 45,
    reqCulture: 50,
    reqDisciplines: 2,
    reqAppeal: 13,
  },
];

export const CAMERA_LIMITS = {
  minZoom: 0.35,
  maxZoom: 2.0,
};
