// Battle d'Aura — Main UI controller, input bindings, persistence, and game loop (Loop 2 Upgraded).

import {
  FAMILIES,
  MOVES,
  ULTIMATE_MOVE,
  RIVALS,
  ENDLESS_RIVAL,
  SKINS,
  AURA_COLORS,
  TIKTOK_USERS,
  getMoveById,
  getRankForScore
} from './data.js';
import {
  createDefaultProfile,
  sanitizeProfile,
  isRivalUnlocked,
  buyMove,
  buySkin,
  setDeckSlot,
  createBattleState,
  startMoveTiming,
  resolveMoveTiming,
  setStareHolding,
  stepBattle,
  getMoveFreshness,
  evaluateMatchup,
  applyBattleResultToProfile
} from './engine.js';
import { SoundEngine } from './audio.js';
import { ArenaRenderer } from './renderer.js';

const STORAGE_KEY = 'battle_d_aura_profile_v1';

class BattleApp {
  constructor() {
    this.profile = this.loadProfile();
    this.sound = new SoundEngine();
    this.sound.setEnabled(this.profile.soundEnabled);

    this.currentScreen = 'home';
    this.selectedDeckSlot = 0;
    this.previewedMoveId = this.profile.deck[0] || 'six_seven';
    this.dexAnimTime = 0;

    this.battle = null;
    this.lastFrameTime = performance.now();
    this.lastExchangeRef = null;
    this.resultApplied = false;
    this.chatMessages = [];

    this.previewRenderer = new ArenaRenderer(document.getElementById('preview-canvas'));
    this.dexRenderer = new ArenaRenderer(document.getElementById('dex-canvas'));
    this.battleRenderer = new ArenaRenderer(document.getElementById('battle-canvas'));
    this.previewPoseIndex = 0;
    this.previewPoseTimer = 0;

    this.bindUI();
    this.updateTopbar();
    this.updateHomeStats();
    this.renderRivalsScreen();
    this.renderDeckScreen();

    window.addEventListener('resize', () => {
      this.previewRenderer.resize();
      this.dexRenderer.resize();
      this.battleRenderer.resize();
    });

    requestAnimationFrame(() => {
      this.previewRenderer.resize();
      this.dexRenderer.resize();
      this.battleRenderer.resize();
      this.loop(performance.now());
    });
  }

  loadProfile() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return createDefaultProfile();
      return sanitizeProfile(JSON.parse(raw));
    } catch {
      return createDefaultProfile();
    }
  }

  saveProfile() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(this.profile));
    } catch {
      // Ignore storage errors
    }
  }

  vibrate(pattern) {
    if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
      try {
        navigator.vibrate(pattern);
      } catch {
        // Ignore
      }
    }
  }

  showScreen(name) {
    this.currentScreen = name;
    document.querySelectorAll('.screen').forEach((el) => el.classList.remove('active'));
    const target = document.getElementById(`screen-${name}`);
    if (target) target.classList.add('active');

    if (name !== 'battle') {
      this.sound.stopMusic();
    }
    if (name === 'home') {
      this.updateHomeStats();
      requestAnimationFrame(() => this.previewRenderer.resize());
    } else if (name === 'rivals') {
      this.renderRivalsScreen();
    } else if (name === 'deck') {
      this.renderDeckScreen();
      requestAnimationFrame(() => this.dexRenderer.resize());
    } else if (name === 'battle') {
      requestAnimationFrame(() => this.battleRenderer.resize());
    }
  }

  updateTopbar() {
    document.getElementById('wallet-value').textContent = this.profile.auraWallet.toLocaleString('fr-FR');
    document.getElementById('btn-sound').textContent = this.profile.soundEnabled ? '🔊' : '🔇';
  }

  updateHomeStats() {
    document.getElementById('home-best-score').textContent = this.profile.bestScore.toLocaleString('fr-FR');
    document.getElementById('home-wins').textContent = String(this.profile.totalWins);
    const rank = getRankForScore(this.profile.bestScore);
    document.getElementById('home-rank').textContent = `${rank.badge} ${rank.title}`;
  }

  bindUI() {
    document.getElementById('btn-home').addEventListener('click', () => {
      this.sound.playTap();
      this.battle = null;
      this.showScreen('home');
    });

    document.getElementById('btn-sound').addEventListener('click', () => {
      this.profile.soundEnabled = !this.profile.soundEnabled;
      this.sound.setEnabled(this.profile.soundEnabled);
      this.saveProfile();
      this.updateTopbar();
      if (this.profile.soundEnabled) this.sound.playTap();
    });

    document.getElementById('btn-play-tourney').addEventListener('click', () => {
      this.sound.playTap();
      this.showScreen('rivals');
    });
    document.getElementById('btn-open-deck').addEventListener('click', () => {
      this.sound.playTap();
      this.showScreen('deck');
    });
    document.getElementById('btn-open-rules').addEventListener('click', () => {
      this.sound.playTap();
      this.showScreen('rules');
    });

    document.getElementById('btn-rivals-back').addEventListener('click', () => {
      this.sound.playTap();
      this.showScreen('home');
    });
    document.getElementById('btn-deck-back').addEventListener('click', () => {
      this.sound.playTap();
      this.showScreen('home');
    });
    document.getElementById('btn-rules-back').addEventListener('click', () => {
      this.sound.playTap();
      this.showScreen('home');
    });

    document.querySelectorAll('.tab-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.sound.playTap();
        const tab = btn.dataset.tab;
        document.querySelectorAll('.tab-btn').forEach((b) => {
          b.classList.toggle('active', b === btn);
          b.setAttribute('aria-selected', String(b === btn));
        });
        document.getElementById('panel-moves').classList.toggle('active', tab === 'moves');
        document.getElementById('panel-style').classList.toggle('active', tab === 'style');
      });
    });

    document.getElementById('btn-quit-battle').addEventListener('click', () => {
      this.sound.playTap();
      this.battle = null;
      this.showScreen('rivals');
    });

    document.getElementById('btn-ultimate').addEventListener('click', () => {
      if (this.battle && this.battle.phase === 'CHOOSE' && this.battle.hype >= 100) {
        this.sound.playTap();
        this.battle = startMoveTiming(this.battle, ULTIMATE_MOVE.id);
        this.syncBattleControls();
      }
    });

    const handleTimingTap = (e) => {
      if (!this.battle || this.battle.phase !== 'TIMING') return;
      if (e) e.preventDefault();
      this.battle = resolveMoveTiming(this.battle);
      this.handleExchangeFeedback();
      this.syncBattleControls();
    };
    document.getElementById('btn-tap-timing').addEventListener('pointerdown', handleTimingTap);
    document.getElementById('arena-stage').addEventListener('pointerdown', (e) => {
      if (this.battle?.phase === 'TIMING') {
        handleTimingTap(e);
      }
    });

    const stareBtn = document.getElementById('btn-stare-hold');
    const setHold = (val) => {
      if (!this.battle || this.battle.phase !== 'STARE_DOWN') return;
      this.battle = setStareHolding(this.battle, val);
      stareBtn.classList.toggle('holding', val);
    };
    stareBtn.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      setHold(true);
    });
    window.addEventListener('pointerup', () => setHold(false));
    window.addEventListener('pointercancel', () => setHold(false));

    window.addEventListener('keydown', (e) => {
      if (this.currentScreen !== 'battle' || !this.battle) return;
      if (this.battle.phase === 'CHOOSE') {
        if (['1', '2', '3', '4'].includes(e.key)) {
          const idx = Number(e.key) - 1;
          const moveId = this.battle.deck[idx];
          if (moveId) {
            this.sound.playTap();
            this.battle = startMoveTiming(this.battle, moveId);
            this.syncBattleControls();
          }
        } else if ((e.key === 'u' || e.key === 'U' || e.key === '5') && this.battle.hype >= 100) {
          this.sound.playTap();
          this.battle = startMoveTiming(this.battle, ULTIMATE_MOVE.id);
          this.syncBattleControls();
        }
      } else if (this.battle.phase === 'TIMING' && (e.code === 'Space' || e.key === 'Enter')) {
        e.preventDefault();
        handleTimingTap();
      } else if (this.battle.phase === 'STARE_DOWN' && e.code === 'Space') {
        e.preventDefault();
        setHold(true);
      }
    });

    window.addEventListener('keyup', (e) => {
      if (this.currentScreen === 'battle' && this.battle?.phase === 'STARE_DOWN' && e.code === 'Space') {
        setHold(false);
      }
    });

    document.getElementById('btn-rematch').addEventListener('click', () => {
      this.sound.playTap();
      if (this.battle) this.startBattle(this.battle.rivalId);
    });
    document.getElementById('btn-next-rival').addEventListener('click', () => {
      this.sound.playTap();
      if (!this.battle) return this.showScreen('rivals');
      const idx = RIVALS.findIndex((r) => r.id === this.battle.rivalId);
      const next = idx >= 0 ? RIVALS[idx + 1] : null;
      if (next && isRivalUnlocked(this.profile, next.id)) {
        this.startBattle(next.id);
      } else {
        this.showScreen('rivals');
      }
    });
    document.getElementById('btn-result-menu').addEventListener('click', () => {
      this.sound.playTap();
      this.showScreen('home');
    });
    document.getElementById('btn-share-score').addEventListener('click', () => {
      if (!this.battle?.result) return;
      const r = this.battle.result;
      const text = `⚡ BATTLE D'AURA — J'ai farmé +${r.finalAura.toLocaleString('fr-FR')} AURA (${r.rank.badge} ${r.rank.title}) contre ${this.battle.rival.name} ! Ne souris pas 🗿`;
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(text).catch(() => {});
      }
      const toast = document.getElementById('share-toast');
      toast.classList.remove('hidden');
      setTimeout(() => toast.classList.add('hidden'), 2400);
    });
  }

  renderRivalsScreen() {
    const list = document.getElementById('rivals-list');
    list.innerHTML = '';

    RIVALS.forEach((rival) => {
      const unlocked = isRivalUnlocked(this.profile, rival.id);
      const stars = this.profile.rivalStars[rival.id] || 0;
      const starStr = '★'.repeat(stars) + '☆'.repeat(3 - stars);

      const card = document.createElement('div');
      card.className = `rival-card${unlocked ? '' : ' locked'}`;
      card.style.borderLeftColor = rival.accent;
      card.dataset.rivalId = rival.id;
      card.innerHTML = `
        <div class="rival-card-top">
          <span class="rival-name">${rival.name}</span>
          <span class="rival-stars">${unlocked ? starStr : '🔒'}</span>
        </div>
        <div class="rival-meta">
          <span>📍 ${rival.arena}</span>
          <span>•</span>
          <span>${rival.title}</span>
        </div>
        <p class="rival-desc">${rival.tagline}</p>
        <div class="rival-foot">
          <span class="rival-reward">+${rival.rewardAura.toLocaleString('fr-FR')} AURA</span>
          <span class="rival-go">${unlocked ? 'DÉFIER →' : 'BLOQUÉ'}</span>
        </div>
      `;
      if (unlocked) {
        card.addEventListener('click', () => {
          this.sound.playTap();
          this.startBattle(rival.id);
        });
      }
      list.appendChild(card);
    });

    // Endless Live Challenge card (always open for chasing viral high scores!)
    const endlessCard = document.createElement('div');
    endlessCard.className = 'rival-card endless-card';
    endlessCard.style.borderLeftColor = ENDLESS_RIVAL.accent;
    endlessCard.dataset.rivalId = ENDLESS_RIVAL.id;
    endlessCard.innerHTML = `
      <div class="rival-card-top">
        <span class="rival-name">🔥 ${ENDLESS_RIVAL.name}</span>
        <span class="rival-stars" style="font-size:12px;letter-spacing:0">LIVE 90s</span>
      </div>
      <div class="rival-meta">
        <span>📱 ${ENDLESS_RIVAL.arena}</span>
        <span>•</span>
        <span>${ENDLESS_RIVAL.title}</span>
      </div>
      <p class="rival-desc">${ENDLESS_RIVAL.tagline}</p>
      <div class="rival-foot">
        <span class="rival-reward">RECORD PERSO : ${this.profile.bestScore.toLocaleString('fr-FR')}</span>
        <span class="rival-go">LANCER LIVE →</span>
      </div>
    `;
    endlessCard.addEventListener('click', () => {
      this.sound.playTap();
      this.startBattle(ENDLESS_RIVAL.id);
    });
    list.appendChild(endlessCard);
  }

  setPreviewMove(moveId) {
    this.previewedMoveId = moveId;
    this.dexAnimTime = 0;
    const move = getMoveById(moveId);
    const fam = FAMILIES[move.family];
    document.getElementById('dex-preview-title').textContent = `${move.icon} ${move.name} · ${fam ? fam.label : ''}`;
    document.getElementById('dex-preview-ref').textContent = move.refInfo || move.shortDesc;
  }

  renderDeckScreen() {
    this.setPreviewMove(this.previewedMoveId);

    const slotsEl = document.getElementById('deck-slots');
    slotsEl.innerHTML = '';
    this.profile.deck.forEach((moveId, idx) => {
      const move = getMoveById(moveId);
      const fam = FAMILIES[move.family];
      const slot = document.createElement('div');
      slot.className = `deck-slot${this.selectedDeckSlot === idx ? ' selected' : ''}`;
      slot.innerHTML = `
        <span class="deck-slot-icon">${move.icon}</span>
        <span class="deck-slot-name">${move.name}</span>
        <span class="fam-tag" style="background:${fam.bg};color:${fam.color}">${fam.short}</span>
      `;
      slot.addEventListener('click', () => {
        this.sound.playTap();
        this.selectedDeckSlot = idx;
        this.setPreviewMove(move.id);
        this.renderDeckScreen();
      });
      slotsEl.appendChild(slot);
    });

    const catEl = document.getElementById('moves-catalog');
    catEl.innerHTML = '';
    MOVES.forEach((move) => {
      const fam = FAMILIES[move.family];
      const owned = this.profile.unlockedMoves.includes(move.id);
      const equipped = this.profile.deck.includes(move.id);
      const canBuy = this.profile.auraWallet >= move.unlockCost;

      const row = document.createElement('div');
      row.className = `move-catalog-item${this.previewedMoveId === move.id ? ' previewing' : ''}`;
      row.dataset.moveId = move.id;
      row.innerHTML = `
        <div class="move-cat-left">
          <div class="move-cat-icon">${move.icon}</div>
          <div class="move-cat-info">
            <div class="move-cat-title">
              <span>${move.name}</span>
              <span class="fam-tag" style="background:${fam.bg};color:${fam.color}">${fam.label}</span>
            </div>
            <div class="move-cat-desc">${move.shortDesc}</div>
          </div>
        </div>
      `;

      row.addEventListener('click', (e) => {
        if (e.target.closest('button')) return;
        this.sound.playTap();
        this.setPreviewMove(move.id);
        this.renderDeckScreen();
      });

      const btn = document.createElement('button');
      if (owned) {
        btn.className = `move-cat-btn ${equipped ? 'equipped' : 'equip'}`;
        btn.textContent = equipped ? 'Équipé' : `Slot ${this.selectedDeckSlot + 1}`;
        btn.addEventListener('click', () => {
          this.sound.playTap();
          this.setPreviewMove(move.id);
          this.profile = setDeckSlot(this.profile, this.selectedDeckSlot, move.id);
          this.saveProfile();
          this.renderDeckScreen();
        });
      } else {
        btn.className = 'move-cat-btn buy';
        btn.textContent = `✦ ${move.unlockCost}`;
        btn.disabled = !canBuy;
        btn.addEventListener('click', () => {
          const res = buyMove(this.profile, move.id);
          if (res.ok) {
            this.sound.playVineBoom(false);
            this.profile = res.profile;
            this.saveProfile();
            this.updateTopbar();
            this.setPreviewMove(move.id);
            this.renderDeckScreen();
          }
        });
      }
      row.appendChild(btn);
      catEl.appendChild(row);
    });

    const skinsEl = document.getElementById('skins-grid');
    skinsEl.innerHTML = '';
    SKINS.forEach((skin) => {
      const owned = this.profile.unlockedSkins.includes(skin.id);
      const active = this.profile.skinId === skin.id;
      const canBuy = this.profile.auraWallet >= skin.unlockCost;

      const card = document.createElement('div');
      card.className = `skin-card${active ? ' active' : ''}`;
      card.innerHTML = `
        <div class="skin-swatch">
          <div style="flex:2;background:${skin.topColor}"></div>
          <div style="flex:1;background:${skin.accentColor}"></div>
          <div style="flex:1;background:${skin.pantsColor}"></div>
        </div>
        <div class="skin-name">${skin.name}</div>
        <div class="skin-desc">${skin.desc}</div>
        <div style="font-size:11px;font-weight:800;color:${active ? '#00D4AA' : '#FFB800'}">
          ${active ? '✓ Équipé' : owned ? 'Choisir' : `🔒 ✦ ${skin.unlockCost}`}
        </div>
      `;
      card.addEventListener('click', () => {
        if (owned) {
          this.sound.playTap();
          this.profile.skinId = skin.id;
          this.saveProfile();
          this.renderDeckScreen();
        } else if (canBuy) {
          const res = buySkin(this.profile, skin.id);
          if (res.ok) {
            this.sound.playVineBoom(false);
            this.profile = res.profile;
            this.saveProfile();
            this.updateTopbar();
            this.renderDeckScreen();
          }
        }
      });
      skinsEl.appendChild(card);
    });

    const colorsEl = document.getElementById('aura-colors-row');
    colorsEl.innerHTML = '';
    AURA_COLORS.forEach((c) => {
      const btn = document.createElement('button');
      btn.className = `aura-color-btn${this.profile.auraColorId === c.id ? ' active' : ''}`;
      btn.innerHTML = `<span class="aura-dot" style="background:${c.hex}"></span><span>${c.name.split(' ')[0]}</span>`;
      btn.addEventListener('click', () => {
        this.sound.playTap();
        this.profile.auraColorId = c.id;
        this.saveProfile();
        this.renderDeckScreen();
      });
      colorsEl.appendChild(btn);
    });
  }

  pushLiveChat(text) {
    const user = TIKTOK_USERS[Math.floor(Math.random() * TIKTOK_USERS.length)];
    this.chatMessages.push({ user, text });
    if (this.chatMessages.length > 3) this.chatMessages.shift();
    const box = document.getElementById('live-chat');
    box.innerHTML = this.chatMessages
      .map((m) => `<div class="chat-msg"><span class="chat-user">${m.user}</span>${m.text}</div>`)
      .join('');
  }

  startBattle(rivalId) {
    this.battle = createBattleState(rivalId, this.profile.deck);
    this.lastExchangeRef = null;
    this.resultApplied = false;
    this.chatMessages = [];
    this.battleRenderer.clearTransientOverlays();
    this.battleRenderer.particles = [];

    document.getElementById('hud-rival-name').textContent = this.battle.rival.name.toUpperCase();
    document.getElementById('crowd-ticker').innerHTML = `<div class="ticker-bubble">${this.battle.rival.introLine}</div>`;
    document.getElementById('exchange-banner').classList.remove('show');
    document.getElementById('live-chat').innerHTML = '';
    this.pushLiveChat('LE DUEL COMMENCE 🔥📱');

    this.showScreen('battle');
    this.sound.startMusic(118 + this.battle.rival.difficulty * 6);
    this.syncBattleHUD();
    this.syncBattleControls();
  }

  syncBattleHUD() {
    if (!this.battle) return;
    const b = this.battle;
    document.getElementById('hud-player-aura').textContent = b.playerAura.toLocaleString('fr-FR');
    document.getElementById('hud-rival-aura').textContent = b.rivalAura.toLocaleString('fr-FR');
    const timerEl = document.getElementById('hud-timer');
    timerEl.textContent = String(Math.ceil(b.timeLeft));
    timerEl.classList.toggle('low', b.timeLeft <= 10);

    document.getElementById('tug-fill').style.width = `${b.balance}%`;
    document.getElementById('tug-marker').style.left = `${b.balance}%`;

    document.getElementById('hype-fill').style.width = `${b.hype}%`;
    document.getElementById('hype-pct').textContent = `${b.hype}%`;
    document.getElementById('streak-chip').textContent = `🔥 x${b.streak}`;

    this.sound.setIntensity(b.hype / 100);
  }

  syncBattleControls() {
    if (!this.battle) return;
    const b = this.battle;
    const pChoose = document.getElementById('controls-choose');
    const pTiming = document.getElementById('controls-timing');
    const pStare = document.getElementById('controls-stare');
    const pWait = document.getElementById('controls-wait');
    const liveChat = document.getElementById('live-chat');
    const tutPill = document.getElementById('tutorial-pill');
    const banner = document.getElementById('exchange-banner');

    pChoose.classList.toggle('hidden', b.phase !== 'CHOOSE');
    pTiming.classList.toggle('hidden', b.phase !== 'TIMING');
    pStare.classList.toggle('hidden', b.phase !== 'STARE_DOWN');
    pWait.classList.toggle('hidden', b.phase !== 'INTRO' && b.phase !== 'RESOLVE');

    // Keep Timing Ring and Stare-Down 100% uncluttered!
    const hideChrome = b.phase === 'STARE_DOWN' || b.phase === 'TIMING';
    liveChat.classList.toggle('hidden', hideChrome);
    if (hideChrome) {
      banner.classList.remove('show');
      this.battleRenderer.clearTransientOverlays();
    }

    // First-battle helpful hint on Turn 1 CHOOSE
    const showHint = !this.profile.seenTutorial && b.turn === 1 && b.phase === 'CHOOSE';
    tutPill.classList.toggle('hidden', !showHint);

    if (b.phase === 'INTRO') {
      document.getElementById('wait-pill').textContent = `📍 ${b.rival.arena.toUpperCase()} — PRÊT ?`;
    } else if (b.phase === 'RESOLVE') {
      document.getElementById('wait-pill').textContent = b.lastExchange?.cringe
        ? '😬 LE CERCLE GRIMACE...'
        : '📱 LES TÉLÉPHONES FILMENT !';
    } else if (b.phase === 'CHOOSE') {
      this.renderBattleDeckButtons();
    } else if (b.phase === 'STARE_DOWN') {
      document.getElementById('btn-stare-hold').classList.toggle('holding', b.stareDown.holding);
    }
  }

  renderBattleDeckButtons() {
    const b = this.battle;
    const grid = document.getElementById('move-deck-grid');
    grid.innerHTML = '';

    b.deck.forEach((moveId, idx) => {
      const move = getMoveById(moveId);
      const fam = FAMILIES[move.family];
      const freshness = getMoveFreshness(b, moveId);
      const matchup = evaluateMatchup(move.family, b.rivalIntent?.family);
      const isCounter = matchup === 'COUNTER';

      const btn = document.createElement('button');
      btn.className = `move-btn${isCounter ? ' is-counter' : ''}`;
      btn.style.borderLeftColor = fam.color;
      btn.dataset.moveId = move.id;
      btn.innerHTML = `
        <div class="move-btn-top">
          <span class="move-btn-name">${move.icon} ${move.name}</span>
          <span class="move-btn-key">${idx + 1}</span>
        </div>
        <div class="move-btn-sub">
          <span style="color:${fam.color}">${fam.short}</span>
          ${
            freshness.count > 0
              ? `<span class="fresh-badge">${freshness.label}</span>`
              : isCounter
                ? `<span class="counter-hint">CONTRE ×1.4</span>`
                : `<span style="color:#a6adbb">+${move.baseAura}</span>`
          }
        </div>
      `;
      btn.addEventListener('click', () => {
        if (!this.battle || this.battle.phase !== 'CHOOSE') return;
        this.sound.playTap();
        this.battle = startMoveTiming(this.battle, move.id);
        this.syncBattleControls();
      });
      grid.appendChild(btn);
    });

    const ultBtn = document.getElementById('btn-ultimate');
    const ultReady = b.hype >= 100;
    ultBtn.disabled = !ultReady;
    ultBtn.classList.toggle('ready', ultReady);
    document.getElementById('ult-status').textContent = ultReady ? 'PRÊT !' : `HYPE ${b.hype}%`;
  }

  handleExchangeFeedback() {
    const ex = this.battle?.lastExchange;
    if (!ex || ex === this.lastExchangeRef) return;
    this.lastExchangeRef = ex;

    const banner = document.getElementById('exchange-banner');
    banner.textContent = ex.isUlt
      ? '👑 ÉVEIL MAIN CHARACTER !'
      : `${ex.timingLabel} • ${ex.matchupLabel}`;
    banner.style.color = ex.cringe ? '#FF4D2D' : ex.matchup === 'COUNTER' || ex.isUlt ? '#A6FF00' : '#FFB800';
    banner.classList.add('show');

    document.getElementById('crowd-ticker').innerHTML = `<div class="ticker-bubble">💬 ${ex.crowdComment}</div>`;
    this.pushLiveChat(ex.crowdComment);

    const sign = ex.playerDelta >= 0 ? '+' : '';
    const popColor = ex.cringe ? '#FF4D2D' : ex.timingGrade === 'PERFECT' || ex.isUlt ? '#A6FF00' : '#FFB800';
    this.battleRenderer.addPopup(`${sign}${ex.playerDelta.toLocaleString('fr-FR')} AURA`, 0.3, 0.44, popColor, ex.isUlt ? 24 : 20);

    if (ex.rivalDelta > 0) {
      this.battleRenderer.addPopup(`+${ex.rivalDelta.toLocaleString('fr-FR')}`, 0.72, 0.48, '#FF8F7A', 15);
    }

    if (ex.isUlt) {
      this.sound.playUltimate();
      this.vibrate([40, 30, 70]);
      this.battleRenderer.triggerImpact({ shake: 14, flash: 0.55, speedlines: 1.2, color: '#FFB800', burstX: 0.3, burstY: 0.52 });
    } else if (ex.cringe) {
      this.sound.playMalaise();
      this.vibrate([90]);
      this.battleRenderer.triggerImpact({ shake: 9, flash: 0.12, speedlines: 0, color: '#FF4D2D', burstX: 0.3, burstY: 0.58 });
    } else if (ex.timingGrade === 'PERFECT' || ex.matchup === 'COUNTER') {
      this.sound.playVineBoom(ex.matchup === 'COUNTER');
      this.vibrate([30]);
      this.battleRenderer.triggerImpact({ shake: 10, flash: 0.35, speedlines: 0.85, color: popColor, burstX: 0.3, burstY: 0.54 });
    } else {
      this.sound.playTap();
      this.battleRenderer.triggerImpact({ shake: 4, flash: 0.15, speedlines: 0, color: '#00D4AA', burstX: 0.3, burstY: 0.56 });
    }
  }

  showResultScreen() {
    if (!this.battle?.result) return;
    if (!this.resultApplied) {
      this.resultApplied = true;
      this.profile = applyBattleResultToProfile(this.profile, this.battle);
      this.saveProfile();
      this.updateTopbar();
      this.sound.stopMusic();
      this.sound.playVictory(this.battle.result.won);
    }

    const r = this.battle.result;
    const verdict = document.getElementById('result-verdict');
    verdict.textContent = r.won ? (r.ko ? 'K.O. D’AURA !' : 'VICTOIRE !') : 'DÉFAITE...';
    verdict.classList.toggle('lost', !r.won);

    document.getElementById('result-stars').textContent = '★'.repeat(r.stars) + '☆'.repeat(3 - r.stars);
    document.getElementById('result-score').textContent = `+${r.finalAura.toLocaleString('fr-FR')} AURA`;
    document.getElementById('result-rank').textContent = `${r.rank.badge} ${r.rank.title}`;
    document.getElementById('result-rival-quote').textContent = r.won
      ? this.battle.rival.winLine
      : this.battle.rival.loseLine;

    document.getElementById('result-breakdown').innerHTML = `
      <div class="breakdown-item">
        <span class="breakdown-label">GAIN PORTEFEUILLE</span>
        <span class="breakdown-val" style="color:#FFB800">+${r.rewardWallet.toLocaleString('fr-FR')} ✦</span>
      </div>
      <div class="breakdown-item">
        <span class="breakdown-label">MEILLEUR COMBO</span>
        <span class="breakdown-val">🔥 x${this.battle.bestStreak}</span>
      </div>
      <div class="breakdown-item">
        <span class="breakdown-label">AURA PARFAITE</span>
        <span class="breakdown-val">${this.battle.perfectCount}</span>
      </div>
      <div class="breakdown-item">
        <span class="breakdown-label">CONTRES / REGARDS</span>
        <span class="breakdown-val">${this.battle.counterCount} / ${this.battle.stareWins}</span>
      </div>
    `;

    const idx = RIVALS.findIndex((rv) => rv.id === this.battle.rivalId);
    const hasNext = idx >= 0 && Boolean(RIVALS[idx + 1]) && r.won;
    document.getElementById('btn-next-rival').textContent = hasNext
      ? `DÉFIER ${RIVALS[idx + 1].name.toUpperCase()} →`
      : 'RETOUR AUX RIVAUX →';

    this.showScreen('result');
  }

  loop(now) {
    const dt = Math.min(0.05, (now - this.lastFrameTime) / 1000);
    this.lastFrameTime = now;

    if (this.currentScreen === 'home') {
      this.previewPoseTimer += dt;
      const demoPoses = [
        { id: 'six_seven', label: '⚡ LE 6-7' },
        { id: 'piccolo', label: '⚡ POSE PICCOLO' },
        { id: 'boat_kid', label: '⚡ BOAT KID' },
        { id: 'siuuu', label: '⚡ SIUUU !' },
        { id: 'mewing', label: '⚡ MEWING SIGMA' },
        { id: 'moscow_move', label: '⚡ MOSCOW MOVE' }
      ];
      if (this.previewPoseTimer > 2.2) {
        this.previewPoseTimer = 0;
        this.previewPoseIndex = (this.previewPoseIndex + 1) % demoPoses.length;
      }
      const curPose = demoPoses[this.previewPoseIndex];
      const demoState = {
        rival: RIVALS[0],
        balance: 66,
        hype: 65,
        streak: 2,
        phase: 'INTRO',
        playerAnim: { id: curPose.id, time: this.previewPoseTimer },
        rivalAnim: { id: 'idle', time: this.previewPoseTimer }
      };
      this.previewRenderer.render(demoState, this.profile, dt, {
        floorFrac: 0.61,
        hideLabels: true,
        poseCaption: curPose.label
      });
    } else if (this.currentScreen === 'deck') {
      this.dexAnimTime += dt;
      const dexState = {
        rival: RIVALS[0],
        balance: 70,
        hype: 80,
        streak: 1,
        phase: 'INTRO',
        playerAnim: { id: this.previewedMoveId, time: this.dexAnimTime }
      };
      this.dexRenderer.render(dexState, this.profile, dt, {
        floorFrac: 0.84,
        soloMode: true,
        poseCaption: ''
      });
    } else if (this.currentScreen === 'battle' && this.battle) {
      const prevPhase = this.battle.phase;
      this.battle = stepBattle(this.battle, dt);

      if (this.battle.lastExchange !== this.lastExchangeRef) {
        this.handleExchangeFeedback();
      }
      if (this.battle.phase !== prevPhase) {
        this.syncBattleControls();
        if (this.battle.phase === 'CHOOSE') {
          document.getElementById('exchange-banner').classList.remove('show');
        }
        if (this.battle.phase === 'FINISHED') {
          this.showResultScreen();
        }
      }

      if (this.battle.phase === 'CHOOSE') {
        const pct = Math.max(0, (this.battle.chooseTimeLeft / this.battle.chooseMaxTime) * 100);
        document.getElementById('choose-timer-fill').style.width = `${pct}%`;
      }

      this.syncBattleHUD();
      this.battleRenderer.render(this.battle, this.profile, dt);
    }

    requestAnimationFrame((t) => this.loop(t));
  }
}

window.addEventListener('DOMContentLoaded', () => {
  window.__battleApp = new BattleApp();
});
