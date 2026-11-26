// Pure deterministic Battle d'Aura game engine (DOM-free for easy unit testing).

import {
  FAMILIES,
  MOVES,
  ULTIMATE_MOVE,
  RIVALS,
  SKINS,
  getMoveById,
  getRivalById,
  getRankForScore,
  STARE_TAUNTS
} from './data.js';

export const DEFAULT_DECK = ['six_seven', 'piccolo', 'siuuu', 'boat_kid'];

export function createDefaultProfile() {
  return {
    auraWallet: 0,
    totalWins: 0,
    bestScore: 0,
    unlockedMoves: MOVES.filter((m) => m.unlockedByDefault).map((m) => m.id),
    unlockedSkins: SKINS.filter((s) => s.unlockedByDefault).map((s) => s.id),
    deck: [...DEFAULT_DECK],
    skinId: 'street',
    auraColorId: 'gold',
    rivalStars: {}, // { leo: 3, ines: 2, ... }
    soundEnabled: true,
    seenTutorial: false
  };
}

export function sanitizeProfile(raw) {
  const base = createDefaultProfile();
  if (!raw || typeof raw !== 'object') return base;

  const validMoveIds = new Set(MOVES.map((m) => m.id));
  const validSkinIds = new Set(SKINS.map((s) => s.id));

  const unlockedMoves = Array.from(
    new Set([
      ...base.unlockedMoves,
      ...(Array.isArray(raw.unlockedMoves) ? raw.unlockedMoves.filter((id) => validMoveIds.has(id)) : [])
    ])
  );
  const unlockedSkins = Array.from(
    new Set([
      ...base.unlockedSkins,
      ...(Array.isArray(raw.unlockedSkins) ? raw.unlockedSkins.filter((id) => validSkinIds.has(id)) : [])
    ])
  );

  let deck = Array.isArray(raw.deck)
    ? raw.deck.filter((id) => unlockedMoves.includes(id))
    : [...DEFAULT_DECK];
  deck = Array.from(new Set(deck));
  for (const fallback of unlockedMoves) {
    if (deck.length >= 4) break;
    if (!deck.includes(fallback)) deck.push(fallback);
  }
  deck = deck.slice(0, 4);

  return {
    auraWallet: Number.isFinite(raw.auraWallet) ? Math.max(0, Math.floor(raw.auraWallet)) : 0,
    totalWins: Number.isFinite(raw.totalWins) ? Math.max(0, Math.floor(raw.totalWins)) : 0,
    bestScore: Number.isFinite(raw.bestScore) ? Math.max(0, Math.floor(raw.bestScore)) : 0,
    unlockedMoves,
    unlockedSkins,
    deck,
    skinId: unlockedSkins.includes(raw.skinId) ? raw.skinId : 'street',
    auraColorId: typeof raw.auraColorId === 'string' ? raw.auraColorId : 'gold',
    rivalStars: raw.rivalStars && typeof raw.rivalStars === 'object' ? { ...raw.rivalStars } : {},
    soundEnabled: raw.soundEnabled !== false,
    seenTutorial: Boolean(raw.seenTutorial)
  };
}

export function isRivalUnlocked(profile, rivalId) {
  const idx = RIVALS.findIndex((r) => r.id === rivalId);
  if (idx <= 0) return true;
  const prevId = RIVALS[idx - 1].id;
  return (profile.rivalStars[prevId] || 0) >= 1;
}

export function buyMove(profile, moveId) {
  const move = getMoveById(moveId);
  if (!move || move.family === 'ULTIMATE') return { ok: false, reason: 'invalid' };
  if (profile.unlockedMoves.includes(moveId)) return { ok: false, reason: 'owned' };
  if (profile.auraWallet < move.unlockCost) return { ok: false, reason: 'funds' };

  return {
    ok: true,
    profile: {
      ...profile,
      auraWallet: profile.auraWallet - move.unlockCost,
      unlockedMoves: [...profile.unlockedMoves, moveId]
    }
  };
}

export function buySkin(profile, skinId) {
  const skin = SKINS.find((s) => s.id === skinId);
  if (!skin) return { ok: false, reason: 'invalid' };
  if (profile.unlockedSkins.includes(skinId)) return { ok: false, reason: 'owned' };
  if (profile.auraWallet < skin.unlockCost) return { ok: false, reason: 'funds' };

  return {
    ok: true,
    profile: {
      ...profile,
      auraWallet: profile.auraWallet - skin.unlockCost,
      unlockedSkins: [...profile.unlockedSkins, skinId],
      skinId
    }
  };
}

export function toggleDeckMove(profile, moveId) {
  if (!profile.unlockedMoves.includes(moveId)) return profile;
  if (profile.deck.includes(moveId)) {
    // Keep at least 1? UI replaces slot cleanly; don't allow empty deck
    return profile;
  }
  // Replace oldest move (shift) or swap last
  const nextDeck = [...profile.deck.slice(1), moveId];
  return { ...profile, deck: nextDeck };
}

export function setDeckSlot(profile, slotIndex, moveId) {
  if (!profile.unlockedMoves.includes(moveId)) return profile;
  if (slotIndex < 0 || slotIndex > 3) return profile;
  const next = [...profile.deck];
  const existingIndex = next.indexOf(moveId);
  if (existingIndex !== -1) {
    // Swap
    const temp = next[slotIndex];
    next[slotIndex] = moveId;
    next[existingIndex] = temp;
  } else {
    next[slotIndex] = moveId;
  }
  return { ...profile, deck: next };
}

/**
 * Evaluates tactical matchup between player move family and rival telegraphed family.
 * MEME > NONCHALANCE, FLEX > MEME, NONCHALANCE > FLEX.
 */
export function evaluateMatchup(playerFamily, rivalFamily) {
  if (playerFamily === 'ULTIMATE') return 'ULTIMATE';
  if (!rivalFamily || !FAMILIES[playerFamily] || !FAMILIES[rivalFamily]) return 'NEUTRAL';
  if (FAMILIES[playerFamily].beats === rivalFamily) return 'COUNTER';
  if (FAMILIES[rivalFamily].beats === playerFamily) return 'COUNTERED';
  return 'MIRROR';
}

/**
 * Evaluates timing accuracy where `progress` goes from 0 -> 1.
 * Sweet spot is centered at `target` (default 0.78).
 */
export function evaluateTiming(progress, target = 0.78) {
  const diff = Math.abs(progress - target);
  if (diff <= 0.085) {
    return { grade: 'PERFECT', label: 'AURA PARFAITE !', mult: 1.45, cringe: false };
  }
  if (diff <= 0.19) {
    return { grade: 'PROPRE', label: 'PROPRE', mult: 1.05, cringe: false };
  }
  if (diff <= 0.30) {
    return { grade: 'BOF', label: 'MOYEN', mult: 0.65, cringe: false };
  }
  return { grade: 'MALAISE', label: 'MALAISE !', mult: -0.55, cringe: true };
}

/**
 * Anti-spam Freshness: repeating the same move consecutively makes the crowd bored/cringe.
 */
export function getMoveFreshness(state, moveId) {
  if (moveId === ULTIMATE_MOVE.id) return { count: 0, mult: 1.0, label: 'ULTIME' };
  const recent = state.moveHistory;
  let consecutive = 0;
  for (let i = recent.length - 1; i >= 0; i--) {
    if (recent[i] === moveId) consecutive++;
    else break;
  }
  if (consecutive === 0) return { count: 0, mult: 1.0, label: 'FRAIS' };
  if (consecutive === 1) return { count: 1, mult: 0.68, label: 'DÉJÀ VU' };
  return { count: consecutive, mult: 0.35, label: 'SPAM CRINGE' };
}

export function pickRivalIntent(rival, rng = Math.random) {
  const r = rng();
  const w = rival.weights;
  let family = 'MEME';
  if (r < w.MEME) family = 'MEME';
  else if (r < w.MEME + w.FLEX) family = 'FLEX';
  else family = 'NONCHALANCE';

  const candidates = rival.moves
    .map((id) => getMoveById(id))
    .filter((m) => m.family === family);
  const move = candidates.length > 0
    ? candidates[Math.floor(rng() * candidates.length)]
    : getMoveById(rival.moves[Math.floor(rng() * rival.moves.length)]);

  return {
    family: move.family,
    moveId: move.id,
    moveName: move.name
  };
}

export function createBattleState(rivalId, deck = DEFAULT_DECK, rng = Math.random) {
  const rival = getRivalById(rivalId);
  const firstIntent = pickRivalIntent(rival, rng);

  return {
    rivalId: rival.id,
    rival,
    deck: [...deck],
    phase: 'INTRO', // INTRO | CHOOSE | TIMING | STARE_DOWN | RESOLVE | FINISHED
    phaseTimer: 1.6,
    timeLeft: rival.roundSeconds,
    maxTime: rival.roundSeconds,
    turn: 1,
    balance: 50, // 0 = rival KO wins, 100 = player KO wins
    playerAura: 1000,
    rivalAura: 1000,
    hype: 0, // 0..100 -> Ultimate ready at 100
    streak: 0,
    bestStreak: 0,
    perfectCount: 0,
    counterCount: 0,
    cringeCount: 0,
    stareWins: 0,
    moveHistory: [],
    rivalIntent: firstIntent,
    chooseTimeLeft: 6.5,
    chooseMaxTime: 6.5,
    activeMove: null,
    timing: {
      progress: 0,
      target: 0.78,
      speed: 0.85,
      resolved: false
    },
    stareDown: {
      active: false,
      elapsed: 0,
      duration: 2.8,
      holding: false,
      calmness: 50, // keep holding -> fills to 100, release early or late start fails
      taunt: STARE_TAUNTS[0],
      tauntTimer: 0,
      shakeIntensity: 0
    },
    lastExchange: null,
    playerAnim: { id: 'idle', time: 0, duration: 1.0 },
    rivalAnim: { id: 'idle', time: 0, duration: 1.0 },
    result: null // { won, ko, finalAura, stars, rewardWallet, rank }
  };
}

export function startMoveTiming(state, moveId) {
  if (state.phase !== 'CHOOSE') return state;
  const isUlt = moveId === ULTIMATE_MOVE.id;
  if (isUlt && state.hype < 100) return state;

  const move = getMoveById(moveId);
  // Timing speed scales mildly with move difficulty & rival difficulty
  const diffFactor = 0.88 + state.rival.difficulty * 0.08;
  const speed = 0.74 * move.timingSpeed * diffFactor;

  return {
    ...state,
    phase: 'TIMING',
    activeMove: move,
    timing: {
      progress: 0,
      target: 0.78,
      speed,
      resolved: false
    },
    playerAnim: { id: 'windup', time: 0, duration: 1.2 },
    rivalAnim: { id: 'telegraph', time: 0, duration: 1.2 }
  };
}

export function resolveMoveTiming(state, rng = Math.random) {
  if (state.phase !== 'TIMING' || !state.activeMove) return state;

  const move = state.activeMove;
  const isUlt = move.family === 'ULTIMATE';
  const timingRes = evaluateTiming(state.timing.progress, state.timing.target);
  const matchup = evaluateMatchup(move.family, state.rivalIntent.family);
  const freshness = getMoveFreshness(state, move.id);

  // Matchup multiplier
  let matchupMult = 1.0;
  let matchupLabel = '';
  if (matchup === 'ULTIMATE') {
    matchupMult = 1.6;
    matchupLabel = 'ÉVEIL MAIN CHARACTER !';
  } else if (matchup === 'COUNTER') {
    matchupMult = 1.42;
    matchupLabel = 'CONTRE PARFAIT !';
  } else if (matchup === 'COUNTERED') {
    matchupMult = 0.68;
    matchupLabel = 'CONTRÉ...';
  } else {
    matchupLabel = 'DUEL ÉGAL';
  }

  // Rival move score
  const rivalMove = getMoveById(state.rivalIntent.moveId);
  const rivalVariance = 0.88 + rng() * 0.24;
  let rivalDelta = Math.round(rivalMove.baseAura * state.rival.aiPower * rivalVariance);

  // Player score
  let playerDelta;
  let streak = state.streak;
  let hype = isUlt ? 0 : state.hype;
  let perfectCount = state.perfectCount;
  let counterCount = state.counterCount;
  let cringeCount = state.cringeCount;

  if (timingRes.cringe) {
    // Malaise! Lose aura & break streak
    playerDelta = -Math.round(move.baseAura * 0.55);
    streak = 0;
    cringeCount += 1;
    hype = Math.max(0, hype - 12);
    // Rival capitalizes on your cringe
    rivalDelta = Math.round(rivalDelta * 1.15);
  } else {
    const streakBonus = 1 + Math.min(streak, 6) * 0.1;
    playerDelta = Math.round(
      move.baseAura * timingRes.mult * matchupMult * freshness.mult * streakBonus
    );
    if (timingRes.grade === 'PERFECT') {
      streak += 1;
      perfectCount += 1;
    } else if (timingRes.grade === 'PROPRE') {
      streak += 1;
    } else {
      streak = 0;
    }
    if (matchup === 'COUNTER') {
      counterCount += 1;
      rivalDelta = Math.round(rivalDelta * 0.62);
    } else if (isUlt) {
      rivalDelta = Math.round(rivalDelta * 0.35);
    }
    if (!isUlt) {
      const hypeBonus =
        move.hypeGain +
        (timingRes.grade === 'PERFECT' ? 12 : 0) +
        (matchup === 'COUNTER' ? 10 : 0);
      hype = Math.min(100, hype + Math.round(hypeBonus * freshness.mult));
    }
  }

  // Balance tug-of-war shift
  const net = playerDelta - rivalDelta;
  const balanceShift = Math.max(-24, Math.min(28, net / 48));
  const nextBalance = Math.max(0, Math.min(100, state.balance + balanceShift));
  const nextPlayerAura = Math.max(0, state.playerAura + playerDelta);
  const nextRivalAura = Math.max(0, state.rivalAura + rivalDelta);
  const bestStreak = Math.max(state.bestStreak, streak);

  const crowdPool = timingRes.cringe
    ? ['MALAISE 😭 -500', 'IL A FORCÉ 💀', 'CRINGE ALERT 🚨', 'Trop tryhard…']
    : move.crowdLines;
  const crowdComment = crowdPool[Math.floor(rng() * crowdPool.length)];

  const moveHistory = isUlt ? state.moveHistory : [...state.moveHistory.slice(-5), move.id];

  const nextState = {
    ...state,
    phase: 'RESOLVE',
    phaseTimer: isUlt ? 1.75 : 1.25,
    balance: nextBalance,
    playerAura: nextPlayerAura,
    rivalAura: nextRivalAura,
    hype,
    streak,
    bestStreak,
    perfectCount,
    counterCount,
    cringeCount,
    moveHistory,
    lastExchange: {
      moveId: move.id,
      moveName: move.name,
      rivalMoveName: rivalMove.name,
      timingGrade: timingRes.grade,
      timingLabel: timingRes.label,
      matchup,
      matchupLabel,
      freshnessLabel: freshness.label,
      playerDelta,
      rivalDelta,
      crowdComment,
      isUlt,
      cringe: timingRes.cringe
    },
    playerAnim: { id: timingRes.cringe ? 'stumble' : move.id, time: 0, duration: isUlt ? 1.7 : 1.2 },
    rivalAnim: {
      id: isUlt || matchup === 'COUNTER' ? 'stumble' : rivalMove.id,
      time: 0,
      duration: 1.2
    }
  };

  // Immediate KO check
  if (nextBalance >= 100 || nextBalance <= 0) {
    return finalizeBattle(nextState, nextBalance >= 100, true);
  }
  return nextState;
}

export function triggerTimeOutPenalty(state, rng = Math.random) {
  if (state.phase !== 'CHOOSE') return state;
  const rivalMove = getMoveById(state.rivalIntent.moveId);
  const rivalDelta = Math.round(rivalMove.baseAura * state.rival.aiPower * 1.15);
  const playerDelta = -450;
  const nextBalance = Math.max(0, state.balance - 14);
  const nextState = {
    ...state,
    phase: 'RESOLVE',
    phaseTimer: 1.1,
    balance: nextBalance,
    playerAura: Math.max(0, state.playerAura + playerDelta),
    rivalAura: state.rivalAura + rivalDelta,
    streak: 0,
    cringeCount: state.cringeCount + 1,
    lastExchange: {
      moveId: 'freeze',
      moveName: 'Hésitation...',
      rivalMoveName: rivalMove.name,
      timingGrade: 'MALAISE',
      timingLabel: 'TROP LENT !',
      matchup: 'COUNTERED',
      matchupLabel: 'FIGÉ DE PEUR',
      freshnessLabel: '',
      playerDelta,
      rivalDelta,
      crowdComment: 'IL A BUGGÉ 💀 -450',
      isUlt: false,
      cringe: true
    },
    playerAnim: { id: 'stumble', time: 0, duration: 1.1 },
    rivalAnim: { id: rivalMove.id, time: 0, duration: 1.1 }
  };

  if (nextBalance <= 0) {
    return finalizeBattle(nextState, false, true);
  }
  return nextState;
}

export function startStareDown(state, rng = Math.random) {
  return {
    ...state,
    phase: 'STARE_DOWN',
    stareDown: {
      active: true,
      elapsed: 0,
      duration: 2.6,
      holding: false,
      holdTime: 0,
      calmness: 45,
      taunt: STARE_TAUNTS[Math.floor(rng() * STARE_TAUNTS.length)],
      tauntTimer: 0.9,
      shakeIntensity: 0
    },
    playerAnim: { id: 'piccolo', time: 0, duration: 3.0 },
    rivalAnim: { id: 'mewing', time: 0, duration: 3.0 }
  };
}

export function setStareHolding(state, isHolding) {
  if (state.phase !== 'STARE_DOWN') return state;
  return {
    ...state,
    stareDown: {
      ...state.stareDown,
      holding: Boolean(isHolding)
    }
  };
}

export function resolveStareDown(state, won, rng = Math.random) {
  const playerDelta = won ? 1350 : -800;
  const rivalDelta = won ? 0 : 750;
  const nextBalance = Math.max(0, Math.min(100, state.balance + (won ? 16 : -14)));
  const nextHype = won ? Math.min(100, state.hype + 28) : Math.max(0, state.hype - 10);

  const nextState = {
    ...state,
    phase: 'RESOLVE',
    phaseTimer: 1.25,
    balance: nextBalance,
    playerAura: Math.max(0, state.playerAura + playerDelta),
    rivalAura: state.rivalAura + rivalDelta,
    hype: nextHype,
    streak: won ? state.streak + 1 : 0,
    bestStreak: Math.max(state.bestStreak, won ? state.streak + 1 : state.streak),
    stareWins: state.stareWins + (won ? 1 : 0),
    cringeCount: state.cringeCount + (won ? 0 : 1),
    stareDown: { ...state.stareDown, active: false, holding: false },
    lastExchange: {
      moveId: 'stare_down',
      moveName: 'Duel de Regard',
      rivalMoveName: 'Provocation',
      timingGrade: won ? 'PERFECT' : 'MALAISE',
      timingLabel: won ? 'IMPERTURBABLE 🗿' : 'TU AS SOURI ! 😂',
      matchup: won ? 'COUNTER' : 'COUNTERED',
      matchupLabel: won ? 'SANG-FROID MAX' : 'CRACKED !',
      freshnessLabel: '',
      playerDelta,
      rivalDelta,
      crowdComment: won ? 'SANG-FROID ABSOLU 🗿 +1350' : 'IL A RIGOLÉ 😂 -800',
      isUlt: false,
      cringe: !won
    },
    playerAnim: { id: won ? 'piccolo' : 'stumble', time: 0, duration: 1.2 },
    rivalAnim: { id: won ? 'stumble' : 'take_the_l', time: 0, duration: 1.2 }
  };

  if (nextBalance >= 100 || nextBalance <= 0) {
    return finalizeBattle(nextState, nextBalance >= 100, true);
  }
  return nextState;
}

export function finalizeBattle(state, won, ko = false) {
  const timeBonus = won ? Math.round(state.timeLeft * 35) : 0;
  const koBonus = won && ko ? 1500 : 0;
  const finalAura = state.playerAura + timeBonus + koBonus;
  let stars = 0;
  if (won) {
    stars = 1;
    if (state.balance >= 68 || state.bestStreak >= 3) stars = 2;
    if ((state.balance >= 84 || ko) && state.cringeCount <= 1) stars = 3;
  }
  const rewardWallet = won
    ? Math.round(state.rival.rewardAura * (0.75 + stars * 0.25))
    : Math.round(state.rival.rewardAura * 0.25);

  return {
    ...state,
    phase: 'FINISHED',
    playerAnim: { id: won ? 'victory' : 'defeat', time: 0, duration: 4 },
    rivalAnim: { id: won ? 'defeat' : 'victory', time: 0, duration: 4 },
    result: {
      won,
      ko,
      finalAura,
      timeBonus,
      koBonus,
      stars,
      rewardWallet,
      rank: getRankForScore(finalAura)
    }
  };
}

export function applyBattleResultToProfile(profile, state) {
  if (!state.result) return profile;
  const { won, finalAura, stars, rewardWallet } = state.result;
  const prevStars = profile.rivalStars[state.rivalId] || 0;
  return {
    ...profile,
    auraWallet: profile.auraWallet + rewardWallet,
    totalWins: profile.totalWins + (won ? 1 : 0),
    bestScore: Math.max(profile.bestScore, finalAura),
    rivalStars: {
      ...profile.rivalStars,
      [state.rivalId]: Math.max(prevStars, stars)
    },
    seenTutorial: true
  };
}

/**
 * Advances battle simulation by `dt` seconds.
 */
export function stepBattle(state, dt, rng = Math.random) {
  if (state.phase === 'FINISHED') {
    return {
      ...state,
      playerAnim: { ...state.playerAnim, time: state.playerAnim.time + dt },
      rivalAnim: { ...state.rivalAnim, time: state.rivalAnim.time + dt }
    };
  }

  let next = {
    ...state,
    playerAnim: { ...state.playerAnim, time: state.playerAnim.time + dt },
    rivalAnim: { ...state.rivalAnim, time: state.rivalAnim.time + dt }
  };

  // Global round timer ticks during active phases
  if (next.phase !== 'INTRO') {
    next.timeLeft = Math.max(0, next.timeLeft - dt);
    if (next.timeLeft <= 0) {
      const won = next.balance > 50 || (next.balance === 50 && next.playerAura >= next.rivalAura);
      return finalizeBattle(next, won, false);
    }
  }

  if (next.phase === 'INTRO') {
    next.phaseTimer -= dt;
    if (next.phaseTimer <= 0) {
      next.phase = 'CHOOSE';
      next.chooseTimeLeft = next.chooseMaxTime;
      next.rivalAnim = { id: 'telegraph', time: 0, duration: 2.0 };
    }
    return next;
  }

  if (next.phase === 'CHOOSE') {
    next.chooseTimeLeft -= dt;
    if (next.chooseTimeLeft <= 0) {
      return triggerTimeOutPenalty(next, rng);
    }
    return next;
  }

  if (next.phase === 'TIMING') {
    const progress = next.timing.progress + dt * next.timing.speed;
    next.timing = { ...next.timing, progress };
    if (progress >= 1.08) {
      // Missed completely!
      return resolveMoveTiming(next, rng);
    }
    return next;
  }

  if (next.phase === 'STARE_DOWN') {
    const sd = { ...next.stareDown };
    sd.elapsed += dt;
    sd.tauntTimer -= dt;
    if (sd.tauntTimer <= 0) {
      sd.taunt = STARE_TAUNTS[Math.floor(rng() * STARE_TAUNTS.length)];
      sd.tauntTimer = 0.85;
    }
    // Holding keeps you locked in stone; not holding drains calmness fast!
    if (sd.holding) {
      sd.calmness = Math.min(100, sd.calmness + dt * 30);
      sd.shakeIntensity = Math.min(1, sd.elapsed / sd.duration) * 0.6;
    } else {
      sd.calmness = Math.max(0, sd.calmness - dt * 52);
      sd.shakeIntensity = 1.0;
    }
    next.stareDown = sd;

    if (sd.calmness <= 0) {
      return resolveStareDown(next, false, rng);
    }
    if (sd.elapsed >= sd.duration) {
      return resolveStareDown(next, sd.calmness >= 50, rng);
    }
    return next;
  }

  if (next.phase === 'RESOLVE') {
    next.phaseTimer -= dt;
    if (next.phaseTimer <= 0) {
      const nextTurn = next.turn + 1;
      // Trigger a Stare-Down mini-challenge occasionally after turn 2!
      const canStare =
        nextTurn >= 3 &&
        next.lastExchange?.moveId !== 'stare_down' &&
        next.timeLeft > 6 &&
        rng() < next.rival.stareFrequency;

      if (canStare) {
        return startStareDown({ ...next, turn: nextTurn }, rng);
      }

      const nextIntent = pickRivalIntent(next.rival, rng);
      const chooseMaxTime = Math.max(4.4, 6.8 - next.rival.difficulty * 0.45);
      return {
        ...next,
        turn: nextTurn,
        phase: 'CHOOSE',
        rivalIntent: nextIntent,
        chooseMaxTime,
        chooseTimeLeft: chooseMaxTime,
        activeMove: null,
        playerAnim: { id: 'idle', time: 0, duration: 1 },
        rivalAnim: { id: 'telegraph', time: 0, duration: 1.5 }
      };
    }
    return next;
  }

  return next;
}
