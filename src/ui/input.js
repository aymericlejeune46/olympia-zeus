import { CAMERA_LIMITS, OVERLAY_MODES } from '../data/constants.js';
import { isInBounds } from '../engine/pathfinding.js';
import { entityPosToScreen, gridToWorld, HALF_H, HALF_W, screenToGrid, screenToWorldIso } from '../render/iso.js';
import { minimapToWorld } from '../render/minimap.js';

export function buildRoadLPath(start, end) {
  if (!start || !end) return [];
  const path = [];
  const dx = end.gx - start.gx;
  const dy = end.gy - start.gy;
  const stepX = dx >= 0 ? 1 : -1;
  const stepY = dy >= 0 ? 1 : -1;

  if (Math.abs(dx) >= Math.abs(dy)) {
    for (let x = start.gx; x !== end.gx + stepX; x += stepX) {
      path.push({ gx: x, gy: start.gy });
    }
    for (let y = start.gy + stepY; y !== end.gy + stepY; y += stepY) {
      path.push({ gx: end.gx, gy: y });
    }
  } else {
    for (let y = start.gy; y !== end.gy + stepY; y += stepY) {
      path.push({ gx: start.gx, gy: y });
    }
    for (let x = start.gx + stepX; x !== end.gx + stepX; x += stepX) {
      path.push({ gx: x, gy: end.gy });
    }
  }
  return path;
}

export class InputController {
  constructor(canvas, sim, cam, uiState, callbacks = {}) {
    this.canvas = canvas;
    this.minimapCanvas = callbacks.minimapCanvas || null;
    this.sim = sim;
    this.cam = cam;
    this.uiState = uiState;
    this.onToolChange = callbacks.onToolChange || (() => {});
    this.onSelectionChange = callbacks.onSelectionChange || (() => {});
    this.onOverlayChange = callbacks.onOverlayChange || (() => {});
    this.onToggleTrade = callbacks.onToggleTrade || (() => {});
    this.onToggleObjectives = callbacks.onToggleObjectives || (() => {});
    this.onToggleMute = callbacks.onToggleMute || (() => {});
    this.onCloseModals = callbacks.onCloseModals || (() => false);
    this.onHudRefresh = callbacks.onHudRefresh || (() => {});
    this.onZoomChange = callbacks.onZoomChange || (() => {});

    this.keys = new Set();
    this.spaceHeld = false;
    this.isPanning = false;
    this.panButton = -1;
    this.panStartMouse = { x: 0, y: 0 };
    this.panStartCam = { x: 0, y: 0 };
    this.panMoved = false;

    this.isDraggingRoad = false;
    this.roadStartTile = null;
    this.isDraggingDemolish = false;
    this.lastDemolishKey = null;
    this.isDraggingMinimap = false;

    this.bindEvents();
  }

  setSimulation(sim) {
    this.sim = sim;
    this.isDraggingRoad = false;
    this.roadStartTile = null;
    this.isDraggingDemolish = false;
    this.uiState.roadPreview = null;
    this.uiState.selection = null;
  }

  centerCamera() {
    const focus = this.sim.startFocusTile || {
      gx: Math.min(this.sim.width - 1, this.sim.entryTile.gx + 12),
      gy: this.sim.entryTile.gy,
    };
    const target = gridToWorld(focus.gx, focus.gy);
    this.cam.x = target.wx;
    this.cam.y = target.wy;
    this.cam.zoom = 0.9;
    this.clampCamera();
    this.onZoomChange(this.cam.zoom);
  }

  setZoom(nextZoom, pivotSx = null, pivotSy = null) {
    const sx = pivotSx !== null ? pivotSx : (this.cam.viewW || 1280) * 0.5;
    const sy = pivotSy !== null ? pivotSy : (this.cam.viewH || 720) * 0.5;
    const before = screenToWorldIso(sx, sy, this.cam);
    this.cam.zoom = Math.max(CAMERA_LIMITS.minZoom, Math.min(CAMERA_LIMITS.maxZoom, nextZoom));
    const after = screenToWorldIso(sx, sy, this.cam);
    this.cam.x += before.wx - after.wx;
    this.cam.y += before.wy - after.wy;
    this.clampCamera();
    this.onZoomChange(this.cam.zoom);
  }

  zoomBy(factor, pivotSx = null, pivotSy = null) {
    this.setZoom(this.cam.zoom * factor, pivotSx, pivotSy);
  }

  getCanvasCoords(e) {
    const rect = this.canvas.getBoundingClientRect();
    return {
      sx: e.clientX - rect.left,
      sy: e.clientY - rect.top,
    };
  }

  panFromMinimapEvent(e) {
    if (!this.minimapCanvas) return;
    const rect = this.minimapCanvas.getBoundingClientRect();
    const mx = ((e.clientX - rect.left) / Math.max(1, rect.width)) * this.minimapCanvas.width;
    const my = ((e.clientY - rect.top) / Math.max(1, rect.height)) * this.minimapCanvas.height;
    const world = minimapToWorld(mx, my, this.sim, this.minimapCanvas.width, this.minimapCanvas.height);
    this.cam.x = world.wx;
    this.cam.y = world.wy;
    this.clampCamera();
  }

  bindEvents() {
    this.canvas.addEventListener('contextmenu', (e) => e.preventDefault());

    if (this.minimapCanvas) {
      this.minimapCanvas.addEventListener('mousedown', (e) => {
        if (e.button !== 0) return;
        e.stopPropagation();
        this.isDraggingMinimap = true;
        this.panFromMinimapEvent(e);
      });
    }

    this.canvas.addEventListener('mousedown', (e) => {
      const { sx, sy } = this.getCanvasCoords(e);
      const tile = screenToGrid(sx, sy, this.cam);
      this.uiState.hoverTile = tile;

      if (e.button === 2 || e.button === 1 || (e.button === 0 && this.spaceHeld)) {
        this.isPanning = true;
        this.panButton = e.button;
        this.panStartMouse = { x: e.clientX, y: e.clientY };
        this.panStartCam = { x: this.cam.x, y: this.cam.y };
        this.panMoved = false;
        this.canvas.style.cursor = 'grabbing';
        return;
      }

      if (e.button !== 0) return;

      const tool = this.uiState.activeTool;
      if (tool === 'select') {
        this.handleSelectClick(sx, sy, tile);
        return;
      }

      if (tool === 'road') {
        if (isInBounds(this.sim, tile.gx, tile.gy)) {
          this.isDraggingRoad = true;
          this.roadStartTile = { ...tile };
          this.uiState.roadPreview = [{ ...tile }];
        }
        return;
      }

      if (tool === 'demolish') {
        this.isDraggingDemolish = true;
        this.lastDemolishKey = null;
        this.tryDemolish(tile);
        return;
      }

      const res = this.sim.placeBuilding(tool, tile.gx, tile.gy);
      if (res.ok) {
        this.onHudRefresh();
      }
    });

    window.addEventListener('mousemove', (e) => {
      if (this.isDraggingMinimap) {
        this.panFromMinimapEvent(e);
        return;
      }

      if (
        !this.isPanning &&
        !this.isDraggingRoad &&
        !this.isDraggingDemolish &&
        e.target !== this.canvas
      ) {
        this.uiState.hoverTile = null;
        return;
      }

      const { sx, sy } = this.getCanvasCoords(e);
      const tile = screenToGrid(sx, sy, this.cam);
      this.uiState.hoverTile = tile;

      if (this.isPanning) {
        const dx = e.clientX - this.panStartMouse.x;
        const dy = e.clientY - this.panStartMouse.y;
        if (Math.hypot(dx, dy) > 5) {
          this.panMoved = true;
        }
        this.cam.x = this.panStartCam.x - dx / this.cam.zoom;
        this.cam.y = this.panStartCam.y - dy / this.cam.zoom;
        this.clampCamera();
        return;
      }

      if (this.isDraggingRoad && this.roadStartTile && isInBounds(this.sim, tile.gx, tile.gy)) {
        this.uiState.roadPreview = buildRoadLPath(this.roadStartTile, tile);
        return;
      }

      if (this.isDraggingDemolish) {
        this.tryDemolish(tile);
      }
    });

    window.addEventListener('mouseup', (e) => {
      if (this.isDraggingMinimap && e.button === 0) {
        this.isDraggingMinimap = false;
      }

      if (this.isPanning && e.button === this.panButton) {
        const wasQuickRightClick = e.button === 2 && !this.panMoved;
        this.isPanning = false;
        this.panButton = -1;
        this.canvas.style.cursor = this.spaceHeld ? 'grab' : '';
        if (wasQuickRightClick && this.uiState.activeTool !== 'select') {
          this.uiState.activeTool = 'select';
          this.uiState.roadPreview = null;
          this.onToolChange('select');
        }
      }

      if (this.isDraggingRoad && e.button === 0) {
        if (Array.isArray(this.uiState.roadPreview) && this.uiState.roadPreview.length > 0) {
          this.sim.placeRoadLine(this.uiState.roadPreview);
          this.onHudRefresh();
        }
        this.isDraggingRoad = false;
        this.roadStartTile = null;
        this.uiState.roadPreview = null;
      }

      if (this.isDraggingDemolish && e.button === 0) {
        this.isDraggingDemolish = false;
        this.lastDemolishKey = null;
      }
    });

    this.canvas.addEventListener(
      'wheel',
      (e) => {
        e.preventDefault();
        const { sx, sy } = this.getCanvasCoords(e);
        const factor = e.deltaY < 0 ? 1.12 : 1 / 1.12;
        this.zoomBy(factor, sx, sy);
      },
      { passive: false }
    );

    window.addEventListener('keydown', (e) => {
      if (e.target && ['INPUT', 'TEXTAREA'].includes(e.target.tagName)) return;
      const key = e.key.toLowerCase();

      if (/^f[1-6]$/.test(key)) {
        e.preventDefault();
        const idx = Number(key.slice(1)) - 1;
        if (OVERLAY_MODES[idx]) {
          this.uiState.overlayMode = OVERLAY_MODES[idx].id;
          this.onOverlayChange(this.uiState.overlayMode);
        }
        return;
      }
      if (key === 'v') {
        const curIdx = OVERLAY_MODES.findIndex((m) => m.id === this.uiState.overlayMode);
        const next = OVERLAY_MODES[(curIdx + 1) % OVERLAY_MODES.length];
        this.uiState.overlayMode = next.id;
        this.onOverlayChange(next.id);
        return;
      }
      if (key === 't') {
        this.onToggleTrade();
        return;
      }
      if (key === 'o') {
        this.onToggleObjectives();
        return;
      }
      if (key === 'm') {
        this.onToggleMute();
        return;
      }

      if (e.code === 'Space') {
        e.preventDefault();
        this.spaceHeld = true;
        if (!this.isPanning) this.canvas.style.cursor = 'grab';
        return;
      }

      this.keys.add(key);

      if (key === 'escape') {
        if (this.onCloseModals()) return;
        this.uiState.activeTool = 'select';
        this.uiState.roadPreview = null;
        this.onToolChange('select');
      } else if (key === 'r') {
        this.uiState.activeTool = 'road';
        this.onToolChange('road');
      } else if (key === 'x' || key === 'delete') {
        this.uiState.activeTool = 'demolish';
        this.uiState.roadPreview = null;
        this.onToolChange('demolish');
      } else if (key === '1') {
        this.sim.paused = false;
        this.sim.speed = 1;
        this.onHudRefresh();
      } else if (key === '2') {
        this.sim.paused = false;
        this.sim.speed = 2;
        this.onHudRefresh();
      } else if (key === '3') {
        this.sim.paused = false;
        this.sim.speed = 3;
        this.onHudRefresh();
      } else if (key === 'p') {
        this.sim.paused = !this.sim.paused;
        this.onHudRefresh();
      } else if (key === 'home' || key === 'c') {
        this.centerCamera();
      } else if (key === '+' || key === '=') {
        this.zoomBy(1.18);
      } else if (key === '-' || key === '_') {
        this.zoomBy(1 / 1.18);
      }
    });

    window.addEventListener('keyup', (e) => {
      if (e.code === 'Space') {
        this.spaceHeld = false;
        if (!this.isPanning) this.canvas.style.cursor = '';
      }
      this.keys.delete(e.key.toLowerCase());
    });

    window.addEventListener('blur', () => {
      this.keys.clear();
      this.spaceHeld = false;
      this.isPanning = false;
      this.panButton = -1;
      this.isDraggingRoad = false;
      this.roadStartTile = null;
      this.uiState.roadPreview = null;
      this.isDraggingDemolish = false;
      this.isDraggingMinimap = false;
      this.uiState.hoverTile = null;
      this.canvas.style.cursor = '';
    });
  }

  tryDemolish(tile) {
    if (!isInBounds(this.sim, tile.gx, tile.gy)) return;
    const key = `${tile.gx},${tile.gy}`;
    if (key === this.lastDemolishKey) return;
    this.lastDemolishKey = key;

    const existing = this.sim.getBuildingAt(tile.gx, tile.gy);
    const res = this.sim.demolishTile(tile.gx, tile.gy);
    if (res.ok) {
      if (
        existing &&
        this.uiState.selection &&
        this.uiState.selection.kind === 'building' &&
        this.uiState.selection.id === existing.id
      ) {
        this.uiState.selection = null;
        this.onSelectionChange(null);
      }
      this.onHudRefresh();
    }
  }

  handleSelectClick(sx, sy, tile) {
    let bestWalker = null;
    let bestDist = 20;
    for (const w of this.sim.walkers) {
      const pos = entityPosToScreen(w.wx, w.wy, this.cam);
      const dist = Math.hypot(pos.sx - sx, pos.sy - 8 * this.cam.zoom - sy);
      if (dist < bestDist) {
        bestDist = dist;
        bestWalker = w;
      }
    }

    if (bestWalker) {
      this.uiState.selection = { kind: 'walker', id: bestWalker.id };
      this.onSelectionChange(this.uiState.selection);
      return;
    }

    const b = this.sim.getBuildingAt(tile.gx, tile.gy);
    if (b) {
      this.uiState.selection = { kind: 'building', id: b.id };
      this.onSelectionChange(this.uiState.selection);
      return;
    }

    this.uiState.selection = null;
    this.onSelectionChange(null);
  }

  update(dt) {
    const panSpeed = 540 / Math.max(0.35, this.cam.zoom);
    let vx = 0;
    let vy = 0;

    if (this.keys.has('w') || this.keys.has('z') || this.keys.has('arrowup')) vy -= 1;
    if (this.keys.has('s') || this.keys.has('arrowdown')) vy += 1;
    if (this.keys.has('a') || this.keys.has('q') || this.keys.has('arrowleft')) vx -= 1;
    if (this.keys.has('d') || this.keys.has('arrowright')) vx += 1;

    if (vx !== 0 || vy !== 0) {
      const len = Math.hypot(vx, vy);
      this.cam.x += (vx / len) * panSpeed * dt;
      this.cam.y += (vy / len) * panSpeed * dt;
      this.clampCamera();
    }
  }

  clampCamera() {
    const pad = 180;
    const minX = -(this.sim.height - 1) * HALF_W - pad;
    const maxX = (this.sim.width - 1) * HALF_W + pad;
    const minY = -pad;
    const maxY = (this.sim.width - 1 + (this.sim.height - 1)) * HALF_H + pad;
    this.cam.x = Math.max(minX, Math.min(maxX, this.cam.x));
    this.cam.y = Math.max(minY, Math.min(maxY, this.cam.y));
  }
}
