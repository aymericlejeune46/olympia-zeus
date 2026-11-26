import { BUILD_CATEGORIES, BUILDING_LIST, BUILDINGS } from '../data/buildings.js';
import { HOUSE_TIERS, OVERLAY_MODES, RESOURCE_LABELS } from '../data/constants.js';
import { GREEK_CITIES, getBestTradeOffer, OLYMPIA_MAP_POS, TRADABLE_RESOURCES } from '../data/trade.js';
import { WALKERS } from '../data/walkers.js';
import { countActiveDisciplines, getStorehouseTotal } from '../engine/simulation.js';

const BUILDING_ICONS = {
  road: `<svg viewBox="0 0 32 32"><polygon points="16,4 30,16 16,28 2,16" fill="#cfc4ad" stroke="#8e7f67" stroke-width="1.5"/><line x1="9" y1="16" x2="23" y2="16" stroke="#a6987e" stroke-width="1.5"/></svg>`,
  roadblock: `<svg viewBox="0 0 32 32"><rect x="6" y="10" width="4" height="16" fill="#efe9dc" stroke="#8e7f67"/><rect x="22" y="10" width="4" height="16" fill="#efe9dc" stroke="#8e7f67"/><rect x="4" y="14" width="24" height="4" fill="#b84a2d"/><circle cx="16" cy="16" r="3" fill="#e3bb62" stroke="#8c6420"/></svg>`,
  common_house: `<svg viewBox="0 0 32 32"><polygon points="16,5 28,15 4,15" fill="#c8603c" stroke="#8e391f"/><rect x="7" y="15" width="18" height="12" fill="#f6f1e5" stroke="#a39782"/><rect x="13" y="19" width="6" height="8" fill="#8c5a32"/></svg>`,
  wheat_farm: `<svg viewBox="0 0 32 32"><rect x="3" y="20" width="26" height="8" rx="2" fill="#749c3b"/><path d="M9 22 V9 M16 22 V7 M23 22 V10" stroke="#e5ba4c" stroke-width="2.6" stroke-linecap="round"/><path d="M9 12 l-3-2 M9 12 l3-2 M16 10 l-3-2 M16 10 l3-2 M23 13 l-3-2 M23 13 l3-2" stroke="#c5922b" stroke-width="1.6"/></svg>`,
  granary: `<svg viewBox="0 0 32 32"><polygon points="16,4 29,14 3,14" fill="#c8603c" stroke="#8d391f"/><rect x="6" y="14" width="20" height="13" fill="#f3ecdc" stroke="#a2957f"/><path d="M12 27 V19 A4 4 0 0 1 20 19 V27 Z" fill="#8c5a32"/><circle cx="16" cy="24" r="2.2" fill="#e5ba4c"/></svg>`,
  agora_food: `<svg viewBox="0 0 32 32"><rect x="5" y="14" width="22" height="12" fill="#f2ead9" stroke="#a2957f"/><polygon points="3,14 29,14 26,7 6,7" fill="#c8603c"/><line x1="11" y1="7" x2="10" y2="14" stroke="#fbf7ee" stroke-width="3"/><line x1="21" y1="7" x2="22" y2="14" stroke="#fbf7ee" stroke-width="3"/><circle cx="12" cy="22" r="2.6" fill="#e5ba4c"/><circle cx="20" cy="22" r="2.6" fill="#e5ba4c"/></svg>`,
  agora_wool: `<svg viewBox="0 0 32 32"><rect x="5" y="14" width="22" height="12" fill="#f2ead9" stroke="#a2957f"/><polygon points="3,14 29,14 26,7 6,7" fill="#c86f60"/><line x1="11" y1="7" x2="10" y2="14" stroke="#fbf7ee" stroke-width="3"/><line x1="21" y1="7" x2="22" y2="14" stroke="#fbf7ee" stroke-width="3"/><circle cx="12" cy="21" r="3" fill="#ffffff" stroke="#c3b69f"/><circle cx="20" cy="21" r="3" fill="#ffffff" stroke="#c3b69f"/></svg>`,
  agora_oil: `<svg viewBox="0 0 32 32"><rect x="5" y="14" width="22" height="12" fill="#f2ead9" stroke="#a2957f"/><polygon points="3,14 29,14 26,7 6,7" fill="#68883e"/><line x1="11" y1="7" x2="10" y2="14" stroke="#f0d379" stroke-width="3"/><line x1="21" y1="7" x2="22" y2="14" stroke="#f0d379" stroke-width="3"/><ellipse cx="12" cy="21" rx="2.4" ry="3.8" fill="#5a7c36"/><ellipse cx="20" cy="21" rx="2.4" ry="3.8" fill="#5a7c36"/></svg>`,
  sheep_farm: `<svg viewBox="0 0 32 32"><rect x="3" y="17" width="26" height="10" rx="2" fill="#92b04e" stroke="#8c5a32" stroke-width="1.5"/><ellipse cx="14" cy="19" rx="6" ry="4" fill="#fbf8f1" stroke="#bfb49f"/><circle cx="20.5" cy="18" r="2.2" fill="#473c33"/><line x1="11" y1="22" x2="11" y2="25" stroke="#473c33" stroke-width="1.5"/><line x1="17" y1="22" x2="17" y2="25" stroke="#473c33" stroke-width="1.5"/></svg>`,
  olive_press: `<svg viewBox="0 0 32 32"><circle cx="10" cy="11" r="5.5" fill="#6f8c56"/><rect x="9" y="15" width="2" height="6" fill="#6e4d2e"/><circle cx="21" cy="20" r="6" fill="#d4cdc0" stroke="#8f887a" stroke-width="1.6"/><ellipse cx="21" cy="20" rx="2" ry="2" fill="#68883e"/></svg>`,
  marble_quarry: `<svg viewBox="0 0 32 32"><polygon points="4,24 12,12 24,14 28,24" fill="#ebe5d8" stroke="#9e9687"/><rect x="10" y="18" width="9" height="6" fill="#ffffff" stroke="#b9b09e"/><line x1="22" y1="24" x2="22" y2="7" stroke="#7c4f2b" stroke-width="2"/><line x1="22" y1="8" x2="13" y2="11" stroke="#7c4f2b" stroke-width="1.8"/></svg>`,
  storehouse: `<svg viewBox="0 0 32 32"><polygon points="16,5 28,12 4,12" fill="#c8603c"/><rect x="5" y="12" width="22" height="15" fill="#e6dcc6" stroke="#9b8f79"/><rect x="8" y="18" width="6" height="6" fill="#ffffff" stroke="#b9b09e"/><ellipse cx="18" cy="21" rx="2.4" ry="3.4" fill="#5e7e38"/><circle cx="24" cy="21" r="2.6" fill="#fbf7ee" stroke="#bfb39c"/></svg>`,
  trading_post: `<svg viewBox="0 0 32 32"><polygon points="16,5 28,12 4,12" fill="#1d5d8a"/><rect x="5" y="12" width="22" height="14" fill="#f3ebda" stroke="#9e7839"/><line x1="16" y1="15" x2="16" y2="24" stroke="#b88424" stroke-width="2"/><line x1="10" y1="18" x2="22" y2="18" stroke="#b88424" stroke-width="1.6"/><circle cx="10" cy="22" r="2.2" fill="#e3bb62"/><circle cx="22" cy="22" r="2.2" fill="#e3bb62"/></svg>`,
  fountain: `<svg viewBox="0 0 32 32"><rect x="5" y="19" width="22" height="8" rx="2" fill="#efe9dc" stroke="#9e927c"/><rect x="7" y="20" width="18" height="4" fill="#2f8ec4"/><rect x="14" y="11" width="4" height="10" fill="#f6f1e5" stroke="#9e927c"/><path d="M16 10 Q10 6 9 19 M16 10 Q22 6 23 19" fill="none" stroke="#8bd0ef" stroke-width="2"/></svg>`,
  maintenance_office: `<svg viewBox="0 0 32 32"><polygon points="16,6 27,14 5,14" fill="#a64628"/><rect x="7" y="14" width="18" height="13" fill="#e8dfd0" stroke="#988c77"/><path d="M12 23 L20 16 M18 15 L22 19" stroke="#7c4f2b" stroke-width="2.4" stroke-linecap="round"/></svg>`,
  infirmary: `<svg viewBox="0 0 32 32"><polygon points="16,5 28,13 4,13" fill="#c8603c"/><rect x="6" y="13" width="20" height="14" fill="#fbf7ee" stroke="#9e927c"/><circle cx="16" cy="20" r="5" fill="#2d8a61"/><path d="M16 17 V23 M13 20 H19" stroke="#ffffff" stroke-width="2"/></svg>`,
  tax_office: `<svg viewBox="0 0 32 32"><polygon points="16,4 28,12 4,12" fill="#c8603c" stroke="#8d391f"/><rect x="7" y="12" width="3" height="13" fill="#f6f1e5" stroke="#a59a84"/><rect x="14.5" y="12" width="3" height="13" fill="#f6f1e5" stroke="#a59a84"/><rect x="22" y="12" width="3" height="13" fill="#f6f1e5" stroke="#a59a84"/><rect x="4" y="25" width="24" height="3" fill="#dfd6c3"/><circle cx="16" cy="9" r="2.2" fill="#e3bb62"/></svg>`,
  college: `<svg viewBox="0 0 32 32"><polygon points="16,4 28,11 4,11" fill="#384c82"/><rect x="6" y="11" width="20" height="15" fill="#f6f1e5" stroke="#9e927c"/><rect x="9" y="14" width="2.5" height="10" fill="#dfd6c3"/><rect x="14.8" y="14" width="2.5" height="10" fill="#dfd6c3"/><rect x="20.5" y="14" width="2.5" height="10" fill="#dfd6c3"/></svg>`,
  gymnasium: `<svg viewBox="0 0 32 32"><rect x="4" y="15" width="24" height="11" rx="2" fill="#e4cfa0" stroke="#9e8e6e"/><ellipse cx="16" cy="20.5" rx="7" ry="3.5" fill="none" stroke="#c8603c" stroke-width="1.8"/><polygon points="16,6 26,13 6,13" fill="#c8603c"/></svg>`,
  theater: `<svg viewBox="0 0 32 32"><path d="M4,22 A12,12 0 0,1 28,22 Z" fill="#efe9dc" stroke="#9e927c" stroke-width="1.5"/><path d="M8,22 A8,8 0 0,1 24,22 Z" fill="#faf7ef" stroke="#b8ae9c"/><circle cx="16" cy="22" r="4" fill="#d7cab4" stroke="#7d2f5e" stroke-width="1.5"/></svg>`,
  garden: `<svg viewBox="0 0 32 32"><rect x="4" y="18" width="24" height="9" rx="2" fill="#7ea84c" stroke="#dfd6c3" stroke-width="1.5"/><rect x="14.5" y="15" width="3" height="7" fill="#6e4d2e"/><circle cx="16" cy="11" r="6" fill="#6f8c56"/><circle cx="13" cy="10" r="3" fill="#89a36f"/></svg>`,
  statue: `<svg viewBox="0 0 32 32"><rect x="8" y="22" width="16" height="6" fill="#e9e2d2" stroke="#9e7839"/><path d="M13 22 L14 11 L18 11 L19 22 Z" fill="#fbf7ee" stroke="#b9b09e"/><circle cx="16" cy="8" r="2.8" fill="#fbf7ee" stroke="#b9b09e"/><line x1="21" y1="22" x2="21" y2="5" stroke="#c99738" stroke-width="2"/></svg>`,
  sanctuary_zeus: `<svg viewBox="0 0 32 32"><polygon points="16,3 29,11 3,11" fill="#c8603c" stroke="#c99738" stroke-width="1.2"/><rect x="5" y="11" width="22" height="14" fill="#fbf7ee" stroke="#9e7839"/><rect x="7" y="12" width="2.4" height="12" fill="#e3dac8"/><rect x="12.5" y="12" width="2.4" height="12" fill="#e3dac8"/><rect x="18" y="12" width="2.4" height="12" fill="#e3dac8"/><rect x="23" y="12" width="2.4" height="12" fill="#e3dac8"/><path d="M17,5 L14,9 L17,9 L15,13" fill="none" stroke="#ffe15c" stroke-width="1.8"/><rect x="3" y="25" width="26" height="3" fill="#dfd6c3"/></svg>`,
  sanctuary_athena: `<svg viewBox="0 0 32 32"><polygon points="16,4 28,11 4,11" fill="#1d5d8a" stroke="#e3bb62" stroke-width="1.2"/><rect x="6" y="11" width="20" height="14" fill="#fbf7ee" stroke="#9e7839"/><rect x="8" y="12" width="2.5" height="12" fill="#e3dac8"/><rect x="14.7" y="12" width="2.5" height="12" fill="#e3dac8"/><rect x="21.5" y="12" width="2.5" height="12" fill="#e3dac8"/><circle cx="16" cy="8" r="2.5" fill="#e3bb62"/><rect x="4" y="25" width="24" height="3" fill="#dfd6c3"/></svg>`,
};

export class HudController {
  constructor(sim, uiState, callbacks = {}) {
    this.sim = sim;
    this.uiState = uiState;
    this.onCenterCamera = callbacks.onCenterCamera || (() => {});
    this.onSaveGame = callbacks.onSaveGame || (() => {});
    this.onLoadGame = callbacks.onLoadGame || (() => {});
    this.onNewGame = callbacks.onNewGame || (() => {});
    this.onToggleMute = callbacks.onToggleMute || (() => false);
    this.onDownloadHtml = callbacks.onDownloadHtml || (() => {});
    this.onZoomIn = callbacks.onZoomIn || (() => {});
    this.onZoomOut = callbacks.onZoomOut || (() => {});
    this.onZoomReset = callbacks.onZoomReset || (() => {});

    this.activeCategory = 'roads';
    this.guideDismissed = false;
    this.journalCollapsed = false;
    this.lastInspectorHtml = '';

    this.els = {
      drachmae: document.getElementById('hud-drachmae'),
      drachmaeBox: document.getElementById('hud-drachmae-box'),
      treasuryTrend: document.getElementById('hud-treasury-trend'),
      population: document.getElementById('hud-population'),
      workforce: document.getElementById('hud-workforce'),
      workforceBox: document.getElementById('hud-workforce-box'),
      wheat: document.getElementById('hud-wheat'),
      wool: document.getElementById('hud-wool'),
      oil: document.getElementById('hud-oil'),
      marble: document.getElementById('hud-marble'),
      date: document.getElementById('hud-date'),
      speedButtons: document.querySelectorAll('[data-speed]'),
      centerBtn: document.getElementById('btn-center-camera'),
      tradeBtn: document.getElementById('btn-open-trade'),
      objectivesBtn: document.getElementById('btn-open-objectives'),
      saveBtn: document.getElementById('btn-save-game'),
      loadBtn: document.getElementById('btn-load-game'),
      newBtn: document.getElementById('btn-new-game'),
      muteBtn: document.getElementById('btn-toggle-mute'),
      downloadHtmlBtn: document.getElementById('btn-download-html'),
      zoomInBtn: document.getElementById('btn-zoom-in'),
      zoomOutBtn: document.getElementById('btn-zoom-out'),
      zoomResetBtn: document.getElementById('btn-zoom-reset'),
      selectBtn: document.getElementById('btn-tool-select'),
      demolishBtn: document.getElementById('btn-tool-demolish'),
      catTabs: document.getElementById('build-category-tabs'),
      buildList: document.getElementById('build-list'),
      overlayBar: document.getElementById('overlay-bar'),
      inspector: document.getElementById('inspector-panel'),
      inspectorBody: document.getElementById('inspector-body'),
      inspectorFooter: document.getElementById('inspector-footer'),
      inspectorDemolishBtn: document.getElementById('insp-demolish-action'),
      inspectorClose: document.getElementById('inspector-close'),
      advisorToggle: document.getElementById('advisor-toggle'),
      advisorContent: document.getElementById('advisor-content'),
      guideBox: document.getElementById('advisor-guide'),
      guideClose: document.getElementById('advisor-guide-close'),
      notifList: document.getElementById('advisor-notifications'),
      tradeModal: document.getElementById('trade-modal'),
      tradeClose: document.getElementById('trade-modal-close'),
      tradeMapSvg: document.getElementById('greece-map-svg'),
      tradeOrdersBody: document.getElementById('trade-orders-body'),
      tradeSummary: document.getElementById('trade-summary'),
      objectivesModal: document.getElementById('objectives-modal'),
      objectivesClose: document.getElementById('objectives-modal-close'),
      objectivesBody: document.getElementById('objectives-body'),
      victoryModal: document.getElementById('victory-modal'),
      victoryStats: document.getElementById('victory-stats'),
      victoryContinueBtn: document.getElementById('btn-victory-continue'),
      victoryNewBtn: document.getElementById('btn-victory-new'),
    };

    this.initStaticBindings();
    this.renderCategoryTabs();
    this.renderBuildCards();
    this.renderOverlayBar();
    this.refresh();
  }

  setSimulation(sim) {
    this.sim = sim;
    this.lastInspectorHtml = '';
    this.closeAllModals();
    this.refresh();
  }

  syncZoomLabel(zoom) {
    if (this.els.zoomResetBtn) {
      this.els.zoomResetBtn.textContent = `${Math.round((zoom || 1) * 100)}%`;
    }
  }

  initStaticBindings() {
    this.els.speedButtons.forEach((btn) => {
      btn.addEventListener('click', () => {
        const val = btn.dataset.speed;
        if (val === 'pause') {
          this.sim.paused = !this.sim.paused;
        } else {
          this.sim.paused = false;
          this.sim.speed = Number(val);
        }
        this.refresh();
      });
    });

    this.els.centerBtn.addEventListener('click', () => this.onCenterCamera());
    this.els.selectBtn.addEventListener('click', () => this.setTool('select'));
    this.els.demolishBtn.addEventListener('click', () => this.setTool('demolish'));

    if (this.els.tradeBtn) this.els.tradeBtn.addEventListener('click', () => this.toggleTradeModal());
    if (this.els.tradeClose) this.els.tradeClose.addEventListener('click', () => this.closeAllModals());
    if (this.els.objectivesBtn) this.els.objectivesBtn.addEventListener('click', () => this.toggleObjectivesModal());
    if (this.els.objectivesClose) this.els.objectivesClose.addEventListener('click', () => this.closeAllModals());

    if (this.els.saveBtn) this.els.saveBtn.addEventListener('click', () => this.onSaveGame());
    if (this.els.loadBtn) this.els.loadBtn.addEventListener('click', () => this.onLoadGame());
    if (this.els.newBtn) this.els.newBtn.addEventListener('click', () => this.onNewGame());
    if (this.els.muteBtn) {
      this.els.muteBtn.addEventListener('click', () => {
        const muted = this.onToggleMute();
        this.syncMuteButton(muted);
      });
    }
    if (this.els.downloadHtmlBtn) {
      this.els.downloadHtmlBtn.addEventListener('click', () => this.onDownloadHtml());
    }
    if (this.els.zoomInBtn) this.els.zoomInBtn.addEventListener('click', () => this.onZoomIn());
    if (this.els.zoomOutBtn) this.els.zoomOutBtn.addEventListener('click', () => this.onZoomOut());
    if (this.els.zoomResetBtn) this.els.zoomResetBtn.addEventListener('click', () => this.onZoomReset());

    if (this.els.victoryContinueBtn) {
      this.els.victoryContinueBtn.addEventListener('click', () => {
        this.sim.victoryAcknowledged = true;
        this.els.victoryModal.classList.add('hidden');
      });
    }
    if (this.els.victoryNewBtn) {
      this.els.victoryNewBtn.addEventListener('click', () => {
        this.els.victoryModal.classList.add('hidden');
        this.onNewGame();
      });
    }

    this.els.inspectorClose.addEventListener('click', () => {
      this.uiState.selection = null;
      this.renderInspector();
    });

    if (this.els.inspectorDemolishBtn) {
      this.els.inspectorDemolishBtn.addEventListener('click', () => {
        const sel = this.uiState.selection;
        if (!sel || sel.kind !== 'building') return;
        const b = this.sim.getBuildingById(sel.id);
        if (!b) return;
        this.sim.demolishTile(b.gx, b.gy);
        this.uiState.selection = null;
        this.lastInspectorHtml = '';
        this.refresh();
      });
    }

    this.els.advisorToggle.addEventListener('click', () => {
      this.journalCollapsed = !this.journalCollapsed;
      this.els.advisorContent.classList.toggle('hidden', this.journalCollapsed);
      this.els.advisorToggle.textContent = this.journalCollapsed ? '▸' : '▾';
    });

    this.els.guideClose.addEventListener('click', () => {
      this.guideDismissed = true;
      this.els.guideBox.classList.add('hidden');
    });
  }

  syncMuteButton(muted) {
    if (!this.els.muteBtn) return;
    this.els.muteBtn.textContent = muted ? '🔇' : '🔊';
    this.els.muteBtn.title = muted ? 'Activer le son (M)' : 'Couper le son (M)';
  }

  closeAllModals() {
    let closedAny = false;
    for (const m of [this.els.tradeModal, this.els.objectivesModal]) {
      if (m && !m.classList.contains('hidden')) {
        m.classList.add('hidden');
        closedAny = true;
      }
    }
    return closedAny;
  }

  toggleTradeModal() {
    if (!this.els.tradeModal) return;
    const isHidden = this.els.tradeModal.classList.contains('hidden');
    this.closeAllModals();
    if (isHidden) {
      this.renderTradeModal();
      this.els.tradeModal.classList.remove('hidden');
    }
  }

  toggleObjectivesModal() {
    if (!this.els.objectivesModal) return;
    const isHidden = this.els.objectivesModal.classList.contains('hidden');
    this.closeAllModals();
    if (isHidden) {
      this.renderObjectivesModal();
      this.els.objectivesModal.classList.remove('hidden');
    }
  }

  renderTradeModal() {
    if (!this.els.tradeOrdersBody || !this.els.tradeMapSvg) return;

    // 1. Carte vectorielle SVG inline de la Grèce antique & routes commerciales
    const activeCities = new Set();
    for (const res of TRADABLE_RESOURCES) {
      const mode = this.sim.tradeOrders[res];
      if (mode !== 'none') {
        const offer = getBestTradeOffer(res, mode);
        if (offer) activeCities.add(offer.city.id);
      }
    }

    const routesSvg = GREEK_CITIES.map((c) => {
      const active = activeCities.has(c.id);
      return `<line x1="${OLYMPIA_MAP_POS.x}" y1="${OLYMPIA_MAP_POS.y}" x2="${c.x}" y2="${c.y}"
        stroke="${active ? '#e3b23c' : 'rgba(244,236,218,0.45)'}"
        stroke-width="${active ? 2.6 : 1.3}"
        stroke-dasharray="${active ? '6 3' : '3 4'}" />`;
    }).join('');

    const citiesSvg = GREEK_CITIES.map((c) => {
      const active = activeCities.has(c.id);
      return `
        <g>
          <circle cx="${c.x}" cy="${c.y}" r="${active ? 6.5 : 5}" fill="${active ? '#e3bb62' : '#f4ecda'}" stroke="#7c5618" stroke-width="1.6"/>
          <text x="${c.x}" y="${c.y - 9}" text-anchor="middle" font-size="11" font-weight="700" fill="#fffaf0" stroke="#184768" stroke-width="2.6" paint-order="stroke">${c.name}</text>
        </g>`;
    }).join('');

    this.els.tradeMapSvg.innerHTML = `
      <rect width="340" height="210" rx="6" fill="#1e6fa3"/>
      <path d="M22,20 L135,16 L185,48 L226,65 L268,118 L244,136 L205,120 L195,146 L176,184 L132,178 L98,154 L86,120 L54,84 Z"
        fill="#d7c99d" stroke="#a69566" stroke-width="1.6"/>
      <path d="M274,148 L314,158 L302,174 L268,162 Z" fill="#d7c99d" stroke="#a69566" stroke-width="1.2"/>
      ${routesSvg}
      <circle cx="${OLYMPIA_MAP_POS.x}" cy="${OLYMPIA_MAP_POS.y}" r="7.5" fill="#c8603c" stroke="#fff7e2" stroke-width="2"/>
      <text x="${OLYMPIA_MAP_POS.x}" y="${OLYMPIA_MAP_POS.y + 18}" text-anchor="middle" font-size="11.5" font-weight="700" fill="#fff7e2" stroke="#532414" stroke-width="2.6" paint-order="stroke">OLYMPIA</text>
      ${citiesSvg}
    `;

    // 2. Tableau d'ordres d'Export / Import
    const hasPost = this.sim.buildings.some((b) => b.type === 'trading_post' && !b.ruined && b.hasRoadAccess);
    this.els.tradeSummary.innerHTML = `
      <span>Revenus d’exportation : <strong>${this.sim.stats.totalTradeRevenue} Dr</strong> · Dépenses d’import : <strong>${this.sim.stats.totalTradeSpent} Dr</strong></span>
      ${!hasPost ? '<div class="trade-warn">⚠ Construisez un <strong>Comptoir de commerce</strong> relié à la route royale pour recevoir les caravanes.</div>' : ''}
    `;

    this.els.tradeOrdersBody.innerHTML = '';
    for (const res of TRADABLE_RESOURCES) {
      const mode = this.sim.tradeOrders[res];
      const exp = getBestTradeOffer(res, 'export');
      const imp = getBestTradeOffer(res, 'import');
      const stock = this.sim.getCityStock(res);

      const row = document.createElement('div');
      row.className = 'trade-row';
      row.innerHTML = `
        <div class="trade-res-info">
          <strong>${RESOURCE_LABELS[res]}</strong>
          <span class="trade-stock">Stock : ${stock}</span>
          <span class="trade-prices">
            ${exp ? `Export : +${exp.price} Dr (${exp.city.name})` : 'Export indisponible'} ·
            ${imp ? `Import : -${imp.price} Dr (${imp.city.name})` : 'Import indisponible'}
          </span>
        </div>
        <div class="trade-btns">
          <button type="button" class="tmode-btn ${mode === 'none' ? 'active' : ''}" data-res="${res}" data-mode="none">Inactif</button>
          <button type="button" class="tmode-btn ${mode === 'export' ? 'active' : ''}" data-res="${res}" data-mode="export" ${!exp ? 'disabled' : ''}>Exporter</button>
          <button type="button" class="tmode-btn ${mode === 'import' ? 'active' : ''}" data-res="${res}" data-mode="import" ${!imp ? 'disabled' : ''}>Importer</button>
        </div>
      `;
      row.querySelectorAll('.tmode-btn').forEach((btn) => {
        btn.addEventListener('click', () => {
          this.sim.setTradeOrder(btn.dataset.res, btn.dataset.mode);
          this.renderTradeModal();
          this.refresh();
        });
      });
      this.els.tradeOrdersBody.appendChild(row);
    }
  }

  renderObjectivesModal() {
    if (!this.els.objectivesBody) return;
    const obj = this.sim.getObjectives();
    this.els.objectivesBody.innerHTML = obj.items
      .map(
        (item) => `
      <div class="obj-item ${item.done ? 'obj-done' : ''}">
        <div class="obj-head">
          <span>${item.done ? '✅' : '🏛'} <strong>${item.title}</strong></span>
          <span class="obj-detail">${item.detail}</span>
        </div>
        <div class="gauge-track"><div class="gauge-fill ${item.done ? 'fill-hygiene' : 'fill-food'}" style="width:${Math.round(item.progress * 100)}%"></div></div>
      </div>`
      )
      .join('');
  }

  renderVictoryBannerIfNeeded() {
    if (!this.els.victoryModal) return;
    if (this.sim.victoryReached && !this.sim.victoryAcknowledged) {
      const sanctuaries = this.sim.buildings.filter((b) => BUILDINGS[b.type].isSanctuary && b.completed).length;
      this.els.victoryStats.innerHTML = `
        <div><span>Date</span><strong>${this.sim.getDateString()}</strong></div>
        <div><span>Population</span><strong>${this.sim.stats.population} citoyens</strong></div>
        <div><span>Trésorerie</span><strong>${Math.floor(this.sim.drachmae)} Dr</strong></div>
        <div><span>Sanctuaires</span><strong>${sanctuaries} achevé(s)</strong></div>
      `;
      this.els.victoryModal.classList.remove('hidden');
    } else {
      this.els.victoryModal.classList.add('hidden');
    }
  }

  setTool(toolId) {
    this.uiState.activeTool = toolId;
    this.uiState.roadPreview = null;
    this.syncToolHighlight();
  }

  syncToolHighlight() {
    const t = this.uiState.activeTool;
    this.els.selectBtn.classList.toggle('active', t === 'select');
    this.els.demolishBtn.classList.toggle('active', t === 'demolish');
    this.els.buildList.querySelectorAll('.build-card').forEach((card) => {
      card.classList.toggle('active', card.dataset.building === t);
    });
  }

  renderOverlayBar() {
    if (!this.els.overlayBar) return;
    this.els.overlayBar.innerHTML = '';
    for (const mode of OVERLAY_MODES) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `overlay-btn${this.uiState.overlayMode === mode.id ? ' active' : ''}`;
      btn.dataset.overlay = mode.id;
      btn.innerHTML = `<span>${mode.label}</span><kbd>${mode.key}</kbd>`;
      btn.addEventListener('click', () => {
        this.uiState.overlayMode = mode.id;
        this.syncOverlayHighlight();
      });
      this.els.overlayBar.appendChild(btn);
    }
  }

  syncOverlayHighlight() {
    if (!this.els.overlayBar) return;
    this.els.overlayBar.querySelectorAll('.overlay-btn').forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.overlay === this.uiState.overlayMode);
    });
  }

  renderCategoryTabs() {
    this.els.catTabs.innerHTML = '';
    for (const cat of BUILD_CATEGORIES) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `cat-tab${cat.id === this.activeCategory ? ' active' : ''}`;
      btn.textContent = cat.label;
      btn.addEventListener('click', () => {
        this.activeCategory = cat.id;
        this.renderCategoryTabs();
        this.renderBuildCards();
      });
      this.els.catTabs.appendChild(btn);
    }
  }

  renderBuildCards() {
    const items = BUILDING_LIST.filter((b) => b.category === this.activeCategory);
    this.els.buildList.innerHTML = '';

    for (const def of items) {
      const card = document.createElement('button');
      card.type = 'button';
      card.className = `build-card${this.uiState.activeTool === def.id ? ' active' : ''}`;
      card.dataset.building = def.id;

      const workersText = def.workers > 0 ? `<span>👷 ${def.workers}</span>` : `<span>${def.w}×${def.h}</span>`;
      const extraTag = def.marbleNeeded ? `<span>🏛 ${def.marbleNeeded} Marbre</span>` : `<span>${def.w}×${def.h} tuiles</span>`;
      card.innerHTML = `
        <div class="build-icon">${BUILDING_ICONS[def.id] || ''}</div>
        <div class="build-meta">
          <div class="build-head">
            <span class="build-name">${def.name}</span>
            <span class="build-cost">${def.cost} Dr</span>
          </div>
          <div class="build-desc">${def.description}</div>
          <div class="build-tags">${workersText}${extraTag}</div>
        </div>
      `;

      card.addEventListener('click', () => this.setTool(def.id));
      this.els.buildList.appendChild(card);
    }
    this.syncToolHighlight();
  }

  refresh() {
    const s = this.sim.stats;
    this.els.drachmae.textContent = `${Math.floor(this.sim.drachmae).toLocaleString('fr-FR')} Dr`;
    if (this.els.drachmaeBox) {
      this.els.drachmaeBox.classList.toggle('alert', this.sim.drachmae < 0);
    }
    if (this.els.treasuryTrend) {
      const net = Math.round(this.sim.lastMonthNet || 0);
      const sign = net > 0 ? '+' : '';
      this.els.treasuryTrend.textContent = `${sign}${net}/m`;
      this.els.treasuryTrend.className = `trend-tag ${net > 0 ? 'trend-pos' : net < 0 ? 'trend-neg' : ''}`;
    }

    this.els.population.textContent = `${s.population} / ${s.maxPopulation}`;
    this.els.workforce.textContent = `${s.workersEmployed} / ${s.workersNeeded}`;
    this.els.workforceBox.classList.toggle('alert', s.workersNeeded > s.workforce);

    this.els.wheat.textContent = `${s.wheatInGranaries}`;
    if (this.els.wool) this.els.wool.textContent = `${s.woolInStorehouses}`;
    if (this.els.oil) this.els.oil.textContent = `${s.oilInStorehouses}`;
    if (this.els.marble) this.els.marble.textContent = `${s.marbleInStorehouses}`;
    this.els.date.textContent = this.sim.getDateString();

    if (this.els.objectivesBtn) {
      const obj = this.sim.getObjectives();
      this.els.objectivesBtn.textContent = `🏆 ${obj.completedCount}/${obj.totalCount}`;
      this.els.objectivesBtn.classList.toggle('obj-ready', obj.allCompleted);
    }

    this.els.speedButtons.forEach((btn) => {
      const v = btn.dataset.speed;
      const isActive =
        (v === 'pause' && this.sim.paused) ||
        (!this.sim.paused && Number(v) === this.sim.speed);
      btn.classList.toggle('active', isActive);
    });

    this.syncToolHighlight();
    this.syncOverlayHighlight();
    this.renderNotifications();
    this.renderInspector();
    this.renderVictoryBannerIfNeeded();

    if (this.els.objectivesModal && !this.els.objectivesModal.classList.contains('hidden')) {
      this.renderObjectivesModal();
    }
  }

  renderNotifications() {
    const latest = this.sim.notifications.slice(0, 4);
    this.els.notifList.innerHTML = latest
      .map(
        (n) => `
        <li class="notif notif-${n.level}">
          <span class="notif-date">${n.dateStr}</span>
          <span class="notif-text">${n.text}</span>
        </li>`
      )
      .join('');
  }

  renderInspector() {
    const sel = this.uiState.selection;
    if (!sel) {
      this.els.inspector.classList.add('hidden');
      this.lastInspectorHtml = '';
      return;
    }

    if (sel.kind === 'walker') {
      const w = this.sim.walkers.find((item) => item.id === sel.id);
      if (!w) {
        this.uiState.selection = null;
        this.els.inspector.classList.add('hidden');
        this.lastInspectorHtml = '';
        return;
      }
      const def = WALKERS[w.type];
      const home = w.homeBuildingId ? this.sim.getBuildingById(w.homeBuildingId) : null;
      const stateLabel =
        w.state === 'patrol'
          ? def.isGod
            ? 'Bénit la cité'
            : 'En patrouille'
          : w.state === 'returning'
            ? 'Retour'
            : 'En mission';
      const cargoLabel = w.resource ? `${w.cargo} ${RESOURCE_LABELS[w.resource] || w.resource}` : `${w.cargo}`;
      const html = `
        <div class="insp-title">${def.name} ${def.isGod ? '<span class="tier-badge badge-gold">Olympe</span>' : ''}</div>
        <div class="insp-sub">${stateLabel}</div>
        <div class="insp-grid">
          ${w.mode === 'patrol' ? `<div><span>Pas restants</span><strong>${w.stepsLeft}</strong></div>` : ''}
          ${w.cargo > 0 ? `<div><span>Cargaison</span><strong>${cargoLabel}</strong></div>` : ''}
          ${home ? `<div><span>Origine</span><strong>${BUILDINGS[home.type].name}</strong></div>` : ''}
        </div>
        <div class="insp-advice"><strong>Rôle :</strong> ${def.role}</div>
      `;
      this.els.inspector.classList.remove('hidden');
      if (this.els.inspectorFooter) this.els.inspectorFooter.classList.add('hidden');
      if (html !== this.lastInspectorHtml) {
        this.lastInspectorHtml = html;
        this.els.inspectorBody.innerHTML = html;
      }
      return;
    }

    const b = this.sim.getBuildingById(sel.id);
    if (!b) {
      this.uiState.selection = null;
      this.els.inspector.classList.add('hidden');
      this.lastInspectorHtml = '';
      return;
    }

    const def = BUILDINGS[b.type];
    const diag = this.sim.getBuildingDiagnosis(b);
    this.els.inspector.classList.remove('hidden');

    const gauge = (label, pct, colorClass = '') => `
      <div class="gauge-row">
        <div class="gauge-label"><span>${label}</span><span>${Math.round(pct)}%</span></div>
        <div class="gauge-track"><div class="gauge-fill ${colorClass}" style="width:${Math.max(0, Math.min(100, pct))}%"></div></div>
      </div>
    `;

    const blessTag =
      b.blessedTimer > 0
        ? `<div class="bless-banner">${b.blessedBy === 'zeus' ? '⚡ Béni par Zeus' : '🦉 Béni par Athéna'} (${Math.ceil(b.blessedTimer)}s)</div>`
        : '';

    let bodyHtml = '';
    if (b.type === 'common_house') {
      const tier = HOUSE_TIERS[b.level] || HOUSE_TIERS[0];
      const maintPct = Math.max(0, 100 - b.damage);
      const discCount = countActiveDisciplines(b);
      const dPill = (ok, label) => `<span class="disc-pill ${ok ? 'disc-on' : ''}">${label}</span>`;
      const statusBadge = b.ruined
        ? '<span class="tier-badge badge-danger">En ruines</span>'
        : `<span class="tier-badge">Niv. ${b.level}/6</span>`;

      bodyHtml = `
        <div class="insp-title">${tier.name} ${statusBadge}</div>
        ${blessTag}
        <div class="insp-sub">Habitants : <strong>${b.inhabitants} / ${tier.maxPop || HOUSE_TIERS[1].maxPop}</strong> · Impôt : <strong>${tier.tax} Dr/mois</strong></div>
        <div class="insp-gauges-2col">
          ${gauge('Eau', b.water, 'fill-water')}
          ${gauge('Blé', b.food, 'fill-food')}
          ${gauge('Laine', b.wool, 'fill-wool')}
          ${gauge('Huile', b.oil, 'fill-oil')}
          ${gauge('Hygiène', b.hygiene, 'fill-hygiene')}
          ${gauge('Culture', b.culture, 'fill-culture')}
        </div>
        <div class="disc-row">
          ${dPill(b.cultureTimers.philosophy > 0, 'Philosophie')}
          ${dPill(b.cultureTimers.athletics > 0, 'Athlétisme')}
          ${dPill(b.cultureTimers.drama > 0, 'Théâtre')}
          <span class="disc-count">(${discCount}/3)</span>
        </div>
        <div class="insp-inline"><span>Attrait du quartier</span><strong>${b.appeal.toFixed(1)}</strong></div>
        ${gauge('État / Maintenance', maintPct, maintPct < 35 ? 'fill-danger' : 'fill-maint')}
      `;
    } else {
      const roadStatus = b.hasRoadAccess ? 'Connectée' : 'Aucune route';
      const maintPct = Math.max(0, 100 - b.damage);
      let stockRows = '';
      if (def.isSanctuary) {
        const pct = b.marbleNeeded > 0 ? (b.marbleDelivered / b.marbleNeeded) * 100 : 100;
        stockRows = `<div><span>Marbre livré</span><strong>${b.marbleDelivered} / ${b.marbleNeeded}</strong></div>
                     <div><span>Statut</span><strong>${b.completed ? 'Achevé ✨' : `${Math.round(pct)}%`}</strong></div>`;
      } else if (def.isStorehouse && b.stocks) {
        const total = getStorehouseTotal(b);
        stockRows = `
          <div><span>Total stock</span><strong>${total} / ${def.storageCap}</strong></div>
          <div><span>Laine</span><strong>${b.stocks.wool || 0}</strong></div>
          <div><span>Huile d’olive</span><strong>${b.stocks.olive_oil || 0}</strong></div>
          <div><span>Marbre</span><strong>${b.stocks.marble || 0}</strong></div>
        `;
      } else if (def.storageCap) {
        const resLabel = def.produces
          ? RESOURCE_LABELS[def.produces]
          : def.agoraResource
            ? RESOURCE_LABELS[def.agoraResource]
            : 'Blé';
        stockRows = `<div><span>Stock (${resLabel})</span><strong>${b.stock} / ${def.storageCap}</strong></div>`;
      }

      const sanctBadge = def.isSanctuary
        ? b.completed
          ? '<span class="tier-badge badge-gold">Achevé</span>'
          : '<span class="tier-badge">Chantier</span>'
        : '';

      bodyHtml = `
        <div class="insp-title">${def.name} ${b.ruined ? '<span class="tier-badge badge-danger">En ruines</span>' : sanctBadge}</div>
        ${blessTag}
        <div class="insp-grid">
          ${def.workers > 0 ? `<div><span>Ouvriers</span><strong>${b.workersAssigned} / ${b.workersNeeded}</strong></div>` : ''}
          ${def.workers > 0 ? `<div><span>Rendement</span><strong>${Math.round(b.efficiency * 100)}%</strong></div>` : ''}
          ${def.workers > 0 ? `<div><span>Accès route</span><strong class="${!b.hasRoadAccess ? 'text-danger' : ''}">${roadStatus}</strong></div>` : ''}
          ${stockRows}
          ${def.appeal ? `<div><span>Attrait</span><strong>${def.appeal > 0 ? '+' : ''}${def.appeal} (r=${def.appealRadius})</strong></div>` : ''}
        </div>
        ${def.isSanctuary ? gauge('Avancement du Marbre', (b.marbleDelivered / Math.max(1, b.marbleNeeded)) * 100, 'fill-food') : ''}
        ${def.wearable ? gauge('État / Maintenance', maintPct, maintPct < 35 ? 'fill-danger' : 'fill-maint') : ''}
      `;
    }

    bodyHtml += `<div class="insp-advice"><strong>Conseiller :</strong> ${diag}</div>`;

    if (bodyHtml !== this.lastInspectorHtml) {
      this.lastInspectorHtml = bodyHtml;
      this.els.inspectorBody.innerHTML = bodyHtml;
    }

    if (this.els.inspectorFooter && this.els.inspectorDemolishBtn) {
      this.els.inspectorFooter.classList.remove('hidden');
      this.els.inspectorDemolishBtn.textContent = b.ruined
        ? 'Déblayer les ruines (Gratuit)'
        : 'Démolir cet édifice';
    }
  }
}
