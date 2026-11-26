export const PALETTE = {
  // Mer Égée & côtes (4 niveaux de profondeur : haut-fond turquoise -> saphir profond)
  waterShallow: '#46b6c9',
  waterCoast: '#2a8fc2',
  waterMid: '#1e72a8',
  waterDeep: '#145382',
  waterSubmergedSand: '#8ad1c2',
  waterFoam: '#f2faff',

  // Sable & galets méditerranéens
  sandLight: '#f1dea9',
  sandBase: '#e8cf94',
  sandShade: '#d8bc7e',
  sandWet: '#c9ad76',
  pebbleLight: '#e3d7be',
  pebbleDark: '#b2a387',

  // Prairies helléniques (teintes continues ensoleillées, sans quadrillage)
  grassA: '#b6c368',
  grassB: '#9db858',
  grassC: '#8aa84c',
  grassDry: '#c4c574',
  grassLush: '#7a9e42',
  grassStroke: 'rgba(104, 124, 52, 0.0)',
  grassTuftLight: '#ced37d',
  grassTuftDark: '#6c8c38',

  // Terres fertiles alluviales
  fertileBase: '#659434',
  fertileAlt: '#5c8a2e',
  fertileFurrow: '#6e5c37',
  fertileHighlight: '#7eab46',

  // Calcaire & Marbre du Pentélique (soleil Nord-Ouest -> ombre Sud-Est)
  rockTop: '#e3d9c4',
  rockLight: '#dfd5c0',
  rockLeft: '#c7bba2',
  rockBase: '#c4b89f',
  rockRight: '#968c79',
  rockShade: '#968c79',
  rockCrevice: '#6f6656',
  marbleTop: '#faf6ee',
  marbleLight: '#f7f3ea',
  marbleLeft: '#eae3d5',
  marbleRight: '#c9c1b2',
  marbleVein: '#d8d0c0',
  marbleGlint: '#ffffff',

  // Arbres, maquis & ombres directionnelles
  cypressShadow: '#214223',
  cypressDark: '#2c542b',
  cypressMid: '#3d6e38',
  cypressLight: '#588c49',
  cypressTip: '#6ea356',

  oliveShadow: '#496138',
  oliveDark: '#5b7646',
  oliveMid: '#78945e',
  oliveLight: '#98b27b',
  oliveHighlight: '#b7c995',

  shrubDark: '#4d6c37',
  shrubLight: '#73934f',
  trunk: '#6b4a2c',
  trunkLight: '#87603b',
  shadow: 'rgba(34, 42, 26, 0.24)',
  shadowSoft: 'rgba(34, 42, 26, 0.14)',

  // Routes antiques pavées
  roadShoulder: 'rgba(198, 177, 136, 0.72)',
  roadMortar: '#b2a489',
  roadBase: '#d8ceb8',
  roadLight: '#e6decb',
  roadStoneA: '#e7dfd0',
  roadStoneB: '#dbd1bc',
  roadStoneC: '#cfc3aa',
  roadStoneD: '#efe8d9',
  roadCurb: '#f0e9db',
  roadJoint: '#9e9078',
  roadBorder: '#8d7f66',

  // Architecture antique
  limeTop: '#fbf7ee',
  limeLight: '#f6f1e5',
  limeShade: '#dfd6c3',
  limeDeep: '#c7bca6',

  terracottaLight: '#d56d46',
  terracottaBase: '#c8603c',
  terracottaDark: '#a64628',
  terracottaLine: '#8d391f',

  woodLight: '#a97444',
  woodBase: '#8c5a32',
  woodDark: '#694121',

  goldLight: '#e3bb62',
  goldBase: '#c99738',
  goldDark: '#9a7024',

  aegeanAccent: '#1d5d8a',
  aegeanBright: '#3282b8',
  wheatGold: '#e5ba4c',
  wheatDark: '#c5922b',

  // Overlays
  validFill: 'rgba(72, 168, 86, 0.36)',
  validStroke: '#2b8a3e',
  invalidFill: 'rgba(205, 68, 52, 0.38)',
  invalidStroke: '#b83227',
  appealFill: 'rgba(227, 187, 98, 0.24)',
  appealStroke: 'rgba(201, 151, 56, 0.65)',
  selectStroke: '#e3bb62',
};

// Couleurs RGB pour interpolation continue des prairies et de l'eau (zéro damier)
export const GRASS_STOPS = {
  dry: [196, 197, 116],   // #c4c574 (herbe dorée près des rochers)
  warm: [182, 195, 104],  // #b6c368 (prairie ensoleillée)
  mid: [157, 184, 88],    // #9db858 (vert olive tendre)
  lush: [138, 168, 76],   // #8aa84c (prairie fraîche)
  rich: [116, 152, 62],   // #74983e (près de la vallée fertile)
};

export const WATER_DEPTH_RGB = [
  [20, 83, 130],   // 0 fallback
  [70, 182, 201],  // 1 haut-fond turquoise (#46b6c9)
  [42, 143, 194],  // 2 côte azur (#2a8fc2)
  [30, 114, 168],  // 3 mer moyenne (#1e72a8)
  [20, 83, 130],   // 4 grand large saphir (#145382)
];

export const SAND_STOPS = {
  light: [241, 222, 169], // #f1dea9
  base: [232, 207, 148],  // #e8cf94
  warm: [222, 194, 132],  // #dec284
};
