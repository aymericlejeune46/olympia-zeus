export const PALETTE = {
  // Mer Égée & côtes (4 niveaux de profondeur : haut-fond turquoise -> saphir profond)
  waterShallow: '#4ec2cf',
  waterCoast: '#2b93c4',
  waterMid: '#1d71a8',
  waterDeep: '#134e7c',
  waterSubmergedSand: '#96d9c8',
  waterFoam: '#f5fbff',

  // Sable & galets méditerranéens
  sandLight: '#f3e3b4',
  sandBase: '#e8d19b',
  sandShade: '#d4b87d',
  sandWet: '#c2a56e',
  pebbleLight: '#e6dcc5',
  pebbleDark: '#a89c84',

  // Prairies helléniques (teintes chaudes oliveraie/dorées, sans vert acide)
  grassA: '#b5bf6e',
  grassB: '#9eb35d',
  grassC: '#89a14e',
  grassDry: '#c6c37d',
  grassLush: '#789644',
  grassStroke: 'rgba(104, 124, 52, 0.0)',
  grassTuftLight: '#cfd286',
  grassTuftDark: '#69843c',

  // Terres fertiles alluviales (harmonieuses avec la prairie)
  fertileBase: '#6f963d',
  fertileAlt: '#648b36',
  fertileFurrow: '#7a653f',
  fertileHighlight: '#8fb254',

  // Calcaire & Marbre du Pentélique (crème ensoleillé chaud -> parois bleu-ardoise fraîches, zéro blanc aveuglant)
  rockTop: '#dfd5be',
  rockLight: '#d8ccb2',
  rockLeft: '#c5b79c',
  rockBase: '#baab8e',
  rockRight: '#857f73',
  rockShade: '#767166',
  rockCrevice: '#57534b',
  marbleTop: '#ece5d6',
  marbleLight: '#e4dccb',
  marbleLeft: '#d6cebc',
  marbleRight: '#7e8da3',
  marbleDeepShade: '#62738c',
  marbleVein: 'rgba(138, 146, 158, 0.32)',
  marbleVeinBlue: 'rgba(104, 124, 150, 0.34)',
  marbleVeinGold: 'rgba(186, 162, 118, 0.30)',
  marbleGlint: 'rgba(255, 253, 246, 0.78)',

  // Arbres méditerranéens : Cyprès sculptés, Oliviers argentés, Pins parasols & Sous-bois
  woodlandFloorA: '#7f9848',
  woodlandFloorB: '#6d873b',
  woodlandMoss: '#5c7634',

  cypressDeep: '#183422',
  cypressShadow: '#204229',
  cypressDark: '#295330',
  cypressMid: '#3a6a38',
  cypressLight: '#568b46',
  cypressTip: '#79ab58',

  oliveDeep: '#3a5235',
  oliveShadow: '#4c6740',
  oliveDark: '#5e7c4c',
  oliveMid: '#799760',
  oliveLight: '#9ab77e',
  oliveHighlight: '#c4d8a0',
  oliveGlint: '#dceac2',

  pineDeep: '#244020',
  pineShadow: '#2d502a',
  pineMid: '#3c6b36',
  pineLight: '#568944',
  pineTip: '#78aa56',
  pineBarkDark: '#5b3720',
  pineBarkLight: '#98623b',

  shrubDark: '#446134',
  shrubMid: '#5b7c42',
  shrubLight: '#7b9c54',
  trunk: '#5e4128',
  trunkLight: '#8a6948',
  trunkOliveDark: '#544537',
  trunkOliveLight: '#93836d',

  // Ombres fraîches méditerranéennes (teinte bleu-ardoise douce)
  shadow: 'rgba(22, 36, 48, 0.26)',
  shadowSoft: 'rgba(22, 36, 48, 0.13)',
  shadowCool: 'rgba(22, 36, 52, 0.25)',

  // Routes antiques pavées (dalles calcaires & travertin)
  roadShoulder: 'rgba(176, 158, 118, 0.44)',
  roadVerge: 'rgba(148, 146, 94, 0.34)',
  roadMortar: '#9c8f78',
  roadBase: '#d8ceb7',
  roadLight: '#ebe4d2',
  roadStoneA: '#ebe4d4',
  roadStoneB: '#ded5c0',
  roadStoneC: '#d1c6ae',
  roadStoneD: '#f3ede0',
  roadCurb: '#f2ece0',
  roadCurbShade: '#b5a890',
  roadJoint: '#8f816a',
  roadBorder: '#9b8d74',

  // Architecture antique
  limeTop: '#fcf8ef',
  limeLight: '#f6f0e3',
  limeShade: '#d5cec0',
  limeDeep: '#bbb4a6',

  terracottaLight: '#e37e50',
  terracottaBase: '#ca623b',
  terracottaDark: '#9e4124',
  terracottaLine: '#823119',

  woodLight: '#b27b48',
  woodBase: '#8e5b32',
  woodDark: '#633c1e',

  goldLight: '#ebd47a',
  goldBase: '#cf9e3c',
  goldDark: '#9a7022',

  aegeanAccent: '#1c5c8c',
  aegeanBright: '#3286bd',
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
  dry: [198, 194, 126],   // #c6c27e (herbe sèche dorée près des rochers)
  warm: [181, 190, 110],  // #b5be6e (prairie ensoleillée dorée-olive)
  mid: [158, 178, 94],    // #9eb25e (vert olive doux)
  lush: [137, 161, 78],   // #89a14e (prairie fraîche méditerranéenne)
  rich: [118, 148, 66],   // #769442 (lisière vallée fertile)
};

export const WATER_DEPTH_RGB = [
  [19, 78, 124],   // 0 fallback
  [78, 194, 207],  // 1 haut-fond turquoise cristallin (#4ec2cf)
  [43, 147, 196],  // 2 côte azur lumineuse (#2b93c4)
  [29, 113, 168],  // 3 mer moyenne (#1d71a8)
  [19, 78, 124],   // 4 grand large saphir (#134e7c)
];

export const SAND_STOPS = {
  light: [243, 227, 180], // #f3e3b4
  base: [232, 209, 155],  // #e8d19b
  warm: [218, 192, 136],  // #dac088
};
