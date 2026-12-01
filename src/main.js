import { DEFAULT_SEED } from './data/constants.js';
import { GameSimulation } from './engine/simulation.js';
import { GameRenderer } from './render/renderer.js';
import { MinimapRenderer } from './render/minimap.js';
import { InputController } from './ui/input.js';
import { HudController } from './ui/hud.js';
import { LyreAudio } from './ui/audio.js';

const SAVE_KEY = 'olympia_zeus_save_v1';

function bootstrap() {
  const PRISTINE_HTML =
    typeof document !== 'undefined' && document.documentElement
      ? '<!DOCTYPE html>\n' + document.documentElement.outerHTML
      : '';

  const canvas = document.getElementById('game-canvas');
  if (!canvas) return;
  const minimapCanvas = document.getElementById('minimap-canvas');

  const audio = new LyreAudio();
  let sim = new GameSimulation({
    seed: DEFAULT_SEED,
    onEvent: (name) => audio.handleSimEvent(name),
  });

  const renderer = new GameRenderer(canvas);
  const minimap = minimapCanvas ? new MinimapRenderer(minimapCanvas) : null;
  const cam = { x: 0, y: 0, zoom: 1.0, viewW: 1, viewH: 1 };
  const uiState = {
    activeTool: 'select',
    overlayMode: 'none',
    hoverTile: null,
    roadPreview: null,
    selection: null,
  };

  let hud = null;
  let input = null;

  let lastMinimapVersion = -1;

  function swapSimulation(nextSim) {
    sim = nextSim;
    renderer.invalidateTerrainCache();
    if (input) input.setSimulation(sim);
    if (hud) hud.setSimulation(sim);
    if (minimap) {
      minimap.cachedVersion = -1;
      minimap.cachedSimRef = null;
      minimap._lastRenderKey = '';
      lastMinimapVersion = sim.mapVersion;
      minimap.render(sim, cam);
    }
  }

  function persistSaveToStorage() {
    try {
      const payload = JSON.stringify(sim.serialize());
      window.localStorage.setItem(SAVE_KEY, payload);
      return payload;
    } catch (_) {
      return null;
    }
  }

  function exportSaveFile(payload) {
    try {
      const blob = new Blob([payload], { type: 'application/json;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = 'olympia-zeus-save.json';
      link.style.display = 'none';
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      setTimeout(() => URL.revokeObjectURL(url), 4000);
      return true;
    } catch (_) {
      return false;
    }
  }

  function importSaveFile() {
    const picker = document.createElement('input');
    picker.type = 'file';
    picker.accept = '.json,application/json';
    picker.style.display = 'none';
    picker.addEventListener('change', () => {
      const file = picker.files && picker.files[0];
      if (!file) return;
      const reader = new FileReader();
      reader.onload = () => {
        try {
          const parsed = JSON.parse(String(reader.result || ''));
          const restored = GameSimulation.deserialize(parsed, {
            onEvent: (name) => audio.handleSimEvent(name),
          });
          swapSimulation(restored);
          if (input) input.centerCamera();
          persistSaveToStorage();
          sim.pushNotification('success', 'Sauvegarde importée depuis votre fichier JSON.');
          audio.playUpgrade();
          if (hud) hud.refresh();
        } catch (_) {
          sim.pushNotification('danger', 'Fichier de sauvegarde JSON invalide ou corrompu.');
          if (hud) hud.refresh();
        }
      };
      reader.readAsText(file);
    });
    document.body.appendChild(picker);
    picker.click();
    setTimeout(() => picker.remove(), 1000);
  }

  function handleSave(ev) {
    const payload = persistSaveToStorage();
    if (!payload) {
      sim.pushNotification('danger', 'Impossible de sauvegarder dans ce navigateur.');
      if (hud) hud.refresh();
      return;
    }
    if (ev && ev.shiftKey) {
      exportSaveFile(payload);
      sim.pushNotification('success', 'Cité sauvegardée et exportée en fichier JSON.');
    } else {
      sim.pushNotification('success', 'Cité sauvegardée (Maj+Clic pour exporter en fichier .json).');
    }
    audio.playCoin();
    if (hud) hud.refresh();
  }

  function handleLoad(ev) {
    if (ev && ev.shiftKey) {
      importSaveFile();
      return;
    }
    try {
      const raw = window.localStorage.getItem(SAVE_KEY);
      if (!raw) {
        sim.pushNotification('info', 'Aucune sauvegarde locale (Maj+Clic pour importer un .json).');
        if (hud) hud.refresh();
        return;
      }
      const restored = GameSimulation.deserialize(JSON.parse(raw), {
        onEvent: (name) => audio.handleSimEvent(name),
      });
      swapSimulation(restored);
      if (input) input.centerCamera();
      audio.playUpgrade();
    } catch (_) {
      sim.pushNotification('danger', 'Sauvegarde corrompue ou incompatible.');
      if (hud) hud.refresh();
    }
  }

  function handleNewGame() {
    if (
      sim.buildings.length > 0 &&
      typeof window.confirm === 'function' &&
      !window.confirm('Fonder une nouvelle cité d’Olympia ? La progression non sauvegardée sera perdue.')
    ) {
      return;
    }
    try {
      window.localStorage.removeItem(SAVE_KEY);
    } catch (_) {
      // ignore storage errors
    }
    const fresh = new GameSimulation({
      seed: DEFAULT_SEED,
      onEvent: (name) => audio.handleSimEvent(name),
    });
    swapSimulation(fresh);
    if (input) input.centerCamera();
  }

  function handleToggleMute() {
    const muted = audio.toggleMute();
    if (hud) hud.syncMuteButton(muted);
    return muted;
  }

  function triggerBlobDownload(htmlContent) {
    const blob = new Blob([htmlContent], { type: 'text/html;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = 'olympia-zeus.html';
    link.style.display = 'none';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    setTimeout(() => URL.revokeObjectURL(url), 1500);
  }

  const exportModal = document.getElementById('export-modal');
  const exportTextarea = document.getElementById('export-textarea');
  const exportStatus = document.getElementById('export-status');
  const exportCloseBtn = document.getElementById('export-modal-close');
  const exportCopyBtn = document.getElementById('btn-export-copy');
  const exportSelectBtn = document.getElementById('btn-export-select');
  const exportRetryBtn = document.getElementById('btn-export-retry');

  if (exportCloseBtn && exportModal) {
    exportCloseBtn.addEventListener('click', () => exportModal.classList.add('hidden'));
    exportModal.addEventListener('click', (e) => {
      if (e.target === exportModal) exportModal.classList.add('hidden');
    });
  }
  if (exportCopyBtn && exportTextarea) {
    exportCopyBtn.addEventListener('click', async () => {
      const content = exportTextarea.value;
      try {
        if (navigator.clipboard && navigator.clipboard.writeText) {
          await navigator.clipboard.writeText(content);
        } else {
          exportTextarea.focus();
          exportTextarea.select();
          document.execCommand('copy');
        }
        if (exportStatus) exportStatus.textContent = '✅ Code HTML copié ! Collez-le dans un fichier olympia-zeus.html sur votre PC.';
        audio.playCoin();
      } catch (_) {
        exportTextarea.focus();
        exportTextarea.select();
        let ok = false;
        try { ok = document.execCommand('copy'); } catch (_e) { ok = false; }
        if (exportStatus) {
          exportStatus.textContent = ok
            ? '✅ Code HTML copié ! Collez-le dans un fichier olympia-zeus.html sur votre PC.'
            : 'Texte sélectionné : appuyez sur Ctrl+C (ou Cmd+C) puis collez dans un fichier olympia-zeus.html.';
        }
      }
    });
  }
  if (exportSelectBtn && exportTextarea) {
    exportSelectBtn.addEventListener('click', () => {
      exportTextarea.focus();
      exportTextarea.select();
      if (exportStatus) exportStatus.textContent = 'Texte sélectionné : appuyez sur Ctrl+C (ou Cmd+C) pour copier.';
    });
  }
  if (exportRetryBtn && exportTextarea) {
    exportRetryBtn.addEventListener('click', () => {
      try {
        triggerBlobDownload(exportTextarea.value);
        if (exportStatus) exportStatus.textContent = 'Téléchargement demandé : vérifiez votre dossier Téléchargements (sinon utilisez Copier).';
      } catch (_) {
        if (exportStatus) exportStatus.textContent = 'Téléchargement bloqué par l’aperçu : utilisez le bouton Copier ci-dessus.';
      }
    });
  }

  function handleDownloadHtml() {
    const htmlContent = PRISTINE_HTML || ('<!DOCTYPE html>\n' + document.documentElement.outerHTML);
    try {
      triggerBlobDownload(htmlContent);
    } catch (_) {
      // Fallback modal ci-dessous
    }
    if (exportModal && exportTextarea) {
      if (!exportTextarea.value) exportTextarea.value = htmlContent;
      if (exportStatus) {
        exportStatus.textContent = 'Téléchargement lancé. S’il est bloqué par la fenêtre d’aperçu, cliquez sur « Copier tout le HTML ».';
      }
      exportModal.classList.remove('hidden');
      audio.playCoin();
    }
  }

  input = new InputController(canvas, sim, cam, uiState, {
    minimapCanvas,
    onToolChange: () => hud && hud.syncToolHighlight(),
    onSelectionChange: () => hud && hud.renderInspector(),
    onOverlayChange: () => hud && hud.syncOverlayHighlight(),
    onToggleTrade: () => hud && hud.toggleTradeModal(),
    onToggleObjectives: () => hud && hud.toggleObjectivesModal(),
    onToggleMute: handleToggleMute,
    onCloseModals: () => (hud ? hud.closeAllModals() : false),
    onHudRefresh: () => hud && hud.refresh(),
    onZoomChange: (z) => hud && hud.syncZoomLabel(z),
  });

  hud = new HudController(sim, uiState, {
    onCenterCamera: () => input.centerCamera(),
    onSaveGame: handleSave,
    onLoadGame: handleLoad,
    onNewGame: handleNewGame,
    onToggleMute: handleToggleMute,
    onDownloadHtml: handleDownloadHtml,
    onZoomIn: () => input.zoomBy(1.2),
    onZoomOut: () => input.zoomBy(1 / 1.2),
    onZoomReset: () => input.setZoom(1.0),
  });

  // Reprise automatique de la dernière sauvegarde locale si présente
  try {
    const savedRaw = window.localStorage.getItem(SAVE_KEY);
    if (savedRaw) {
      const restored = GameSimulation.deserialize(JSON.parse(savedRaw), {
        onEvent: (name) => audio.handleSimEvent(name),
      });
      swapSimulation(restored);
      sim.pushNotification('info', 'Partie reprise automatiquement depuis votre dernière sauvegarde.');
    }
  } catch (_) {
    // Ignore corrupted/incompatible legacy storage silently on auto-resume
  }

  renderer.resize();
  let needsInitialCenter = renderer.width <= 10 || renderer.height <= 10;
  input.centerCamera();
  hud.syncZoomLabel(cam.zoom);
  const handleResize = () => {
    renderer.resize();
    if (needsInitialCenter && renderer.width > 10 && renderer.height > 10) {
      needsInitialCenter = false;
      input.centerCamera();
    }
  };
  window.addEventListener('resize', handleResize);
  if (typeof ResizeObserver === 'function') {
    new ResizeObserver(handleResize).observe(canvas);
  }

  const autoSaveIfActive = () => {
    if (sim && sim.buildings && sim.buildings.length > 0) {
      persistSaveToStorage();
    }
  };
  window.addEventListener('beforeunload', autoSaveIfActive);
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') autoSaveIfActive();
  });

  let lastTs = performance.now();
  let animTime = 0;
  let hudAccum = 0;
  let minimapAccum = 0;
  let autoSaveAccum = 0;

  function frame(ts) {
    const rawDt = Math.max(0, (ts - lastTs) / 1000);
    lastTs = ts;
    const clampedDt = Math.min(rawDt, 0.05);
    animTime += clampedDt;

    input.update(clampedDt);

    if (!sim.paused) {
      const totalSimDt = clampedDt * sim.speed;
      const subSteps = sim.speed > 1 ? Math.ceil(sim.speed) : 1;
      const stepDt = totalSimDt / subSteps;
      for (let i = 0; i < subSteps; i++) {
        sim.step(stepDt);
      }
      autoSaveAccum += clampedDt;
      if (autoSaveAccum >= 30) {
        autoSaveAccum = 0;
        autoSaveIfActive();
      }
    }

    renderer.render(sim, cam, uiState, animTime);

    if (minimap) {
      minimapAccum += clampedDt;
      if (input.isDraggingMinimap || sim.mapVersion !== lastMinimapVersion || minimapAccum >= 0.12) {
        minimapAccum = 0;
        lastMinimapVersion = sim.mapVersion;
        minimap.render(sim, cam);
      }
    }

    hudAccum += clampedDt;
    if (hudAccum >= 0.25) {
      hudAccum = 0;
      hud.refresh();
    }

    requestAnimationFrame(frame);
  }

  if (minimap) {
    lastMinimapVersion = sim.mapVersion;
    minimap.render(sim, cam);
  }
  requestAnimationFrame(frame);
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', bootstrap);
} else {
  bootstrap();
}
