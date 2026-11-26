// Authentic 2026 Battle d'Aura data: moves, tactical families, rivals, skins, ranks.

export const FAMILIES = {
  MEME: {
    id: 'MEME',
    label: 'LA REF',
    short: 'REF',
    beats: 'NONCHALANCE',
    beatenBy: 'FLEX',
    color: '#FF4D2D',
    bg: 'rgba(255, 77, 45, 0.16)',
    icon: '🎭',
    tagline: 'Fait exploser la foule de rire'
  },
  FLEX: {
    id: 'FLEX',
    label: 'FLEX',
    short: 'FLEX',
    beats: 'MEME',
    beatenBy: 'NONCHALANCE',
    color: '#FFB800',
    bg: 'rgba(255, 184, 0, 0.16)',
    icon: '⚡',
    tagline: 'Style acrobatique qui écrase les mèmes'
  },
  NONCHALANCE: {
    id: 'NONCHALANCE',
    label: 'SANG-FROID',
    short: 'FROID',
    beats: 'FLEX',
    beatenBy: 'MEME',
    color: '#00D4AA',
    bg: 'rgba(0, 212, 170, 0.16)',
    icon: '🗿',
    tagline: 'Impassible : ridicule les tryhards'
  }
};

export const MOVES = [
  // --- LA REF (MEME) ---
  {
    id: 'six_seven',
    name: 'Le 6-7',
    family: 'MEME',
    baseAura: 620,
    timingSpeed: 1.0, // easier timing
    hypeGain: 18,
    unlockedByDefault: true,
    unlockCost: 0,
    icon: '⚖️',
    shortDesc: 'Mains en balance, visage neutre : "Six... seven."',
    refInfo: 'Le geste culte des cours de récré 2026 : accessible, efficace, mais attention au spam !',
    crowdLines: ['SIX SEVEEEN !! ⚖️', 'Il a la ref 💀', 'Classique mais propre', '6-7 en plein milieu 😭']
  },
  {
    id: 'mewing',
    name: 'Mewing Sigma',
    family: 'MEME',
    baseAura: 780,
    timingSpeed: 1.18,
    hypeGain: 22,
    unlockedByDefault: true,
    unlockCost: 0,
    icon: '🤫',
    shortDesc: 'Chut + ligne de mâchoire ciselée + regard glacé.',
    refInfo: 'Le combo silence + mâchoire de statue grecque qui coupe la parole à toute l’arène.',
    crowdLines: ['SHHH 🤫🧏‍♂️', 'Mâchoire en titane 🗿', 'Bye-bye ! 🔥', '+1000 SIGMA']
  },
  {
    id: 'take_the_l',
    name: 'L de Grizou',
    family: 'MEME',
    baseAura: 860,
    timingSpeed: 1.28,
    hypeGain: 24,
    unlockedByDefault: false,
    unlockCost: 2200,
    icon: '👆',
    shortDesc: 'Main en L sur le front + petits sauts provocants.',
    refInfo: 'Le "Take the L" façon emote Fortnite : provocation pure pour faire rager l’adversaire.',
    crowdLines: ['TAKE THE L 😭🔥', 'Grizou prime !!', 'La dinguerie du L', 'Il va rager 💀']
  },
  {
    id: 'six_seven_floor',
    name: '6-7 au Sol',
    family: 'MEME',
    baseAura: 980,
    timingSpeed: 1.38,
    hypeGain: 28,
    unlockedByDefault: false,
    unlockCost: 4200,
    icon: '🛌',
    shortDesc: 'S’allonge par terre sur le dos pour placer le 6-7.',
    refInfo: 'Variante absurde qui brise totalement le rythme et retourne le public.',
    crowdLines: ['IL S’EST ALLONGÉ 💀', '6-7 AU SOL ??', 'Zéro honte +3000', 'MAÎTRE DE LA REF']
  },

  // --- SANG-FROID (NONCHALANCE) ---
  {
    id: 'piccolo',
    name: 'Pose Piccolo',
    family: 'NONCHALANCE',
    baseAura: 680,
    timingSpeed: 1.02,
    hypeGain: 20,
    unlockedByDefault: true,
    unlockCost: 0,
    icon: '🧥',
    shortDesc: 'Bras croisés, immobile, regard vers l’horizon.',
    refInfo: 'La pose d’anime ultime : ne rien faire avec une présence de boss final.',
    crowdLines: ['AURA D’ANIME 🌩️', 'Piccolo en personne', 'Le vent dans la cape', 'Trop serein 🗿']
  },
  {
    id: 'boat_kid',
    name: 'Boat Kid',
    family: 'NONCHALANCE',
    baseAura: 800,
    timingSpeed: 1.15,
    hypeGain: 24,
    unlockedByDefault: true,
    unlockCost: 0,
    icon: '🛶',
    shortDesc: 'Danse fluide et calme comme à l’avant du bateau.',
    refInfo: 'Inspiré de Rayyan (Pacu Jalur, été 2025) : le visage originel de l’aura farming mondial.',
    crowdLines: ['LE BOSS DU BATEAU 🛶', 'Calme olympien 🔥', 'Rayyan spirit ✨', 'Zéro effort 100% flow']
  },
  {
    id: 'le_vent',
    name: 'Le Vent',
    family: 'NONCHALANCE',
    baseAura: 900,
    timingSpeed: 1.28,
    hypeGain: 25,
    unlockedByDefault: false,
    unlockCost: 2600,
    icon: '💨',
    shortDesc: 'Tend la main pour saluer… puis la retire sèchement.',
    refInfo: 'L’entrée en matière la plus froide du répertoire : humiliation sans même hausser un sourcil.',
    crowdLines: ['LE VENT GLACIAL 🥶', 'OOF -5000 POUR LUI', 'Quel culot 💀', 'Froid comme la glace']
  },
  {
    id: 'the_exit',
    name: 'Sortie Sans Regard',
    family: 'NONCHALANCE',
    baseAura: 1020,
    timingSpeed: 1.4,
    hypeGain: 30,
    unlockedByDefault: false,
    unlockCost: 5200,
    icon: '🚶',
    shortDesc: 'Tourne le dos avant même le verdict de la foule.',
    refInfo: 'Le move des vétérans : partir comme si la victoire était déjà actée.',
    crowdLines: ['IL PART DÉJÀ ?? 🤯', 'MAIN CHARACTER', 'Il regarde même pas', 'AURA INFINIE 👑']
  },

  // --- FLEX (TECHNIQUE) ---
  {
    id: 'siuuu',
    name: 'SIUUU !',
    family: 'FLEX',
    baseAura: 720,
    timingSpeed: 1.08,
    hypeGain: 21,
    unlockedByDefault: true,
    unlockCost: 0,
    icon: '⚽',
    shortDesc: 'Saut, demi-tour en l’air et réception jambes plantées.',
    refInfo: 'La célébration CR7, incontournable dans tous les cercles de Mexico à Paris.',
    crowdLines: ['SIUUUUUUU !! ⚽🔥', 'CR7 DANS LE CERCLE', 'La réception propre', 'GOAT ENERGY 🐐']
  },
  {
    id: 'dab_360',
    name: 'Dab 360°',
    family: 'FLEX',
    baseAura: 840,
    timingSpeed: 1.24,
    hypeGain: 24,
    unlockedByDefault: false,
    unlockCost: 1800,
    icon: '🌀',
    shortDesc: 'Tour complet sauté + dab sec millimétré.',
    refInfo: 'Résurrection inattendue du dab en version 360 no-scope pour casser la dynamique.',
    crowdLines: ['360 NO SCOPE 🌀', 'Le retour du Dab !!', 'Trop rapide ⚡', 'Propre de fou']
  },
  {
    id: 'high_kick',
    name: 'High Kick Vide',
    family: 'FLEX',
    baseAura: 920,
    timingSpeed: 1.32,
    hypeGain: 26,
    unlockedByDefault: false,
    unlockCost: 3400,
    icon: '🥋',
    shortDesc: 'Coup de pied aérien inutile mais ultra intimidant.',
    refInfo: 'Intimidation pure façon art martial : zéro contact, 100% présence scénique.',
    crowdLines: ['IL A FRAPPÉ LE VENT 🥋', 'Bruce Lee du lycée', 'Souplesse +2000', 'Intimidation max ⚡']
  },
  {
    id: 'moscow_move',
    name: 'Moscow Move',
    family: 'FLEX',
    baseAura: 1080,
    timingSpeed: 1.44,
    hypeGain: 32,
    unlockedByDefault: false,
    unlockCost: 6000,
    icon: '🌪️',
    shortDesc: 'Accroupi au ras du sol, rotation cosaque millimétrée.',
    refInfo: 'Le move technique le plus redouté des battles : équilibre parfait à 5 cm du bitume.',
    crowdLines: ['MOSCOW MOVE !! 🌪️🔥', 'SES GENOUX EN ACIER', 'LÉGENDAIRE 👑', 'FIN DU GAME 💀']
  }
];

export const ULTIMATE_MOVE = {
  id: 'main_character',
  name: 'Éveil Main Character',
  family: 'ULTIMATE',
  baseAura: 2200,
  timingSpeed: 1.15,
  icon: '👑',
  shortDesc: 'Slow-mo cinématique, flashs partout, toute la foule crie ton nom.',
  crowdLines: ['MAIN CHARACTER 👑🔥', '+5000 AURA INSTANT', 'LE CERCLE EXPLOSE 💥', 'CLIP ÇA SUR TIKTOK 📱']
};

export const RIVALS = [
  {
    id: 'leo',
    name: 'Léo "6-7"',
    title: 'Roi de la Récré',
    arena: 'Cour du Lycée',
    arenaId: 'lycee',
    difficulty: 1,
    tagline: 'Enchaîne les refs TikTok à la vitesse de la lumière.',
    introLine: '« T’as même pas la ref frérot, prépare-toi. »',
    winLine: '« Ok t’as de l’aura… je te mets sur ma story. »',
    loseLine: '« Six-seven ! Retourne t’entraîner devant ton miroir ! »',
    accent: '#FF6B35',
    skin: 'leo_street',
    aiPower: 0.78,
    stareFrequency: 0.25,
    roundSeconds: 45,
    rewardAura: 1600,
    weights: { MEME: 0.52, FLEX: 0.26, NONCHALANCE: 0.22 },
    moves: ['six_seven', 'mewing', 'siuuu', 'piccolo']
  },
  {
    id: 'ines',
    name: 'Inès "Sigma"',
    title: 'Reine du Sang-Froid',
    arena: 'Parvis du Métro',
    arenaId: 'metro',
    difficulty: 2,
    tagline: 'Ne cligne jamais des yeux. Maîtrise le Boat Kid et le Vent.',
    introLine: '« Essaye même pas de sourire, tu perds direct. »',
    winLine: '« Pas mal… t’as gardé ton sang-froid. Respect. »',
    loseLine: '« Trop d’efforts. Trop de malaise. -2000 aura. »',
    accent: '#00D4AA',
    skin: 'survet',
    aiPower: 0.94,
    stareFrequency: 0.36,
    roundSeconds: 50,
    rewardAura: 2600,
    weights: { NONCHALANCE: 0.5, MEME: 0.28, FLEX: 0.22 },
    moves: ['boat_kid', 'piccolo', 'le_vent', 'mewing']
  },
  {
    id: 'mateo',
    name: 'Mateo "El Pro"',
    title: 'Champion de Málaga',
    arena: 'Plaza de Málaga',
    arenaId: 'malaga',
    difficulty: 3,
    tagline: 'Venu tout droit des tournois espagnols avec son Moscow Move.',
    introLine: '« 150 personnes m’ont applaudi à Málaga. À ton tour ! »',
    winLine: '« ¡Brutal! T’es officiellement validé en finale ! »',
    loseLine: '« ¡SIUUU! Personne ne rivalise avec le Moscow Move ! »',
    accent: '#FFB800',
    skin: 'frog',
    aiPower: 1.08,
    stareFrequency: 0.42,
    roundSeconds: 55,
    rewardAura: 3800,
    weights: { FLEX: 0.5, MEME: 0.25, NONCHALANCE: 0.25 },
    moves: ['siuuu', 'dab_360', 'high_kick', 'moscow_move']
  },
  {
    id: 'proviseur',
    name: 'M. Moreau',
    title: 'Le Proviseur Impassible',
    arena: 'Place de la République',
    arenaId: 'republique',
    difficulty: 4,
    tagline: 'Costume impeccable, zéro émotion. La légende virale des lycées.',
    introLine: '« Carnet de correspondance… ou battle d’aura. Choisissez. »',
    winLine: '« Remarquable tenue. +10 000 aura et félicitations du conseil. »',
    loseLine: '« Convoqué dans mon bureau. Zéro aura. »',
    accent: '#FF3B5C',
    skin: 'proviseur',
    aiPower: 1.22,
    stareFrequency: 0.48,
    roundSeconds: 60,
    rewardAura: 6000,
    weights: { NONCHALANCE: 0.38, FLEX: 0.32, MEME: 0.3 },
    moves: ['piccolo', 'le_vent', 'the_exit', 'moscow_move', 'six_seven_floor']
  }
];

export const SKINS = [
  {
    id: 'street',
    name: 'Street Classic',
    desc: 'Hoodie oversize & sneakers',
    unlockedByDefault: true,
    unlockCost: 0,
    topColor: '#232832',
    accentColor: '#FFB800',
    pantsColor: '#171A20',
    hat: 'cap'
  },
  {
    id: 'survet',
    name: 'Survêt Tech',
    desc: 'Ensemble urbain bande néon',
    unlockedByDefault: true,
    unlockCost: 0,
    topColor: '#12262A',
    accentColor: '#00D4AA',
    pantsColor: '#0E1C1F',
    hat: 'shades'
  },
  {
    id: 'frog',
    name: 'Costume Grenouille',
    desc: 'Clin d’œil viral de Mexico !',
    unlockedByDefault: false,
    unlockCost: 3000,
    topColor: '#2FA84F',
    accentColor: '#B8F25A',
    pantsColor: '#237A3A',
    hat: 'frog'
  },
  {
    id: 'proviseur',
    name: 'Costume Proviseur',
    desc: 'Cravate rouge, autorité absolue',
    unlockedByDefault: false,
    unlockCost: 5500,
    topColor: '#1C2230',
    accentColor: '#FF3B5C',
    pantsColor: '#131722',
    hat: 'glasses'
  }
];

export const AURA_COLORS = [
  { id: 'gold', name: 'Or Solaire', hex: '#FFB800', glow: 'rgba(255, 184, 0, 0.45)' },
  { id: 'teal', name: 'Cyan Glacé', hex: '#00D4AA', glow: 'rgba(0, 212, 170, 0.45)' },
  { id: 'coral', name: 'Flamme Corail', hex: '#FF4D2D', glow: 'rgba(255, 77, 45, 0.45)' },
  { id: 'lime', name: 'Émeraude Pop', hex: '#A6FF00', glow: 'rgba(166, 255, 0, 0.45)' }
];

export const RANKS = [
  { minScore: 0, title: 'NPC de la Cour', badge: '🤖' },
  { minScore: 2500, title: 'Apprenti Farmer', badge: '🌱' },
  { minScore: 5500, title: 'Il a la Ref', badge: '🎭' },
  { minScore: 9000, title: 'Sigma Certifié', badge: '🗿' },
  { minScore: 13500, title: 'Main Character', badge: '👑' },
  { minScore: 18500, title: 'Légende de l’Aura', badge: '🔥' }
];

export const RIVAL_ONLY_SKINS = {
  leo_street: {
    id: 'leo_street',
    name: 'Street Coral',
    topColor: '#3B1E1D',
    accentColor: '#FF5C35',
    pantsColor: '#1E1719',
    hat: 'cap'
  }
};

export const ENDLESS_RIVAL = {
  id: 'endless',
  name: 'Cercle Infini',
  title: 'Défi Viral Non-Stop',
  arena: 'Esplanade Live TikTok',
  arenaId: 'republique',
  difficulty: 2,
  tagline: '90 secondes non-stop pour exploser ton record d’Aura mondial !',
  introLine: '« 12 000 personnes regardent le live. Montre ton aura ! »',
  winLine: '« LE CHAT EXPLOSE !! Record enregistré dans le cercle ! »',
  loseLine: '« Fin du live ! Reviens farmer encore plus fort ! »',
  accent: '#FF4D2D',
  skin: 'frog',
  aiPower: 0.92,
  stareFrequency: 0.34,
  roundSeconds: 90,
  rewardAura: 3200,
  weights: { MEME: 0.34, FLEX: 0.33, NONCHALANCE: 0.33 },
  moves: ['six_seven', 'mewing', 'piccolo', 'boat_kid', 'siuuu', 'dab_360', 'high_kick', 'moscow_move']
};

export const TIKTOK_USERS = [
  '@yanis_93',
  '@chloe.pov',
  '@nalf_aura',
  '@malaga_drip',
  '@rayyan_boat',
  '@kamel.sigma',
  '@lina_lycee',
  '@enzo_67'
];

export const STARE_TAUNTS = [
  '« T’as cligné des yeux !! »',
  '« Regarde tes chaussures mdrr »',
  '« Il va rigoler !! 😂 »',
  '« T’as dit maman au prof ? »',
  '« Souris pour TikTok 📸 »',
  '« Pourquoi tu trembles ? »'
];

export function getMoveById(id) {
  if (id === ULTIMATE_MOVE.id) return ULTIMATE_MOVE;
  return MOVES.find((m) => m.id === id) || MOVES[0];
}

export function getRivalById(id) {
  if (id === ENDLESS_RIVAL.id) return ENDLESS_RIVAL;
  return RIVALS.find((r) => r.id === id) || RIVALS[0];
}

export function getSkinById(id) {
  if (RIVAL_ONLY_SKINS[id]) return RIVAL_ONLY_SKINS[id];
  return SKINS.find((s) => s.id === id) || SKINS[0];
}

export function getAuraColorById(id) {
  return AURA_COLORS.find((c) => c.id === id) || AURA_COLORS[0];
}

export function getRankForScore(score) {
  let rank = RANKS[0];
  for (const r of RANKS) {
    if (score >= r.minScore) rank = r;
  }
  return rank;
}
