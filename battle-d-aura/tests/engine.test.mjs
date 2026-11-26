import test from 'node:test';
import assert from 'node:assert/strict';

import { FAMILIES, MOVES, RIVALS, ULTIMATE_MOVE } from '../src/data.js';
import {
  createDefaultProfile,
  sanitizeProfile,
  isRivalUnlocked,
  buyMove,
  buySkin,
  setDeckSlot,
  evaluateMatchup,
  evaluateTiming,
  getMoveFreshness,
  createBattleState,
  startMoveTiming,
  resolveMoveTiming,
  startStareDown,
  setStareHolding,
  stepBattle,
  applyBattleResultToProfile
} from '../src/engine.js';

test('tactical counter triangle works symmetrically', () => {
  assert.equal(evaluateMatchup('MEME', 'NONCHALANCE'), 'COUNTER');
  assert.equal(evaluateMatchup('NONCHALANCE', 'FLEX'), 'COUNTER');
  assert.equal(evaluateMatchup('FLEX', 'MEME'), 'COUNTER');

  assert.equal(evaluateMatchup('NONCHALANCE', 'MEME'), 'COUNTERED');
  assert.equal(evaluateMatchup('FLEX', 'NONCHALANCE'), 'COUNTERED');
  assert.equal(evaluateMatchup('MEME', 'FLEX'), 'COUNTERED');

  assert.equal(evaluateMatchup('MEME', 'MEME'), 'MIRROR');
  assert.equal(evaluateMatchup('ULTIMATE', 'FLEX'), 'ULTIMATE');
});

test('timing evaluation grades PERFECT, PROPRE, BOF, and MALAISE accurately', () => {
  assert.equal(evaluateTiming(0.78, 0.78).grade, 'PERFECT');
  assert.equal(evaluateTiming(0.84, 0.78).grade, 'PERFECT');
  assert.equal(evaluateTiming(0.64, 0.78).grade, 'PROPRE');
  assert.equal(evaluateTiming(0.52, 0.78).grade, 'BOF');
  assert.equal(evaluateTiming(0.20, 0.78).grade, 'MALAISE');
  assert.equal(evaluateTiming(0.20, 0.78).cringe, true);
});

test('freshness penalizes consecutive spam of the same move', () => {
  let state = createBattleState('leo', ['six_seven', 'piccolo', 'siuuu', 'boat_kid'], () => 0.2);
  assert.equal(getMoveFreshness(state, 'six_seven').mult, 1.0);
  state.moveHistory = ['six_seven'];
  assert.equal(getMoveFreshness(state, 'six_seven').label, 'DÉJÀ VU');
  assert.ok(getMoveFreshness(state, 'six_seven').mult < 0.75);
  state.moveHistory = ['six_seven', 'six_seven'];
  assert.equal(getMoveFreshness(state, 'six_seven').label, 'SPAM CRINGE');
  assert.ok(getMoveFreshness(state, 'six_seven').mult <= 0.4);
  assert.equal(getMoveFreshness(state, 'piccolo').mult, 1.0);
});

test('battle flow from INTRO -> CHOOSE -> TIMING -> RESOLVE updates aura, hype, and streak', () => {
  const fixedRng = () => 0.1; // Deterministic
  let state = createBattleState('leo', ['six_seven', 'piccolo', 'siuuu', 'boat_kid'], fixedRng);
  assert.equal(state.phase, 'INTRO');

  // Step through intro
  state = stepBattle(state, 1.7, fixedRng);
  assert.equal(state.phase, 'CHOOSE');

  // Force rival intent to NONCHALANCE so MEME counters it
  state.rivalIntent = { family: 'NONCHALANCE', moveId: 'piccolo', moveName: 'Pose Piccolo' };

  state = startMoveTiming(state, 'six_seven');
  assert.equal(state.phase, 'TIMING');

  // Move timing right to sweet spot
  state.timing.progress = 0.78;
  state = resolveMoveTiming(state, fixedRng);

  assert.equal(state.phase, 'RESOLVE');
  assert.equal(state.lastExchange.timingGrade, 'PERFECT');
  assert.equal(state.lastExchange.matchup, 'COUNTER');
  assert.ok(state.lastExchange.playerDelta > 1000);
  assert.equal(state.streak, 1);
  assert.equal(state.perfectCount, 1);
  assert.equal(state.counterCount, 1);
  assert.ok(state.hype > 0);
  assert.ok(state.balance > 50);
});

test('MALAISE timing reduces aura, resets streak, and swings balance to rival', () => {
  const fixedRng = () => 0.5;
  let state = createBattleState('leo', ['six_seven', 'piccolo', 'siuuu', 'boat_kid'], fixedRng);
  state = stepBattle(state, 2.0, fixedRng);
  state.streak = 3;
  state = startMoveTiming(state, 'siuuu');
  state.timing.progress = 0.1; // Way too early!
  state = resolveMoveTiming(state, fixedRng);

  assert.equal(state.lastExchange.cringe, true);
  assert.ok(state.lastExchange.playerDelta < 0);
  assert.equal(state.streak, 0);
  assert.equal(state.cringeCount, 1);
  assert.ok(state.balance < 50);
});

test('stare-down hold wins when maintained and loses when released', () => {
  const fixedRng = () => 0.5;
  let state = createBattleState('ines', ['six_seven', 'piccolo', 'siuuu', 'boat_kid'], fixedRng);
  state = startStareDown(state, fixedRng);
  assert.equal(state.phase, 'STARE_DOWN');

  // Holding for full duration wins!
  state = setStareHolding(state, true);
  for (let i = 0; i < 30; i++) {
    state = stepBattle(state, 0.1, fixedRng);
  }
  assert.equal(state.phase, 'RESOLVE');
  assert.equal(state.stareWins, 1);
  assert.equal(state.lastExchange.cringe, false);
  assert.ok(state.lastExchange.playerDelta > 1000);

  // Not holding drains calmness to 0 and fails!
  let failState = createBattleState('ines', ['six_seven', 'piccolo', 'siuuu', 'boat_kid'], fixedRng);
  failState = startStareDown(failState, fixedRng);
  for (let i = 0; i < 15; i++) {
    failState = stepBattle(failState, 0.1, fixedRng);
  }
  assert.equal(failState.phase, 'RESOLVE');
  assert.equal(failState.lastExchange.cringe, true);
  assert.ok(failState.lastExchange.playerDelta < 0);
});

test('ultimate move requires 100% hype and resets hype after use', () => {
  const fixedRng = () => 0.5;
  let state = createBattleState('leo', ['six_seven', 'piccolo', 'siuuu', 'boat_kid'], fixedRng);
  state = stepBattle(state, 2.0, fixedRng);

  // Blocked below 100%
  const blocked = startMoveTiming(state, ULTIMATE_MOVE.id);
  assert.equal(blocked.phase, 'CHOOSE');

  // Allowed at 100%
  state.hype = 100;
  state = startMoveTiming(state, ULTIMATE_MOVE.id);
  assert.equal(state.phase, 'TIMING');
  state.timing.progress = 0.78;
  state = resolveMoveTiming(state, fixedRng);
  assert.equal(state.hype, 0);
  assert.equal(state.lastExchange.isUlt, true);
  assert.ok(state.lastExchange.playerDelta >= 3000);
});

test('profile purchases, deck slot swapping, and rival unlocks work cleanly', () => {
  let profile = createDefaultProfile();
  assert.equal(isRivalUnlocked(profile, 'leo'), true);
  assert.equal(isRivalUnlocked(profile, 'ines'), false);

  // Cannot buy without funds
  assert.equal(buyMove(profile, 'dab_360').ok, false);

  profile.auraWallet = 5000;
  const boughtMove = buyMove(profile, 'dab_360');
  assert.equal(boughtMove.ok, true);
  profile = boughtMove.profile;
  assert.ok(profile.unlockedMoves.includes('dab_360'));

  profile = setDeckSlot(profile, 0, 'dab_360');
  assert.equal(profile.deck[0], 'dab_360');

  const boughtSkin = buySkin(profile, 'frog');
  assert.equal(boughtSkin.ok, true);
  profile = boughtSkin.profile;
  assert.equal(profile.skinId, 'frog');

  // Winning against leo unlocks ines
  let state = createBattleState('leo', profile.deck, () => 0.5);
  state.balance = 100;
  state.playerAura = 9500;
  state.result = {
    won: true,
    ko: true,
    finalAura: 11000,
    stars: 3,
    rewardWallet: 2400,
    rank: { title: 'Sigma Certifié', badge: '🗿' }
  };
  profile = applyBattleResultToProfile(profile, state);
  assert.equal(isRivalUnlocked(profile, 'ines'), true);
  assert.equal(profile.totalWins, 1);

  // Sanitizer handles corrupted data gracefully
  const safe = sanitizeProfile({ auraWallet: -50, deck: ['invalid_id'] });
  assert.equal(safe.auraWallet, 0);
  assert.equal(safe.deck.length, 4);
});

test('all data references are valid including Endless Mode and rival skins', () => {
  assert.ok(MOVES.length >= 12);
  assert.equal(RIVALS.length, 4);
  for (const m of MOVES) {
    assert.ok(FAMILIES[m.family], `Invalid family for ${m.id}`);
    assert.ok(m.crowdLines.length >= 3);
  }
  const endless = createBattleState('endless');
  assert.equal(endless.rival.id, 'endless');
  assert.equal(endless.maxTime, 90);
});
