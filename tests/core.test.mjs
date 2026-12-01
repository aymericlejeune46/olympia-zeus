import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';

import { CAMERA_LIMITS, DEFAULT_SEED, GRID_SIZE, MAP_HEIGHT, MAP_WIDTH, TERRAIN } from '../src/data/constants.js';
import { generateMap } from '../src/engine/mapGen.js';
import { RNG } from '../src/engine/rng.js';
import { chooseNextPatrolStep, findRoadPath } from '../src/engine/pathfinding.js';
import { GameSimulation } from '../src/engine/simulation.js';
import { getVisibleTileBounds, gridToScreen, gridToWorld, screenToGrid } from '../src/render/iso.js';
import { buildRoadLPath, InputController } from '../src/ui/input.js';
import { buildBundle } from '../scripts/bundle.mjs';

function findValidSpot(sim, type, opts = {}) {
  const minX = opts.minX ?? 0;
  const maxX = opts.maxX ?? sim.width - 1;
  const minY = opts.minY ?? 0;
  const maxY = opts.maxY ?? sim.height - 1;
  for (let y = minY; y <= maxY; y++) {
    for (let x = minX; x <= maxX; x++) {
      if (sim.canPlaceBuilding(type, x, y).ok) {
        return { gx: x, gy: y };
      }
    }
  }
  return null;
}

function createMockCtx() {
  const noop = () => {};
  return {
    save: noop,
    restore: noop,
    clip: noop,
    setTransform: noop,
    fillRect: noop,
    strokeRect: noop,
    beginPath: noop,
    closePath: noop,
    moveTo: noop,
    lineTo: noop,
    quadraticCurveTo: noop,
    arc: noop,
    ellipse: noop,
    fill: noop,
    stroke: noop,
    setLineDash: noop,
    fillText: noop,
    strokeText: noop,
    measureText: (txt) => ({ width: String(txt).length * 7 }),
    createLinearGradient: () => ({ addColorStop: noop }),
  };
}

test('1. Déterminisme de generateMap(seed) et présence des biomes requis', () => {
  const mapA = generateMap(DEFAULT_SEED);
  const mapB = generateMap(DEFAULT_SEED);

  assert.equal(mapA.width, GRID_SIZE);
  assert.equal(mapA.height, GRID_SIZE);
  assert.deepEqual(mapA, mapB, 'Deux générations avec la même graine doivent être strictement identiques');

  const counts = {};
  for (const t of mapA.tiles) {
    counts[t.terrain] = (counts[t.terrain] || 0) + 1;
  }

  assert.ok((counts[TERRAIN.WATER] || 0) > 20, 'La carte doit contenir la Mer Égée (WATER)');
  assert.ok((counts[TERRAIN.FERTILE] || 0) >= 35, 'La carte doit contenir une vallée fertile suffisante');
  assert.ok(
    (counts[TERRAIN.ROCK] || 0) + (counts[TERRAIN.MARBLE] || 0) > 15,
    'La carte doit contenir des collines de roche et marbre'
  );
  assert.ok((counts[TERRAIN.TREES] || 0) > 5, 'La carte doit contenir des bosquets méditerranéens');

  // Route royale connectée à entryTile
  assert.ok(
    mapA.initialRoads.some((r) => r.gx === mapA.entryTile.gx && r.gy === mapA.entryTile.gy),
    'La route royale doit inclure entryTile'
  );
  assert.ok(mapA.initialRoads.length >= 6, 'La route royale doit avoir au moins 6 tuiles pré-construites');
});

test('2. Aller-retour isométrique exact screenToGrid(gridToScreen(gx, gy, cam), cam)', () => {
  const cameras = [
    { x: 0, y: 0, zoom: 1.0, viewW: 1280, viewH: 720 },
    { x: 245, y: 410, zoom: 0.6, viewW: 1024, viewH: 768 },
    { x: -180, y: 520, zoom: 1.75, viewW: 1440, viewH: 900 },
  ];

  const sampleCoords = [
    [0, 0],
    [0, GRID_SIZE - 1],
    [GRID_SIZE - 1, 0],
    [GRID_SIZE - 1, GRID_SIZE - 1],
    [17, 17],
    [10, 15],
    [5, 22],
    [29, 8],
  ];

  for (const cam of cameras) {
    for (const [gx, gy] of sampleCoords) {
      const screen = gridToScreen(gx, gy, cam);
      const back = screenToGrid(screen.sx, screen.sy, cam);
      assert.deepEqual(
        back,
        { gx, gy },
        `Échec aller-retour pour (${gx},${gy}) avec zoom=${cam.zoom}`
      );
    }
  }
});

test('3. Règles de placement, trésorerie et protection de la route royale', () => {
  const sim = new GameSimulation({ seed: DEFAULT_SEED });
  const ey = sim.entryTile.gy;

  // Trouver une tuile WATER, une GRASS dégagée, et une zone 3x3 FERTILE
  const waterTile = sim.tiles.find((t) => t.terrain === TERRAIN.WATER);
  assert.ok(waterTile);
  assert.equal(sim.canPlaceBuilding('common_house', waterTile.gx, waterTile.gy).ok, false);
  assert.equal(sim.canPlaceBuilding('common_house', -1, 5).ok, false);
  assert.equal(sim.canPlaceBuilding('common_house', GRID_SIZE, 5).ok, false);

  // Roadblock refusé hors route, accepté sur route royale
  assert.equal(sim.canPlaceBuilding('roadblock', 10, ey - 4).ok, false);
  assert.equal(sim.canPlaceBuilding('roadblock', 10, ey - 4).reason, 'Route requise');
  assert.equal(sim.placeBuilding('roadblock', 3, ey).ok, true);

  // Ferme de blé refusée sur GRASS pur, acceptée sur vallée FERTILE
  assert.equal(sim.canPlaceBuilding('wheat_farm', 8, ey - 3).ok, false);
  assert.equal(sim.canPlaceBuilding('wheat_farm', 8, ey - 3).reason, 'Terrain fertile requis');

  const fertileSpot = findValidSpot(sim, 'wheat_farm');
  assert.ok(fertileSpot, 'Un emplacement valide de ferme de blé doit exister sur la carte');

  const beforeDr = sim.drachmae;
  const farmRes = sim.placeBuilding('wheat_farm', fertileSpot.gx, fertileSpot.gy);
  assert.equal(farmRes.ok, true);
  assert.equal(sim.drachmae, beforeDr - 40);

  // Refus si trésorerie insuffisante
  sim.drachmae = 5;
  const poorRes = sim.placeBuilding('fountain', 10, ey - 2);
  assert.equal(poorRes.ok, false);
  assert.equal(poorRes.reason, 'Drachmes insuffisantes');

  // Protection de entryTile contre la démolition
  const demEntry = sim.demolishTile(sim.entryTile.gx, sim.entryTile.gy);
  assert.equal(demEntry.ok, false);
  assert.equal(sim.roads[sim.idx(sim.entryTile.gx, sim.entryTile.gy)], 1);

  // Vérification tracé route en L
  const lPath = buildRoadLPath({ gx: 5, gy: ey }, { gx: 8, gy: ey + 2 });
  assert.equal(lPath.length, 6);
  assert.deepEqual(lPath[0], { gx: 5, gy: ey });
  assert.deepEqual(lPath[lPath.length - 1], { gx: 8, gy: ey + 2 });
});

test('4. Pathfinding & Barrages routiers (patrouilleurs bloqués vs dirigés traversants)', () => {
  const sim = new GameSimulation({ seed: DEFAULT_SEED });
  const ey = sim.entryTile.gy;
  // Route continue jusqu'à (24,ey)
  sim.placeRoadLine(buildRoadLPath({ gx: 8, gy: ey }, { gx: 24, gy: ey }));
  // Barrage routier en (18, ey)
  assert.equal(sim.placeBuilding('roadblock', 18, ey).ok, true);

  // Un patrouilleur arrivant en (17,ey) depuis (16,ey) ne doit JAMAIS entrer en (18,ey)
  const rng = new RNG(99);
  for (let i = 0; i < 20; i++) {
    const next = chooseNextPatrolStep(sim, { gx: 17, gy: ey }, { gx: 16, gy: ey }, rng);
    assert.deepEqual(next, { gx: 16, gy: ey }, 'Le patrouilleur doit faire demi-tour devant un barrage');
  }

  // Un promeneur dirigé (ignoreRoadblocks: true) traverse le barrage jusqu'en (24,ey)
  const path = findRoadPath(sim, { gx: 0, gy: ey }, { gx: 24, gy: ey }, { ignoreRoadblocks: true });
  assert.ok(path, 'Un promeneur dirigé doit trouver un chemin à travers le barrage');
  assert.equal(path[path.length - 1].gx, 24);
  assert.equal(path[path.length - 1].gy, ey);
  assert.ok(path.some((p) => p.gx === 18 && p.gy === ey), 'Le chemin dirigé traverse bien le roadblock');
});

test('5. Simulation end-to-end : immigration, blé -> grenier -> agora, Maison Niv.4, impôts & maintenance', () => {
  const sim = new GameSimulation({ seed: DEFAULT_SEED });
  const ey = sim.entryTile.gy;

  // Trouver un emplacement de ferme de blé sur la vallée fertile au sud de la plaine
  const farmPos = findValidSpot(sim, 'wheat_farm', { minX: 12, maxX: 65, minY: ey + 5, maxY: ey + 45 });
  assert.ok(farmPos, 'Emplacement fertile introuvable pour la ferme');

  // Construire une artère routière connectée à la route royale et descendant à la ferme
  const branchX = farmPos.gx + 2;
  const roadCells = [
    ...buildRoadLPath({ gx: 8, gy: ey }, { gx: Math.max(18, branchX), gy: ey }),
    ...buildRoadLPath({ gx: branchX, gy: ey }, { gx: branchX, gy: farmPos.gy - 1 }),
  ];
  sim.placeRoadLine(roadCells);
  sim.placeBuilding('roadblock', 5, ey);
  sim.placeBuilding('roadblock', 16, ey);
  sim.placeBuilding('roadblock', branchX, ey + 1);

  // Quartier d'habitations autour de y = ey (maisons au nord ey-2, services au sud ey+1)
  const h1 = sim.placeBuilding('common_house', 6, ey - 2);
  const h2 = sim.placeBuilding('common_house', 8, ey - 2);
  const h3 = sim.placeBuilding('common_house', 10, ey - 2);
  assert.equal(h1.ok, true);
  assert.equal(h2.ok, true);
  assert.equal(h3.ok, true);

  // Statues & jardins juste à côté pour garantir attrait >= 6
  assert.equal(sim.placeBuilding('statue', 6, ey - 4).ok, true);
  assert.equal(sim.placeBuilding('statue', 8, ey - 4).ok, true);
  assert.equal(sim.placeBuilding('garden', 10, ey - 3).ok, true);

  // Services le long de la même route
  assert.equal(sim.placeBuilding('fountain', 12, ey - 2).ok, true);
  assert.equal(sim.placeBuilding('maintenance_office', 14, ey - 2).ok, true);
  assert.equal(sim.placeBuilding('agora_food', 6, ey + 1).ok, true);
  assert.equal(sim.placeBuilding('tax_office', 8, ey + 1).ok, true);

  // Ferme de blé & Grenier connectés
  assert.equal(sim.placeBuilding('wheat_farm', farmPos.gx, farmPos.gy).ok, true);
  const granaryRes = sim.placeBuilding('granary', 10, ey + 1);
  assert.equal(granaryRes.ok, true, `Placement du grenier échoué: ${granaryRes.reason}`);

  // Avancer la simulation par pas fixes dt = 0.25 sur 180 secondes simulées
  for (let i = 0; i < 720; i++) {
    sim.step(0.25);
  }

  assert.ok(sim.stats.population > 0, 'La population doit avoir grandi grâce aux immigrants');
  assert.ok(sim.stats.totalWheatProduced > 0, 'La ferme doit avoir produit du blé');
  assert.ok(sim.stats.totalWheatDelivered > 0, 'Du blé doit avoir été livré au Grenier');
  assert.ok(sim.stats.totalWheatDistributed > 0, 'L’Agora doit avoir distribué du blé aux maisons');

  const houses = sim.buildings.filter((b) => b.type === 'common_house');
  const maxLevel = Math.max(...houses.map((h) => h.level));
  assert.equal(
    maxLevel,
    4,
    `Au moins une maison doit atteindre le niveau 4 (Résidence crétoise), max atteint: ${maxLevel}`
  );

  assert.ok(sim.totalTaxesCollected > 0, 'Des impôts en Drachmes doivent avoir été collectés');

  const coveredBuildings = sim.buildings.filter((b) => b.gy <= ey + 1 && b.type !== 'wheat_farm');
  for (const b of coveredBuildings) {
    assert.equal(b.ruined, false, `Le bâtiment ${b.type} ne doit pas s’être effondré`);
    assert.ok(b.damage < 100, `L’usure de ${b.type} doit rester maîtrisée (<100)`);
  }
});

test('6. Résilience à la démolition de route sous des promeneurs actifs', () => {
  const sim = new GameSimulation({ seed: DEFAULT_SEED });
  const ey = sim.entryTile.gy;
  sim.placeRoadLine(buildRoadLPath({ gx: 8, gy: ey }, { gx: 14, gy: ey }));
  sim.placeBuilding('common_house', 6, ey - 2);
  sim.placeBuilding('fountain', 8, ey - 2);

  // Faire apparaître des promeneurs actifs
  for (let i = 0; i < 60; i++) {
    sim.step(0.25);
  }
  assert.ok(sim.walkers.length > 0, 'Au moins un promeneur actif doit circuler');

  // Démolir les routes sous les promeneurs actifs
  for (const w of [...sim.walkers]) {
    if (!(w.gx === sim.entryTile.gx && w.gy === sim.entryTile.gy)) {
      sim.demolishTile(w.gx, w.gy);
    }
  }

  // Avancer 20s sans aucune exception ni NaN
  for (let i = 0; i < 80; i++) {
    sim.step(0.25);
    for (const w of sim.walkers) {
      assert.ok(Number.isFinite(w.wx) && Number.isFinite(w.wy), 'Coordonnées promeneur doivent rester finies');
      assert.ok(!Number.isNaN(w.wx) && !Number.isNaN(w.wy), 'Aucune coordonnée NaN tolérée');
    }
  }
});

test('7. Validation du bundle autonome dist/olympia-zeus.html', () => {
  const result = buildBundle();
  const htmlPath = path.resolve(result.outHtmlPath);
  assert.ok(fs.existsSync(htmlPath), 'dist/olympia-zeus.html doit exister');

  const html = fs.readFileSync(htmlPath, 'utf8');
  assert.equal(/<script\s+[^>]*src=/i.test(html), false, 'Aucun <script src> externe autorisé');
  assert.equal(/<link\s+[^>]*href=/i.test(html), false, 'Aucun <link href> externe autorisé');
  assert.equal(/https?:\/\//i.test(html), false, 'Aucune URL externe http(s):// autorisée');

  const scriptMatch = html.match(/<script>([\s\S]*?)<\/script>/);
  assert.ok(scriptMatch, 'Le fichier HTML doit contenir un bloc <script> inliné');
  assert.equal(
    /^\s*(import|export)\s+/m.test(scriptMatch[1]),
    false,
    'Aucun import/export résiduel autorisé dans le script bundlé'
  );
  assert.doesNotThrow(() => {
    new vm.Script(scriptMatch[1], { filename: 'olympia-zeus.html.js' });
  }, 'Le script bundlé doit compiler sans erreur de syntaxe');
});

test('8. Rendu headless complet sans exception (terrains, bâtiments Niv.0-4, ruines, 7 promeneurs, overlays)', async () => {
  const { GameRenderer } = await import('../src/render/renderer.js');
  const { WALKERS } = await import('../src/data/walkers.js');

  const noop = () => {};
  const mockCtx = {
    save: noop,
    restore: noop,
    setTransform: noop,
    fillRect: noop,
    strokeRect: noop,
    beginPath: noop,
    closePath: noop,
    moveTo: noop,
    lineTo: noop,
    quadraticCurveTo: noop,
    arc: noop,
    ellipse: noop,
    fill: noop,
    stroke: noop,
    setLineDash: noop,
    fillText: noop,
    strokeText: noop,
    measureText: (txt) => ({ width: String(txt).length * 7 }),
    createLinearGradient: () => ({ addColorStop: noop }),
  };

  const mockCanvas = {
    width: 1280,
    height: 720,
    getBoundingClientRect: () => ({ width: 1280, height: 720 }),
    getContext: () => mockCtx,
  };

  const sim = new GameSimulation({ seed: DEFAULT_SEED });
  sim.placeRoadLine(buildRoadLPath({ gx: 5, gy: 14 }, { gx: 15, gy: 14 }));
  sim.placeBuilding('roadblock', 7, 14);
  for (let lvl = 0; lvl <= 4; lvl++) {
    const res = sim.placeBuilding('common_house', 6 + lvl * 2, 11);
    if (res.ok && res.building) {
      res.building.level = lvl;
      res.building.inhabitants = lvl * 6;
    }
  }
  sim.placeBuilding('fountain', 6, 15);
  sim.placeBuilding('maintenance_office', 8, 15);
  sim.placeBuilding('tax_office', 10, 15);
  sim.placeBuilding('agora_food', 12, 15);
  sim.placeBuilding('garden', 14, 15);
  sim.placeBuilding('statue', 15, 15);

  const ruinedHouse = sim.placeBuilding('common_house', 4, 15);
  if (ruinedHouse.ok && ruinedHouse.building) ruinedHouse.building.ruined = true;

  // Injecter un exemplaire de chacun des 7 types de promeneurs
  let wid = 100;
  for (const wType of Object.keys(WALKERS)) {
    sim.walkers.push({
      id: wid++,
      type: wType,
      mode: WALKERS[wType].mode,
      state: 'patrol',
      gx: 6,
      gy: 14,
      wx: 6.5,
      wy: 14.5,
      cargo: 4,
      facing: 1,
    });
  }
  sim.addFloatingText(7, 13, '+18 Dr', '#b57c18');

  const renderer = new GameRenderer(mockCanvas);
  renderer.width = 1280;
  renderer.height = 720;
  const cam = { x: 0, y: 450, zoom: 1.0, viewW: 1280, viewH: 720 };

  const overlayStates = [
    { activeTool: 'select', hoverTile: { gx: 6, gy: 14 }, selection: { kind: 'walker', id: 100 } },
    { activeTool: 'statue', hoverTile: { gx: 10, gy: 10 }, selection: null },
    { activeTool: 'road', hoverTile: { gx: 10, gy: 14 }, roadPreview: [{ gx: 8, gy: 14 }, { gx: 9, gy: 14 }] },
    { activeTool: 'demolish', hoverTile: { gx: 0, gy: 14 }, selection: null },
  ];

  for (const uiState of overlayStates) {
    assert.doesNotThrow(() => renderer.render(sim, cam, uiState, 3.5));
  }
});

test('9. Correction B2 (bâtiment sans route -> 0 ouvrier) & B4 (pas de téléportation si route coupée)', () => {
  const sim = new GameSimulation({ seed: DEFAULT_SEED });
  const ey = sim.entryTile.gy;
  sim.placeRoadLine(buildRoadLPath({ gx: 8, gy: ey }, { gx: 16, gy: ey }));

  // Maison avec habitants pour fournir de la main-d'œuvre
  const h = sim.placeBuilding('common_house', 6, ey - 2).building;
  h.level = 3;
  h.inhabitants = 24;

  // Bâtiment posé LOIN de toute route
  const isolated = sim.placeBuilding('fountain', 10, ey - 8).building;
  sim.updateWorkforce();
  assert.equal(isolated.hasRoadAccess, false, 'Le bâtiment isolé doit avoir hasRoadAccess === false');
  assert.equal(isolated.workersAssigned, 0, 'Un bâtiment sans route ne doit recevoir aucun ouvrier');
  assert.equal(isolated.efficiency, 0);

  // Test B4 : pas de téléportation quand la route de retour d'une agora_buyer est détruite
  const granary = sim.placeBuilding('granary', 12, ey + 1).building;
  granary.stocks.wheat = 16;
  granary.stock = 16;
  const agora = sim.placeBuilding('agora_food', 6, ey + 1).building;
  sim.updateWorkforce();

  // Faire partir l'acheteuse jusqu'à ce qu'elle soit en route vers le grenier
  let buyer = null;
  for (let i = 0; i < 40; i++) {
    sim.step(0.25);
    buyer = sim.walkers.find((w) => w.type === 'agora_buyer');
    if (buyer && buyer.gx >= 11) break;
  }
  assert.ok(buyer, 'Une acheteuse d’Agora doit être partie chercher du blé');

  // Couper la route entre l'Agora (x=6..7) et le Grenier (x=12..14)
  sim.demolishTile(9, ey);
  const stockBefore = agora.stock;
  for (let i = 0; i < 60; i++) {
    sim.step(0.25);
  }
  assert.equal(
    agora.stock,
    stockBefore,
    'Le stock ne doit PAS être téléporté dans l’Agora si la route de retour est coupée'
  );
});

test('10. Chaînes artisanales (Bergerie, Pressoir, Carrière de marbre) & Entrepôt multi-ressources', async () => {
  const { getStorehouseTotal } = await import('../src/engine/simulation.js');
  const sim = new GameSimulation({ seed: DEFAULT_SEED });
  const ey = sim.entryTile.gy;
  sim.drachmae = 6000;

  // Carrière de marbre refusée sur herbe pure
  const badQuarry = sim.canPlaceBuilding('marble_quarry', 8, ey - 3);
  assert.equal(badQuarry.ok, false);
  assert.equal(badQuarry.reason, 'Gisement de marbre ou roche requis');

  // Trouver un emplacement valide sur le flanc SUD du massif rocheux Nord-Ouest (relié en herbe vers la plaine)
  let quarryPos = null;
  for (let y = 26; y >= 4; y--) {
    for (let x = 16; x <= 30; x++) {
      if (sim.canPlaceBuilding('marble_quarry', x, y).ok) {
        quarryPos = { gx: x, gy: y };
        break;
      }
    }
    if (quarryPos) break;
  }
  assert.ok(quarryPos, 'Un emplacement valide de Carrière de marbre doit exister dans les collines');

  // Route principale vers la zone industrielle et la carrière
  sim.placeRoadLine(buildRoadLPath({ gx: 8, gy: ey }, { gx: quarryPos.gx, gy: ey }));
  sim.placeRoadLine(buildRoadLPath({ gx: quarryPos.gx, gy: ey }, { gx: quarryPos.gx, gy: quarryPos.gy + 3 }));

  // Population de main-d'œuvre
  const h1 = sim.placeBuilding('common_house', 6, ey - 2).building;
  const h2 = sim.placeBuilding('common_house', 8, ey - 2).building;
  h1.level = 4; h1.inhabitants = 38; h1.water = 100; h1.food = 100;
  h2.level = 4; h2.inhabitants = 38; h2.water = 100; h2.food = 100;
  sim.placeBuilding('fountain', 10, ey - 2);
  sim.placeBuilding('maintenance_office', 12, ey - 2);

  // Industrie + Entrepôt reliés par la route
  assert.equal(sim.placeBuilding('sheep_farm', 6, ey + 1).ok, true);
  assert.equal(sim.placeBuilding('olive_press', 9, ey + 1).ok, true);
  const storeRes = sim.placeBuilding('storehouse', 12, ey + 1);
  assert.equal(storeRes.ok, true);
  const quarryRes = sim.placeBuilding('marble_quarry', quarryPos.gx, quarryPos.gy);
  assert.equal(quarryRes.ok, true);

  for (let i = 0; i < 640; i++) {
    sim.step(0.25);
  }

  const store = storeRes.building;
  assert.ok(store.stocks.wool > 0, 'De la laine doit être stockée dans l’Entrepôt');
  assert.ok(store.stocks.olive_oil > 0, 'De l’huile d’olive doit être stockée dans l’Entrepôt');
  assert.ok(store.stocks.marble > 0, 'Du marbre doit être stocké dans l’Entrepôt');
  assert.ok(
    getStorehouseTotal(store) <= 40,
    'La capacité totale de l’Entrepôt ne doit jamais dépasser 40'
  );
});

test('11. Culture, Santé & Évolution jusqu’à la Villa de l’Olympe (Niveau 6)', async () => {
  const { countActiveDisciplines } = await import('../src/engine/simulation.js');
  const sim = new GameSimulation({ seed: DEFAULT_SEED });
  const ey = sim.entryTile.gy;
  sim.drachmae = 8000;

  // Emplacement ferme de blé fertile (x >= 21 pour que la bretelle ne croise pas l'entrepôt/bergerie)
  const farmPos = findValidSpot(sim, 'wheat_farm', { minX: 21, maxX: 70, minY: ey + 5, maxY: ey + 45 });
  assert.ok(farmPos);

  // Artère principale + bretelle fertile + barrage de quartier (classique Zeus : garde les patrouilleurs en ville)
  const branchX = farmPos.gx + 2;
  sim.placeRoadLine(buildRoadLPath({ gx: 8, gy: ey }, { gx: Math.max(22, branchX), gy: ey }));
  sim.placeRoadLine(buildRoadLPath({ gx: branchX, gy: ey }, { gx: branchX, gy: farmPos.gy - 1 }));
  sim.placeBuilding('roadblock', 24, ey);

  // 3 maisons côte à côte côté Nord + parc de Statues/Théâtre pour attrait >= 13
  const h1 = sim.placeBuilding('common_house', 6, ey - 2).building;
  const h2 = sim.placeBuilding('common_house', 8, ey - 2).building;
  const h3 = sim.placeBuilding('common_house', 10, ey - 2).building;
  assert.ok(h1 && h2 && h3);

  assert.equal(sim.placeBuilding('statue', 6, ey - 4).ok, true);
  assert.equal(sim.placeBuilding('statue', 8, ey - 4).ok, true);
  assert.equal(sim.placeBuilding('statue', 10, ey - 4).ok, true);

  // Services essentiels + Santé + Culture le long de la route
  assert.equal(sim.placeBuilding('fountain', 12, ey - 2).ok, true);
  assert.equal(sim.placeBuilding('maintenance_office', 14, ey - 2).ok, true);
  assert.equal(sim.placeBuilding('infirmary', 16, ey - 2).ok, true);
  assert.equal(sim.placeBuilding('college', 18, ey - 3).ok, true);
  assert.equal(sim.placeBuilding('theater', 3, ey + 1).ok, true);

  // Agoras (Blé, Laine, Huile)
  assert.equal(sim.placeBuilding('agora_food', 6, ey + 1).ok, true);
  assert.equal(sim.placeBuilding('agora_wool', 8, ey + 1).ok, true);
  assert.equal(sim.placeBuilding('agora_oil', 10, ey + 1).ok, true);

  // Stockage & Production (Grenier, Entrepôt, Ferme blé, Bergerie, Pressoir)
  assert.equal(sim.placeBuilding('granary', 12, ey + 1).ok, true);
  assert.equal(sim.placeBuilding('storehouse', 16, ey + 1).ok, true);
  assert.equal(sim.placeBuilding('wheat_farm', farmPos.gx, farmPos.gy).ok, true);
  assert.equal(sim.placeBuilding('sheep_farm', 19, ey + 1).ok, true);
  const oliveRes = sim.placeBuilding('olive_press', 21, ey - 3);
  assert.equal(oliveRes.ok, true, `Placement Pressoir échoué: ${oliveRes.reason}`);
  assert.equal(oliveRes.building.hasRoadAccess, true, 'Le Pressoir doit toucher la route principale');

  let reachedLevel5 = false;
  let reachedLevel6 = false;
  for (let i = 0; i < 1400; i++) {
    sim.step(0.25);
    const maxL = Math.max(h1.level, h2.level, h3.level);
    if (maxL >= 5) reachedLevel5 = true;
    if (maxL >= 6) {
      reachedLevel6 = true;
      if ([h1, h2, h3].some((h) => h.level === 6 && h.inhabitants > 52)) break;
    }
  }

  assert.equal(reachedLevel5, true, 'Au moins une maison doit atteindre le Niveau 5 (Demeure athénienne)');
  assert.equal(reachedLevel6, true, 'Au moins une maison doit atteindre le Niveau 6 (Villa de l’Olympe)');

  const villa = [h1, h2, h3].find((h) => h.level === 6 && h.inhabitants > 52);
  assert.ok(villa, 'Une Villa de l’Olympe (Niv. 6) avec plus de 52 habitants doit exister');
  assert.ok(villa.hygiene > 0, 'Hygiène > 0 requise');
  assert.ok(villa.culture >= 50, 'Culture >= 50 requise');
  assert.ok(countActiveDisciplines(villa) >= 2, 'Au moins 2 disciplines culturelles actives requises');
  assert.ok(villa.inhabitants > 52, `Population attendue > 52 pour la Villa, actuel: ${villa.inhabitants}`);
});

test('12. Correction B1 (localToScreen borné), Rendu Headless des 6 Overlays & Minimap interactive', async () => {
  const { GameRenderer, sortIsometricItems } = await import('../src/render/renderer.js');
  const { MinimapRenderer, gridToMinimap, minimapToWorld } = await import('../src/render/minimap.js');
  const { localToScreen } = await import('../src/render/sprites.js');
  const { getFootprintDiamond } = await import('../src/render/iso.js');
  const { OVERLAY_MODES } = await import('../src/data/constants.js');
  const { WALKERS } = await import('../src/data/walkers.js');

  const sim = new GameSimulation({ seed: DEFAULT_SEED });
  const ey = sim.entryTile.gy;
  const focusW = gridToWorld(12, ey);
  const cam = { x: focusW.wx, y: focusW.wy, zoom: 1.0, viewW: 1280, viewH: 720 };

  // Vérification B1 : localToScreen(b, lx, ly, cam) pour (0..w, 0..h) reste strictement dans le losange du bâtiment
  const sampleB = { gx: 10, gy: ey - 2, w: 2, h: 2 };
  const diam = getFootprintDiamond(sampleB.gx, sampleB.gy, sampleB.w, sampleB.h, cam);
  const innerPt = localToScreen(sampleB, 1.0, 1.0, cam);
  assert.ok(innerPt.sx >= diam.left.sx && innerPt.sx <= diam.right.sx);
  assert.ok(innerPt.sy >= diam.top.sy && innerPt.sy <= diam.bottom.sy);
  const cornerNW = localToScreen(sampleB, 0, 0, cam);
  assert.deepEqual(cornerNW, diam.top, 'localToScreen(0,0) doit coïncider exactement avec le coin Nord du losange');

  // Vérification B7 : sortIsometricItems place un bâtiment arrière avant un promeneur devant lui
  const sorted = sortIsometricItems([
    { id: 'walkerFront', minX: 10.4, maxX: 10.6, minY: 13.4, maxY: 13.6, centerSum: 24, isoSpanCenter: -3, isoSpanHalf: 0.45 },
    { id: 'bldg3x3', minX: 10, maxX: 13, minY: 10, maxY: 13, centerSum: 23, isoSpanCenter: 0, isoSpanHalf: 3 },
  ]);
  assert.equal(sorted[0].id, 'bldg3x3');
  assert.equal(sorted[1].id, 'walkerFront');

  const mockCtx = createMockCtx();
  const mockCanvas = {
    width: 1280,
    height: 720,
    getBoundingClientRect: () => ({ width: 1280, height: 720 }),
    getContext: () => mockCtx,
  };
  const mockMiniCanvas = { width: 210, height: 210, getContext: () => mockCtx };

  sim.drachmae = 9000;
  sim.placeRoadLine(buildRoadLPath({ gx: 8, gy: ey }, { gx: 22, gy: ey }));

  // Placer tous les bâtiments + maisons Niv. 5 et 6
  const h5 = sim.placeBuilding('common_house', 6, ey - 2).building;
  h5.level = 5; h5.inhabitants = 48;
  const h6 = sim.placeBuilding('common_house', 8, ey - 2).building;
  h6.level = 6; h6.inhabitants = 64; h6.culture = 80; h6.cultureTimers.philosophy = 60; h6.cultureTimers.drama = 60;

  sim.placeBuilding('infirmary', 10, ey - 2);
  sim.placeBuilding('gymnasium', 12, ey - 2);
  sim.placeBuilding('college', 14, ey - 3);
  sim.placeBuilding('theater', 17, ey - 3);
  sim.placeBuilding('agora_wool', 6, ey + 1);
  sim.placeBuilding('agora_oil', 8, ey + 1);
  sim.placeBuilding('sheep_farm', 10, ey + 1);
  sim.placeBuilding('olive_press', 13, ey + 1);
  const st = sim.placeBuilding('storehouse', 16, ey + 1).building;
  st.stocks = { wool: 8, olive_oil: 6, marble: 10 };

  let wid = 300;
  for (const wType of Object.keys(WALKERS)) {
    sim.walkers.push({
      id: wid++,
      type: wType,
      mode: WALKERS[wType].mode,
      state: 'patrol',
      gx: 8,
      gy: ey,
      wx: 8.5,
      wy: ey + 0.5,
      cargo: 4,
      resource: 'marble',
      facing: 1,
    });
  }

  const renderer = new GameRenderer(mockCanvas);
  renderer.width = 1280;
  renderer.height = 720;

  for (const mode of OVERLAY_MODES) {
    assert.doesNotThrow(
      () =>
        renderer.render(
          sim,
          cam,
          { activeTool: 'select', overlayMode: mode.id, hoverTile: { gx: 8, gy: ey - 2 }, selection: null },
          5.2
        ),
      `Rendu headless échoué en mode overlay ${mode.id}`
    );
  }

  // Minimap : rendu + aller-retour coordonnées
  const minimap = new MinimapRenderer(mockMiniCanvas);
  assert.doesNotThrow(() => minimap.render(sim, cam));
  const pt = gridToMinimap(35, 42, sim, 210, 210);
  const world = minimapToWorld(pt.mx, pt.my, sim, 210, 210);
  assert.ok(Number.isFinite(world.wx) && Number.isFinite(world.wy));
});

test('13. Plafond de dette (-500 Dr), Alerte trésorerie & Régression de maison sans NaN', async () => {
  const { DEBT_FLOOR, HOUSE_TIERS } = await import('../src/data/constants.js');
  const sim = new GameSimulation({ seed: DEFAULT_SEED });
  const ey = sim.entryTile.gy;
  sim.placeRoadLine(buildRoadLPath({ gx: 8, gy: ey }, { gx: 16, gy: ey }));

  // Maison niveau 4 bien peuplée, puis coupée de ses services
  const h = sim.placeBuilding('common_house', 6, ey - 2).building;
  h.level = 4;
  h.inhabitants = 34;
  h.water = 0;
  h.food = 0;

  // Bâtiments salariés pour provoquer des salaires mensuels
  sim.placeBuilding('fountain', 8, ey + 1);
  sim.placeBuilding('maintenance_office', 10, ey + 1);
  sim.placeBuilding('college', 12, ey - 3);
  sim.drachmae = 20;

  const popBefore = h.inhabitants;
  for (let i = 0; i < 400; i++) {
    sim.step(0.25);
  }

  assert.ok(sim.drachmae >= DEBT_FLOOR, `La trésorerie ne doit pas descendre sous ${DEBT_FLOOR}`);
  assert.ok(
    sim.notifications.some((n) => n.level === 'danger' && /Trésorerie|Réserves/.test(n.text)),
    'Une alerte de trésorerie doit être émise'
  );
  assert.ok(h.level < 4, 'Une maison privée d’eau et de blé doit régresser');
  assert.ok(
    h.inhabitants <= HOUSE_TIERS[h.level].maxPop,
    'La population après régression ne doit jamais dépasser maxPop du niveau actuel'
  );
  assert.ok(h.inhabitants <= popBefore, 'Une maison en régression ne doit pas gagner d’habitants');
  assert.ok(!Number.isNaN(h.inhabitants) && !Number.isNaN(sim.drachmae));
});

test('14. Correction C1 (Laine >= Niv.3, Huile >= Niv.4) & C3 (sortIsometricItems 4×4)', async () => {
  const { sortIsometricItems } = await import('../src/render/renderer.js');
  const sim = new GameSimulation({ seed: DEFAULT_SEED });
  const ey = sim.entryTile.gy;
  sim.placeRoadLine(buildRoadLPath({ gx: 8, gy: ey }, { gx: 16, gy: ey }));

  // Tente Niv.1, Cabane Niv.2, Maison Niv.3
  const h1 = sim.placeBuilding('common_house', 6, ey - 2).building;
  h1.level = 1; h1.inhabitants = 8;
  const h2 = sim.placeBuilding('common_house', 8, ey - 2).building;
  h2.level = 2; h2.inhabitants = 16; h2.water = 80;
  const h3 = sim.placeBuilding('common_house', 10, ey - 2).building;
  h3.level = 3; h3.inhabitants = 24; h3.water = 80; h3.food = 80;

  // Marchande de laine patrouillant directement devant les 3 maisons
  const woolWalker = sim.spawnPatrolWalker('wool_lady', { gx: 7, gy: ey }, null, 6, 'wool');
  sim.applyPatrolEffectAt(woolWalker, 6, ey);
  sim.applyPatrolEffectAt(woolWalker, 8, ey);
  sim.applyPatrolEffectAt(woolWalker, 10, ey);

  assert.equal(h1.wool, 0, 'C1 : Une Tente Niv. 1 ne doit pas consommer de laine');
  assert.equal(h2.wool, 0, 'C1 : Une Cabane Niv. 2 ne doit pas consommer de laine');
  assert.ok(h3.wool > 0, 'C1 : Une Maison Niv. 3 doit bien recevoir de la laine');

  // Marchande d'huile patrouillant devant la Maison Niv. 3 (refusé) puis Niv. 4 (accepté)
  const oilWalker = sim.spawnPatrolWalker('oil_lady', { gx: 10, gy: ey }, null, 6, 'olive_oil');
  sim.applyPatrolEffectAt(oilWalker, 10, ey);
  assert.equal(h3.oil, 0, 'C1 : Une Maison Niv. 3 ne doit pas consommer d’huile d’olive');

  h3.level = 4;
  sim.applyPatrolEffectAt(oilWalker, 10, ey);
  assert.ok(h3.oil > 0, 'C1 : Une Résidence Niv. 4 doit bien recevoir de l’huile d’olive');

  // C3 : Tri topologique exact avec un Sanctuaire 4×4 entouré de bâtiments 3×3 et d'un promeneur devant
  const sorted = sortIsometricItems([
    { id: 'front3x3', minX: 10, maxX: 13, minY: 14, maxY: 17, centerSum: 27, isoSpanCenter: -4, isoSpanHalf: 3 },
    { id: 'sanct4x4', minX: 10, maxX: 14, minY: 10, maxY: 14, centerSum: 24, isoSpanCenter: 0, isoSpanHalf: 4 },
    { id: 'back3x3', minX: 10, maxX: 13, minY: 7, maxY: 10, centerSum: 20, isoSpanCenter: 3, isoSpanHalf: 3 },
    { id: 'walkerInFront', minX: 11.4, maxX: 11.6, minY: 14.1, maxY: 14.3, centerSum: 25.7, isoSpanCenter: -2.7, isoSpanHalf: 0.45 },
  ]);
  const order = sorted.map((x) => x.id);
  assert.ok(order.indexOf('back3x3') < order.indexOf('sanct4x4'), 'back3x3 doit être dessiné avant sanct4x4');
  assert.ok(order.indexOf('sanct4x4') < order.indexOf('walkerInFront'), 'sanct4x4 doit être dessiné avant walkerInFront');
  assert.ok(order.indexOf('sanct4x4') < order.indexOf('front3x3'), 'sanct4x4 doit être dessiné avant front3x3');
});

test('15. Sanctuaires Olympiens : livraisons Marbre -> achèvement -> Zeus & Athéna bénissent la cité + unicité', () => {
  const sim = new GameSimulation({ seed: DEFAULT_SEED });
  const ey = sim.entryTile.gy;
  sim.drachmae = 6000;
  sim.placeRoadLine(buildRoadLPath({ gx: 8, gy: ey }, { gx: 20, gy: ey }));

  // Population & Entrepôt rempli de Marbre
  const h1 = sim.placeBuilding('common_house', 6, ey - 2).building;
  const h2 = sim.placeBuilding('common_house', 8, ey - 2).building;
  h1.level = 4; h1.inhabitants = 38; h1.water = 100; h1.food = 100;
  h2.level = 4; h2.inhabitants = 38; h2.water = 100; h2.food = 100;
  sim.placeBuilding('fountain', 10, ey - 2);
  sim.placeBuilding('maintenance_office', 12, ey - 2);
  const workshop = sim.placeBuilding('olive_press', 14, ey + 1).building;
  const store = sim.placeBuilding('storehouse', 6, ey + 1).building;
  store.stocks.marble = 20;

  // Poser le Sanctuaire de Zeus (4×4) au nord de la route principale
  const zeusRes = sim.placeBuilding('sanctuary_zeus', 14, ey - 4);
  assert.equal(zeusRes.ok, true, `Placement Sanctuaire Zeus échoué: ${zeusRes.reason}`);
  const sanct = zeusRes.building;
  assert.equal(sanct.completed, false);

  // Unicité : impossible de poser un second Sanctuaire de Zeus
  const dupZeus = sim.canPlaceBuilding('sanctuary_zeus', 18, ey - 4);
  assert.equal(dupZeus.ok, false);
  assert.equal(dupZeus.reason, 'Déjà présent dans la cité');

  let sawZeus = false;
  let sawBlessed = false;
  for (let i = 0; i < 800; i++) {
    sim.step(0.25);
    if (sim.walkers.some((w) => w.type === 'god_zeus')) sawZeus = true;
    if (sim.buildings.some((b) => b.blessedTimer > 0 && b.blessedBy === 'zeus')) sawBlessed = true;
    if (sanct.completed && sawZeus && sawBlessed) break;
  }

  assert.equal(sanct.completed, true, 'Le Sanctuaire de Zeus doit être achevé par livraisons de Marbre');
  assert.equal(sanct.marbleDelivered, 8);
  assert.equal(sawZeus, true, 'Zeus (god_zeus) doit arpenter les rues une fois le sanctuaire achevé');
  assert.equal(sawBlessed, true, 'Au moins un bâtiment doit recevoir la bénédiction de Zeus (blessedTimer > 0)');
  assert.ok(workshop.damage < 100);
});

test('16. Commerce Hellénique : Comptoir de commerce + Caravane Export (Marbre) & Import (Blé)', () => {
  const sim = new GameSimulation({ seed: DEFAULT_SEED });
  const ey = sim.entryTile.gy;
  sim.drachmae = 3000;
  sim.placeRoadLine(buildRoadLPath({ gx: 8, gy: ey }, { gx: 18, gy: ey }));

  const h = sim.placeBuilding('common_house', 6, ey - 2).building;
  h.level = 4; h.inhabitants = 38; h.water = 100; h.food = 100;
  const h2 = sim.placeBuilding('common_house', 8, ey - 2).building;
  h2.level = 2; h2.inhabitants = 16; h2.water = 100;
  sim.placeBuilding('fountain', 13, ey - 2);
  sim.placeBuilding('maintenance_office', 15, ey - 2);

  const postRes = sim.placeBuilding('trading_post', 10, ey - 3);
  assert.equal(postRes.ok, true);
  const store = sim.placeBuilding('storehouse', 6, ey + 1).building;
  store.stocks.marble = 10;
  const granary = sim.placeBuilding('granary', 10, ey + 1).building;
  granary.stock = 0;

  // 1) Export de Marbre
  sim.setTradeOrder('marble', 'export');
  const drBeforeExport = sim.drachmae;
  let sawCaravan = false;
  for (let i = 0; i < 240; i++) {
    sim.step(0.25);
    if (sim.walkers.some((w) => w.type === 'trade_caravan')) sawCaravan = true;
    if (sim.stats.totalTradeRevenue > 0) break;
  }
  assert.equal(sawCaravan, true, 'Une caravane marchande doit circuler jusqu’au Comptoir');
  assert.ok(store.stocks.marble < 10, 'Le stock de Marbre doit diminuer après exportation');
  assert.ok(sim.stats.totalTradeRevenue > 0, 'totalTradeRevenue doit augmenter après exportation');
  assert.ok(sim.drachmae > drBeforeExport, 'La trésorerie doit augmenter grâce à l’export');

  // 2) Import de Blé vers le Grenier vide
  sim.setTradeOrder('marble', 'none');
  sim.setTradeOrder('wheat', 'import');
  sim.tradeTimer = 0.5;
  const drBeforeImport = sim.drachmae;
  for (let i = 0; i < 320; i++) {
    sim.step(0.25);
    if (granary.stock > 0) break;
  }
  assert.ok(granary.stock > 0, 'Le Grenier vide doit recevoir du blé importé');
  assert.ok(sim.stats.totalTradeSpent > 0, 'totalTradeSpent doit refléter l’achat de blé');
  assert.ok(sim.drachmae < drBeforeImport, 'Les Drachmes doivent diminuer lors de l’importation');
});

test('17. Objectifs d’Épisode, Victoire & Sérialisation Sauvegarde/Chargement (serialize/deserialize)', () => {
  const sim = new GameSimulation({ seed: DEFAULT_SEED });
  const ey = sim.entryTile.gy;
  sim.drachmae = 3600;
  sim.placeRoadLine(buildRoadLPath({ gx: 8, gy: ey }, { gx: 20, gy: ey }));

  // 4 maisons Niv. 4 avec >= 160 habitants au total (4 × 44 via Niv. 5)
  for (let i = 0; i < 4; i++) {
    const h = sim.placeBuilding('common_house', 6 + i * 2, ey - 2).building;
    h.level = 5;
    h.inhabitants = 44;
    h.water = 95;
    h.food = 95;
    h.wool = 80;
    h.hygiene = 95;
    h.culture = 80;
    h.cultureTimers.philosophy = 80;
  }

  const athena = sim.placeBuilding('sanctuary_athena', 15, ey - 3).building;
  athena.marbleDelivered = athena.marbleNeeded;
  athena.completed = true;
  sim.setTradeOrder('wool', 'export');
  sim.step(0.25);

  const obj = sim.getObjectives();
  assert.equal(obj.completedCount, 4, 'Les 4 objectifs doivent être remplis');
  assert.equal(obj.allCompleted, true);
  assert.equal(sim.victoryReached, true, 'victoryReached doit passer à true');

  // Aller-retour complet JSON serialize -> deserialize
  const raw = JSON.stringify(sim.serialize());
  const restored = GameSimulation.deserialize(JSON.parse(raw));

  assert.equal(restored.drachmae, sim.drachmae);
  assert.equal(restored.year, sim.year);
  assert.equal(restored.monthIndex, sim.monthIndex);
  assert.equal(restored.buildings.length, sim.buildings.length);
  assert.equal(restored.tradeOrders.wool, 'export');
  assert.equal(restored.victoryReached, true);

  const restoredAthena = restored.buildings.find((b) => b.type === 'sanctuary_athena');
  assert.ok(restoredAthena && restoredAthena.completed === true);

  assert.doesNotThrow(() => {
    for (let i = 0; i < 40; i++) restored.step(0.25);
  }, 'La simulation restaurée doit continuer à tourner sans exception');
});

test('18. Rendu Headless Complet Itération 3 (4 étapes Sanctuaires, Dieux, Comptoir, Audio Lyre) & Bundle Final', async () => {
  const { GameRenderer } = await import('../src/render/renderer.js');
  const { MinimapRenderer } = await import('../src/render/minimap.js');
  const { LyreAudio } = await import('../src/ui/audio.js');

  const mockCtx = createMockCtx();
  const mockCanvas = {
    width: 1280,
    height: 720,
    getBoundingClientRect: () => ({ width: 1280, height: 720 }),
    getContext: () => mockCtx,
  };
  const mockMiniCanvas = { width: 210, height: 210, getContext: () => mockCtx };

  const sim = new GameSimulation({ seed: DEFAULT_SEED });
  const ey = sim.entryTile.gy;
  sim.drachmae = 9000;
  sim.placeRoadLine(buildRoadLPath({ gx: 8, gy: ey }, { gx: 20, gy: ey }));

  const zeus = sim.placeBuilding('sanctuary_zeus', 6, ey - 4).building;
  const athena = sim.placeBuilding('sanctuary_athena', 11, ey - 3).building;
  athena.marbleDelivered = 6;
  athena.completed = true;
  const post = sim.placeBuilding('trading_post', 15, ey - 3).building;
  post.blessedTimer = 45;
  post.blessedBy = 'zeus';

  const newWalkers = ['god_zeus', 'god_athena', 'sanctuary_builder', 'trade_caravan'];
  newWalkers.forEach((wType, idx) => {
    sim.walkers.push({
      id: 500 + idx,
      type: wType,
      mode: 'patrol',
      state: 'patrol',
      gx: 7 + idx,
      gy: ey,
      wx: 7.5 + idx,
      wy: ey + 0.5,
      cargo: 2,
      resource: 'marble',
      facing: 1,
    });
  });

  const renderer = new GameRenderer(mockCanvas);
  renderer.width = 1280;
  renderer.height = 720;
  const minimap = new MinimapRenderer(mockMiniCanvas);
  const focusW = gridToWorld(12, ey);
  const cam = { x: focusW.wx, y: focusW.wy, zoom: 1.0, viewW: 1280, viewH: 720 };

  // Tester le rendu des 4 étapes visuelles de construction du Sanctuaire de Zeus
  for (const delivered of [0, 3, 6, 8]) {
    zeus.marbleDelivered = delivered;
    zeus.completed = delivered >= 8;
    assert.doesNotThrow(() =>
      renderer.render(
        sim,
        cam,
        { activeTool: 'select', overlayMode: 'none', hoverTile: { gx: 8, gy: ey - 2 }, selection: null },
        4.2
      )
    );
  }
  assert.doesNotThrow(() => minimap.render(sim, cam));

  // Audio Lyre totalement sûr en environnement headless
  const audio = new LyreAudio();
  assert.doesNotThrow(() => {
    audio.playBuild();
    audio.playCoin();
    audio.playUpgrade();
    audio.playSanctuaryComplete();
    audio.playBlessing();
    audio.playVictory();
    audio.toggleMute();
  });

  // Validation finale du bundle autonome
  const res = buildBundle();
  const html = fs.readFileSync(res.outHtmlPath, 'utf8');
  assert.equal(/https?:\/\//i.test(html), false, 'Zéro URL CDN externe dans le bundle final');
  const scriptMatch = html.match(/<script>([\s\S]*?)<\/script>/);
  assert.ok(scriptMatch);
  assert.doesNotThrow(() => new vm.Script(scriptMatch[1], { filename: 'olympia-final.js' }));
});

test('19. Carte Hellénique 160×160, richesse des biomes & métadonnées précalculées', () => {
  const mapA = generateMap(DEFAULT_SEED);
  const mapB = generateMap(DEFAULT_SEED);

  assert.equal(mapA.width, 160);
  assert.equal(mapA.height, 160);
  assert.equal(MAP_WIDTH, 160);
  assert.equal(MAP_HEIGHT, 160);
  assert.equal(mapA.tiles.length, 25600);
  assert.deepEqual(mapA, mapB, 'Déterminisme strict requis sur la carte 160×160');

  const counts = {};
  let hasShallow = false;
  let hasDeep = false;
  let hasCoastMask = false;
  let hasRockMask = false;

  for (const t of mapA.tiles) {
    counts[t.terrain] = (counts[t.terrain] || 0) + 1;
    assert.ok(t.tint >= 0 && t.tint <= 1, 'tile.tint doit être borné dans [0, 1]');
    assert.ok(Number.isInteger(t.detailSeed), 'tile.detailSeed doit être un entier déterministe');
    if (t.terrain === TERRAIN.WATER || t.terrain === TERRAIN.COAST) {
      assert.ok(t.waterDepth >= 1 && t.waterDepth <= 4, 'waterDepth doit être dans 1..4 sur eau');
      if (t.waterDepth === 1) hasShallow = true;
      if (t.waterDepth === 4) hasDeep = true;
      if (t.coastMask > 0) hasCoastMask = true;
    } else {
      assert.equal(t.waterDepth, 0, 'waterDepth doit valoir 0 sur terre');
    }
    if ((t.terrain === TERRAIN.ROCK || t.terrain === TERRAIN.MARBLE) && t.rockMask > 0) {
      hasRockMask = true;
    }
  }

  assert.ok((counts[TERRAIN.WATER] || 0) >= 500, `WATER >= 500 attendu, obtenu ${counts[TERRAIN.WATER]}`);
  assert.ok((counts[TERRAIN.COAST] || 0) >= 60, `COAST >= 60 attendu, obtenu ${counts[TERRAIN.COAST]}`);
  assert.ok((counts[TERRAIN.SAND] || 0) >= 50, `SAND >= 50 attendu, obtenu ${counts[TERRAIN.SAND]}`);
  assert.ok((counts[TERRAIN.FERTILE] || 0) >= 180, `FERTILE >= 180 attendu, obtenu ${counts[TERRAIN.FERTILE]}`);
  assert.ok(
    (counts[TERRAIN.ROCK] || 0) + (counts[TERRAIN.MARBLE] || 0) >= 160,
    'ROCK + MARBLE >= 160 attendu'
  );
  assert.ok((counts[TERRAIN.MARBLE] || 0) >= 25, `MARBLE >= 25 attendu, obtenu ${counts[TERRAIN.MARBLE]}`);
  assert.ok((counts[TERRAIN.TREES] || 0) >= 120, `TREES >= 120 attendu, obtenu ${counts[TERRAIN.TREES]}`);
  assert.ok((counts[TERRAIN.GRASS] || 0) >= 2000, `GRASS >= 2000 attendu, obtenu ${counts[TERRAIN.GRASS]}`);

  assert.equal(hasShallow, true, 'Des hauts-fonds turquoise (waterDepth=1) doivent exister');
  assert.equal(hasDeep, true, 'Le grand large saphir (waterDepth=4) doit exister');
  assert.equal(hasCoastMask, true, 'coastMask doit être renseigné le long du littoral');
  assert.equal(hasRockMask, true, 'rockMask doit fusionner les massifs calcaires');

  assert.ok(mapA.startFocusTile, 'startFocusTile doit être exposé');
  const focusT = mapA.tiles[mapA.startFocusTile.gy * mapA.width + mapA.startFocusTile.gx];
  assert.equal(focusT.terrain, TERRAIN.GRASS, 'startFocusTile doit être sur une prairie constructible');
});

test('20. Frustum Culling analytique, Caméra 80×80 & Performance BFS', () => {
  const sim = new GameSimulation({ seed: DEFAULT_SEED });

  // 1) Frustum culling sur 1280×720 à zoom = 1.0 : < 1 000 tuiles parcourues (vs 6 400 sans culling)
  const centerWorld = gridToWorld(40, 40);
  const cam = { x: centerWorld.wx, y: centerWorld.wy, zoom: 1.0, viewW: 1280, viewH: 720 };
  const bounds = getVisibleTileBounds(sim, cam, 2);
  let visitedTiles = 0;
  for (let sum = bounds.minSum; sum <= bounds.maxSum; sum++) {
    const gxLow = Math.max(0, sum - (sim.height - 1), Math.ceil((sum + bounds.minDiff) * 0.5));
    const gxHigh = Math.min(sim.width - 1, sum, Math.floor((sum + bounds.maxDiff) * 0.5));
    if (gxHigh >= gxLow) visitedTiles += gxHigh - gxLow + 1;
  }
  assert.ok(
    visitedTiles > 400 && visitedTiles < 1100,
    `Le frustum culling doit parcourir < 1100 tuiles à 1280×720 (obtenu: ${visitedTiles})`
  );

  // 2) CAMERA_LIMITS & clampCamera() autorisant les 4 coins extrêmes de 80×80
  assert.ok(CAMERA_LIMITS.minZoom <= 0.35, 'minZoom doit autoriser <= 0.35');
  assert.ok(CAMERA_LIMITS.maxZoom >= 2.0, 'maxZoom doit autoriser >= 2.0');

  const fakeCanvas = { addEventListener: () => {}, style: {}, getBoundingClientRect: () => ({ left: 0, top: 0 }) };
  const prevWin = globalThis.window;
  globalThis.window = { addEventListener: () => {} };
  try {
    const ctrl = new InputController(fakeCanvas, sim, cam, { activeTool: 'select' });
    const corners = [
      [0, 0],
      [79, 0],
      [0, 79],
      [79, 79],
    ];
    for (const [gx, gy] of corners) {
      const w = gridToWorld(gx, gy);
      cam.x = w.wx;
      cam.y = w.wy;
      ctrl.clampCamera();
      assert.equal(cam.x, w.wx, `clampCamera() doit autoriser x du coin (${gx},${gy})`);
      assert.equal(cam.y, w.wy, `clampCamera() doit autoriser y du coin (${gx},${gy})`);
    }
  } finally {
    globalThis.window = prevWin;
  }

  // 3) BFS findRoadPath() sur une route longue de 60 tuiles en < 5 ms
  const ey = sim.entryTile.gy;
  for (let x = 0; x <= 60; x++) {
    sim.roads[ey * sim.width + x] = 1;
  }
  const t0 = performance.now();
  const path = findRoadPath(sim, { gx: 0, gy: ey }, { gx: 60, gy: ey });
  const elapsedMs = performance.now() - t0;
  assert.ok(path && path.length === 61, 'findRoadPath() doit retourner un chemin exact de 61 tuiles');
  assert.ok(elapsedMs < 5, `BFS sur 60 tuiles doit s'exécuter en < 5 ms (obtenu: ${elapsedMs.toFixed(2)} ms)`);
});

test('21. Sérialisation 160×160 (version 3) & Compatibilité ascendante 80×80 (version 2)', () => {
  const sim = new GameSimulation({ seed: DEFAULT_SEED });
  const ey = sim.entryTile.gy;
  sim.placeRoadLine(buildRoadLPath({ gx: 8, gy: ey }, { gx: 22, gy: ey }));
  sim.placeBuilding('roadblock', 18, ey);
  sim.placeBuilding('common_house', 10, ey - 2);
  sim.placeBuilding('fountain', 12, ey - 2);

  const saved = sim.serialize();
  assert.equal(saved.version, 3);
  assert.equal(saved.width, 160);
  assert.equal(saved.height, 160);
  assert.equal(saved.mapWidth, 160);
  assert.equal(saved.mapHeight, 160);

  const restored = GameSimulation.deserialize(JSON.parse(JSON.stringify(saved)));
  assert.equal(restored.width, 160);
  assert.equal(restored.height, 160);
  assert.equal(restored.buildings.length, sim.buildings.length);
  assert.equal(restored.roadblocks[restored.idx(18, ey)], 1);

  // Compatibilité ascendante : une ancienne sauvegarde v2 80×80 se charge proprement sur 80×80
  const legacySim = new GameSimulation({ seed: DEFAULT_SEED, width: 80, height: 80 });
  const ley = legacySim.entryTile.gy;
  legacySim.placeBuilding('common_house', 4, ley - 2);
  const legacyGranary = legacySim.placeBuilding('granary', 4, ley + 1).building;
  legacyGranary.stocks.wheat = 12;
  legacyGranary.stock = 12;
  const legacySave = legacySim.serialize();
  legacySave.version = 2;
  delete legacySave.mapWidth;
  delete legacySave.mapHeight;
  delete legacySave.mapSize;
  legacySave.buildings.find((b) => b.type === 'granary').stocks = null;

  const loadedLegacy = GameSimulation.deserialize(legacySave);
  assert.equal(loadedLegacy.width, 80);
  assert.equal(loadedLegacy.height, 80);
  const loadedGranary = loadedLegacy.buildings.find((b) => b.type === 'granary');
  assert.equal(loadedGranary.stock, 12);
  assert.equal(loadedGranary.stocks.wheat, 12);

  // Rejet propre d'une sauvegarde invalide
  assert.throws(
    () => GameSimulation.deserialize(null),
    /invalide/i,
    'Une sauvegarde nulle doit être rejetée proprement'
  );
});

test('22. Rendu Headless Complet 80×80 (Rivages, Falaises, Arbres, 16 masques de routes, LOD 0.35× & 1.8×)', async () => {
  const { GameRenderer } = await import('../src/render/renderer.js');
  const { MinimapRenderer } = await import('../src/render/minimap.js');
  const { drawRoadTile } = await import('../src/render/sprites.js');

  const mockCtx = createMockCtx();
  const mockCanvas = {
    width: 1280,
    height: 720,
    getBoundingClientRect: () => ({ width: 1280, height: 720 }),
    getContext: () => mockCtx,
  };
  const mockMiniCanvas = { width: 210, height: 210, getContext: () => mockCtx };

  const sim = new GameSimulation({ seed: DEFAULT_SEED });
  const ey = sim.entryTile.gy;

  // Créer des carrefours, virages, impasses et barrages sur la plaine de départ
  sim.placeRoadLine(buildRoadLPath({ gx: 8, gy: ey }, { gx: 18, gy: ey }));
  sim.placeRoadLine(buildRoadLPath({ gx: 12, gy: ey - 4 }, { gx: 12, gy: ey + 4 }));
  sim.placeBuilding('roadblock', 14, ey);

  const renderer = new GameRenderer(mockCanvas);
  renderer.width = 1280;
  renderer.height = 720;
  const minimap = new MinimapRenderer(mockMiniCanvas);

  // Tester les 16 masques de routes (0..15) à 3 zooms différents
  for (const zoom of [0.35, 1.0, 1.8]) {
    const fw = gridToWorld(12, ey);
    const cam = { x: fw.wx, y: fw.wy, zoom, viewW: 1280, viewH: 720 };
    for (let mask = 0; mask < 16; mask++) {
      assert.doesNotThrow(() => drawRoadTile(mockCtx, 12, ey, mask, mask === 2, mask === 5, cam));
    }
  }

  // Tester le rendu complet sur 4 panoramas emblématiques (Départ, Baie/Côte, Vallée fertile, Massif marbre) × 3 zooms
  const spots = [
    [14, ey],   // Plaine de départ + route royale + carrefours
    [48, 62],   // Baie égéenne, péninsule & rivages
    [25, 49],   // Vallée fertile alluviale
    [62, 16],   // Massif calcaire & marbre du Pentélique (élévation 1..3)
  ];

  for (const [gx, gy] of spots) {
    const w = gridToWorld(gx, gy);
    for (const zoom of [0.35, 1.0, 1.8]) {
      const cam = { x: w.wx, y: w.wy, zoom, viewW: 1280, viewH: 720 };
      assert.doesNotThrow(
        () =>
          renderer.render(
            sim,
            cam,
            { activeTool: 'select', overlayMode: 'none', hoverTile: { gx, gy }, selection: null },
            6.75
          ),
        `Rendu headless échoué en (${gx},${gy}) à zoom=${zoom}`
      );
      assert.doesNotThrow(() => minimap.render(sim, cam));
    }
  }
});

test('23. Primitives architecturales src/render/arch.js (headless, zooms 0.35×, 1.0×, 2.0×, zéro NaN)', async () => {
  const arch = await import('../src/render/arch.js');

  let callCount = 0;
  const checkFinite = (fnName) => (...args) => {
    callCount++;
    for (const a of args) {
      if (typeof a === 'number') {
        assert.ok(Number.isFinite(a), `NaN/Infinity détecté dans ctx.${fnName}(${args.join(', ')})`);
      }
    }
  };
  const checkedCtx = {
    save: checkFinite('save'),
    restore: checkFinite('restore'),
    beginPath: checkFinite('beginPath'),
    closePath: checkFinite('closePath'),
    moveTo: checkFinite('moveTo'),
    lineTo: checkFinite('lineTo'),
    quadraticCurveTo: checkFinite('quadraticCurveTo'),
    arc: checkFinite('arc'),
    ellipse: checkFinite('ellipse'),
    fillRect: checkFinite('fillRect'),
    strokeRect: checkFinite('strokeRect'),
    fill: checkFinite('fill'),
    stroke: checkFinite('stroke'),
  };

  for (const zoom of [0.35, 1.0, 2.0]) {
    const fw = gridToWorld(15, 36);
    const cam = { x: fw.wx, y: fw.wy, zoom, viewW: 1280, viewH: 720 };
    const sampleB = { gx: 14, gy: 35, w: 2, h: 2 };

    arch.drawCastShadow(checkedCtx, 14, 35, 2, 2, 18, cam, 0.25);
    arch.drawPlinth(checkedCtx, 14, 35, 2, 2, 3, cam, 'marble');
    arch.drawIsoBox(checkedCtx, 14, 35, 2, 2, 3, 14, cam, {
      cornice: true,
      friezeColor: '#1d5d8a',
      stoneCourses: true,
      baseBand: true,
    });
    arch.drawTerracottaRoof(checkedCtx, 14, 35, 2, 2, 17, 9, cam, { goldTrim: true, acroteria: true });
    arch.drawGabledRoof(checkedCtx, 14, 35, 2, 2, 17, 10, cam, { goldTrim: true, acroteria: true });
    arch.drawDoricColumn(checkedCtx, 640, 360, 18, 2.2, zoom, { color: 'marble' });
    arch.drawWindowDoor(checkedCtx, sampleB, 'left', 0.5, 3, 0.25, 8, cam, 'door');
    arch.drawWindowDoor(checkedCtx, sampleB, 'right', 0.5, 6, 0.25, 5, cam, 'window_blue');
    arch.drawWindowDoor(checkedCtx, sampleB, 'left', 0.3, 3, 0.2, 8, cam, 'arch');
    arch.drawCourtyard(checkedCtx, 14, 35, 2, 2, 3, cam, 'mosaic');
    arch.drawAmphora(checkedCtx, 640, 360, zoom);
    arch.drawBrazier(checkedCtx, 640, 360, zoom, 4.5, 2);
  }
  assert.ok(callCount > 200, 'Les primitives arch.js doivent émettre des appels de dessin valides');
});

test('24. Rendu Headless Exhaustif : TOUS les bâtiments, Maisons Niv.0→6, Ruines, Sanctuaires (4 étapes) & 18 Promeneurs (facing ±1)', async () => {
  const { BUILDINGS } = await import('../src/data/buildings.js');
  const { WALKERS } = await import('../src/data/walkers.js');
  const { drawBuilding, drawWalker } = await import('../src/render/sprites.js');

  const checkFinite = (fnName) => (...args) => {
    for (const a of args) {
      if (typeof a === 'number') {
        assert.ok(Number.isFinite(a), `NaN/Infinity détecté dans ctx.${fnName}`);
      }
    }
  };
  const checkedCtx = {
    ...createMockCtx(),
    moveTo: checkFinite('moveTo'),
    lineTo: checkFinite('lineTo'),
    quadraticCurveTo: checkFinite('quadraticCurveTo'),
    arc: checkFinite('arc'),
    ellipse: checkFinite('ellipse'),
    fillRect: checkFinite('fillRect'),
    strokeRect: checkFinite('strokeRect'),
  };

  const sim = new GameSimulation({ seed: DEFAULT_SEED });
  const ey = sim.entryTile.gy;

  for (const zoom of [0.4, 1.4]) {
    const fw = gridToWorld(14, ey);
    const cam = { x: fw.wx, y: fw.wy, zoom, viewW: 1280, viewH: 720 };

    // 1) Habitations Niveaux 0 à 6 + Ruinée
    for (let lvl = 0; lvl <= 6; lvl++) {
      const h = { id: 10 + lvl, type: 'common_house', gx: 12, gy: ey - 2, w: 2, h: 2, level: lvl, ruined: false, blessedTimer: lvl === 6 ? 20 : 0, blessedBy: 'zeus', damage: 0 };
      assert.doesNotThrow(() => drawBuilding(checkedCtx, h, cam, 3.2, sim), `Maison Niv.${lvl} échouée à zoom=${zoom}`);
    }
    assert.doesNotThrow(() =>
      drawBuilding(checkedCtx, { id: 99, type: 'common_house', gx: 12, gy: ey - 2, w: 2, h: 2, level: 3, ruined: true }, cam, 3.2, sim)
    );

    // 2) Tous les autres types de bâtiments (y compris Sanctuaires aux 4 étapes : 0 %, 40 %, 80 %, 100 %)
    for (const [bType, def] of Object.entries(BUILDINGS)) {
      if (bType === 'road' || bType === 'roadblock' || bType === 'common_house') continue;
      if (bType === 'sanctuary_zeus' || bType === 'sanctuary_athena') {
        for (const frac of [0, 0.4, 0.8, 1.0]) {
          const needed = def.marbleCost || 6;
          const b = {
            id: 200,
            type: bType,
            gx: 12,
            gy: ey - 4,
            w: def.w,
            h: def.h,
            marbleNeeded: needed,
            marbleDelivered: Math.round(needed * frac),
            completed: frac >= 1,
            workersNeeded: def.workers || 0,
            workersAssigned: 0,
            hasRoadAccess: false,
            damage: 0,
          };
          assert.doesNotThrow(() => drawBuilding(checkedCtx, b, cam, 4.1, sim), `${bType} étape ${frac} échouée`);
        }
      } else {
        const b = {
          id: 300,
          type: bType,
          gx: 12,
          gy: ey - 3,
          w: def.w,
          h: def.h,
          stock: 16,
          stocks: { wool: 8, olive_oil: 6, marble: 8 },
          workersNeeded: def.workers || 0,
          workersAssigned: def.workers || 0,
          hasRoadAccess: true,
          damage: 70,
          blessedTimer: 15,
          blessedBy: 'athena',
        };
        assert.doesNotThrow(() => drawBuilding(checkedCtx, b, cam, 4.1, sim), `Bâtiment ${bType} échoué à zoom=${zoom}`);
      }
    }

    // 3) Tous les 18 types de promeneurs & Dieux dans les deux sens (facing = +1 et -1)
    let wid = 1;
    for (const wType of Object.keys(WALKERS)) {
      for (const facing of [1, -1]) {
        const walker = {
          id: wid++,
          type: wType,
          wx: 14.5,
          wy: ey + 0.5,
          facing,
          resource: 'marble',
          cargo: 4,
        };
        assert.doesNotThrow(
          () => drawWalker(checkedCtx, walker, cam, 5.4, facing === 1),
          `Promeneur ${wType} (facing=${facing}) échoué à zoom=${zoom}`
        );
      }
    }
  }
});

test('25. Validation QA E1 (padH >= 1.2) & Bundle autonome incluant arch.js, buildingSprites.js, walkerSprites.js', () => {
  const sim = new GameSimulation({ seed: DEFAULT_SEED });
  const centerWorld = gridToWorld(40, 40);
  const cam = { x: centerWorld.wx, y: centerWorld.wy, zoom: 1.0, viewW: 1280, viewH: 720 };
  const bounds = getVisibleTileBounds(sim, cam, 2);

  // E1 : vérifie que la marge horizontale est bien >= 1.2 demi-tuiles de chaque côté (minDiff <= -21.2, maxDiff >= +21.2)
  assert.ok(bounds.maxDiff - bounds.minDiff >= 42.4, `Marge horizontale E1 insuffisante: ${bounds.maxDiff - bounds.minDiff}`);

  // Bundle autonome mis à jour incluant arch.js
  const res = buildBundle();
  assert.ok(res.moduleCount >= 21, `Le bundle doit inclure arch.js, buildingSprites.js et walkerSprites.js (obtenu: ${res.moduleCount} modules)`);
  assert.ok(res.bundledJs.includes('src/render/arch.js'), 'src/render/arch.js doit être présent dans le bundle');
  assert.ok(res.bundledJs.includes('src/render/buildingSprites.js'), 'src/render/buildingSprites.js doit être présent dans le bundle');
  assert.ok(res.bundledJs.includes('src/render/walkerSprites.js'), 'src/render/walkerSprites.js doit être présent dans le bundle');

  const html = fs.readFileSync(res.outHtmlPath, 'utf8');
  assert.equal(/https?:\/\//i.test(html), false, 'Zéro URL externe autorisée dans le bundle');
  const scriptMatch = html.match(/<script>([\s\S]*?)<\/script>/);
  assert.ok(scriptMatch);
  assert.equal(/^\s*(import|export)\s+/m.test(scriptMatch[1]), false, 'Aucun import/export résiduel dans le bundle');
  assert.doesNotThrow(() => new vm.Script(scriptMatch[1], { filename: 'olympia-iter5.js' }));
});

test('26. Atmosphère Vivante src/render/atmosphere.js (Navires 100 % sur eau, Oiseaux, Fumées/Particules, Lumière, 0 NaN)', async () => {
  const {
    drawAegeanShips,
    drawAmbientBirds,
    drawBuildingAtmosphere,
    drawMediterraneanLighting,
    getAegeanShipRoutes,
    getShipPositionAt,
  } = await import('../src/render/atmosphere.js');

  const sim = new GameSimulation({ seed: DEFAULT_SEED });
  const routes = getAegeanShipRoutes(sim);
  assert.ok(routes.length >= 3, `Au moins 3 routes maritimes attendues (obtenu: ${routes.length})`);

  // Vérifier que chaque navire reste 100 % sur des tuiles WATER/COAST à différents instants
  for (const r of routes) {
    for (let t = 0; t <= 40; t += 2.5) {
      const { gx, gy } = getShipPositionAt(r, t);
      const tile = sim.getTile(Math.round(gx), Math.round(gy));
      assert.ok(
        tile && (tile.terrain === TERRAIN.WATER || tile.terrain === TERRAIN.COAST),
        `Le navire (${r.kind}) à t=${t} s'est échoué hors de l'eau en (${gx.toFixed(1)},${gy.toFixed(1)})`
      );
    }
  }

  const checkFinite = (fnName) => (...args) => {
    for (const a of args) {
      if (typeof a === 'number') {
        assert.ok(Number.isFinite(a), `NaN/Infinity détecté dans ctx.${fnName}`);
      }
    }
  };
  const checkedCtx = {
    ...createMockCtx(),
    moveTo: checkFinite('moveTo'),
    lineTo: checkFinite('lineTo'),
    quadraticCurveTo: checkFinite('quadraticCurveTo'),
    arc: checkFinite('arc'),
    ellipse: checkFinite('ellipse'),
    fillRect: checkFinite('fillRect'),
    createRadialGradient: () => ({ addColorStop: () => {} }),
  };

  const sampleItems = [
    { kind: 'building', building: { id: 1, type: 'common_house', gx: 10, gy: 34, w: 2, h: 2, level: 3, ruined: false } },
    { kind: 'building', building: { id: 2, type: 'olive_press', gx: 14, gy: 34, w: 2, h: 2, ruined: false } },
    { kind: 'building', building: { id: 3, type: 'sanctuary_zeus', gx: 18, gy: 32, w: 4, h: 4, completed: true, ruined: false } },
    { kind: 'building', building: { id: 4, type: 'sanctuary_athena', gx: 23, gy: 33, w: 3, h: 3, completed: true, ruined: false } },
    { kind: 'walker', walker: { id: 5, type: 'god_zeus', wx: 12.5, wy: 36.5, facing: 1 } },
    { kind: 'walker', walker: { id: 6, type: 'god_athena', wx: 15.5, wy: 36.5, facing: -1 } },
  ];

  for (const zoom of [0.35, 1.0, 2.0]) {
    const fw = gridToWorld(38, 66);
    const cam = { x: fw.wx, y: fw.wy, zoom, viewW: 1280, viewH: 720 };
    assert.doesNotThrow(() => drawAegeanShips(checkedCtx, sim, cam, 8.4));
    assert.doesNotThrow(() => drawAmbientBirds(checkedCtx, sim, cam, 8.4));
    assert.doesNotThrow(() => drawBuildingAtmosphere(checkedCtx, sampleItems, cam, 8.4));
    assert.doesNotThrow(() => drawMediterraneanLighting(checkedCtx, cam, 8.4, 1280, 720));
  }
});

test('27. Audit strict d’équilibre Canvas (save === restore, globalAlpha === 1) & Performance 60 FPS sur 80×80', async () => {
  const { GameRenderer } = await import('../src/render/renderer.js');

  let saves = 0;
  let restores = 0;
  const stateStack = [];
  const auditedCtx = {
    ...createMockCtx(),
    globalAlpha: 1,
    lineCap: 'butt',
    lineJoin: 'miter',
    shadowBlur: 0,
    createRadialGradient: () => ({ addColorStop: () => {} }),
    save() {
      saves++;
      stateStack.push({ globalAlpha: this.globalAlpha, lineCap: this.lineCap, lineJoin: this.lineJoin });
    },
    restore() {
      restores++;
      const prev = stateStack.pop();
      if (prev) {
        this.globalAlpha = prev.globalAlpha;
        this.lineCap = prev.lineCap;
        this.lineJoin = prev.lineJoin;
      }
    },
  };

  const mockCanvas = {
    width: 1280,
    height: 720,
    getBoundingClientRect: () => ({ width: 1280, height: 720 }),
    getContext: () => auditedCtx,
  };

  const sim = new GameSimulation({ seed: DEFAULT_SEED });
  const ey = sim.entryTile.gy;
  sim.drachmae = 9000;
  sim.placeRoadLine(buildRoadLPath({ gx: 8, gy: ey }, { gx: 22, gy: ey }));
  const h = sim.placeBuilding('common_house', 10, ey - 2).building;
  h.level = 5;
  const zeus = sim.placeBuilding('sanctuary_zeus', 14, ey - 4).building;
  zeus.marbleDelivered = 8;
  zeus.completed = true;
  sim.walkers.push({ id: 901, type: 'god_zeus', mode: 'patrol', state: 'patrol', gx: 12, gy: ey, wx: 12.5, wy: ey + 0.5, facing: 1 });
  sim.addFloatingText(12, ey, '+28 Dr', '#c99738');

  const renderer = new GameRenderer(mockCanvas);
  renderer.width = 1280;
  renderer.height = 720;
  const fw = gridToWorld(14, ey);
  const cam = { x: fw.wx, y: fw.wy, zoom: 1.0, viewW: 1280, viewH: 720 };

  const t0 = performance.now();
  for (let f = 0; f < 10; f++) {
    renderer.render(
      sim,
      cam,
      { activeTool: 'select', overlayMode: 'appeal', hoverTile: { gx: 12, gy: ey }, selection: null },
      2.0 + f * 0.1
    );
  }
  const avgMs = (performance.now() - t0) / 10;

  assert.equal(saves, restores, `Déséquilibre ctx.save() (${saves}) vs ctx.restore() (${restores})`);
  assert.equal(auditedCtx.globalAlpha, 1, `globalAlpha résiduel après render(): ${auditedCtx.globalAlpha}`);
  assert.ok(avgMs < 25, `Rendu 80×80 trop lent : ${avgMs.toFixed(2)} ms/frame (cible < 25 ms)`);
});

test('28. Validation Finale : Contrôles Zoom (#zoom-controls) & Bundle Autonome dist/olympia-zeus.html (atmosphere.js inclus)', () => {
  const res = buildBundle();
  assert.ok(res.moduleCount >= 22, `Le bundle final doit inclure atmosphere.js (obtenu: ${res.moduleCount} modules)`);
  assert.ok(res.bundledJs.includes('src/render/atmosphere.js'), 'src/render/atmosphere.js doit être présent dans le bundle');

  const html = fs.readFileSync(res.outHtmlPath, 'utf8');
  assert.ok(html.includes('id="zoom-controls"'), 'Le HUD doit contenir #zoom-controls');
  assert.ok(html.includes('id="btn-zoom-in"'), 'Le HUD doit contenir #btn-zoom-in');
  assert.ok(html.includes('id="btn-zoom-out"'), 'Le HUD doit contenir #btn-zoom-out');
  assert.ok(html.includes('id="btn-zoom-reset"'), 'Le HUD doit contenir #btn-zoom-reset');
  assert.equal(/https?:\/\//i.test(html), false, 'Zéro URL externe autorisée dans le bundle final');

  const scriptMatch = html.match(/<script>([\s\S]*?)<\/script>/);
  assert.ok(scriptMatch);
  assert.equal(/^\s*(import|export)\s+/m.test(scriptMatch[1]), false, 'Aucun import/export résiduel dans le bundle final');
  assert.doesNotThrow(() => new vm.Script(scriptMatch[1], { filename: 'olympia-final-v6.js' }));
});

test('29. Performance 60 FPS : TerrainChunkCache 512×512, Atlas Arbres, Invalidation paresseuse, DPR <= 1.5, < 3 500 ops & Export HTML', async () => {
  const { GameRenderer } = await import('../src/render/renderer.js');
  const { CHUNK_SIZE, TREE_VARIANTS } = await import('../src/render/terrainCache.js');

  assert.equal(CHUNK_SIZE, 512);
  assert.equal(TREE_VARIANTS, 6);

  const makeFiniteChecker = (counterObj) => {
    const noop = () => {};
    let saves = 0;
    let restores = 0;
    const stack = [];
    const base = {
      globalAlpha: 1,
      lineCap: 'butt',
      lineJoin: 'round',
      shadowBlur: 0,
      measureText: (t) => ({ width: String(t).length * 7 }),
      createLinearGradient: (...args) => {
        if (counterObj) counterObj.createLinearGradient = (counterObj.createLinearGradient || 0) + 1;
        for (const a of args) if (typeof a === 'number') assert.ok(Number.isFinite(a));
        return { addColorStop: noop };
      },
      createRadialGradient: (...args) => {
        if (counterObj) counterObj.createRadialGradient = (counterObj.createRadialGradient || 0) + 1;
        for (const a of args) if (typeof a === 'number') assert.ok(Number.isFinite(a));
        return { addColorStop: noop };
      },
      save() {
        saves++;
        if (counterObj) counterObj.save = (counterObj.save || 0) + 1;
        stack.push({ globalAlpha: this.globalAlpha, lineCap: this.lineCap, lineJoin: this.lineJoin });
      },
      restore() {
        restores++;
        if (counterObj) counterObj.restore = (counterObj.restore || 0) + 1;
        const prev = stack.pop();
        if (prev) {
          this.globalAlpha = prev.globalAlpha;
          this.lineCap = prev.lineCap;
          this.lineJoin = prev.lineJoin;
        }
      },
      getBalance: () => ({ saves, restores }),
    };
    return new Proxy(base, {
      get(target, prop) {
        if (prop in target) return target[prop];
        return (...args) => {
          if (counterObj) counterObj[prop] = (counterObj[prop] || 0) + 1;
          for (const a of args) {
            if (typeof a === 'number') {
              assert.ok(Number.isFinite(a), `NaN/Infinity détecté dans ctx.${String(prop)}(${args.join(', ')})`);
            }
          }
        };
      },
    });
  };

  let offscreenAllocated = 0;
  const createMockOffscreenCanvas = (w, h) => {
    offscreenAllocated++;
    const offCtx = makeFiniteChecker(null);
    return {
      width: w,
      height: h,
      getContext: () => offCtx,
    };
  };

  const mainCounts = {};
  const mainCtx = makeFiniteChecker(mainCounts);
  const mockCanvas = {
    width: 1280,
    height: 720,
    getBoundingClientRect: () => ({ width: 1280, height: 720 }),
    getContext: () => mainCtx,
  };

  // Vérification du plafond DPR <= 1.5 sur écrans Retina / 4K
  const prevWin = globalThis.window;
  globalThis.window = { devicePixelRatio: 3 };
  const renderer = new GameRenderer(mockCanvas, { createCanvas: createMockOffscreenCanvas });
  try {
    renderer.resize();
    assert.ok(renderer.dpr <= 1.5, `DPR doit être plafonné à 1.5 (obtenu: ${renderer.dpr})`);
    assert.equal(renderer.dpr, 1.5);
  } finally {
    globalThis.window = prevWin;
  }

  const sim = new GameSimulation({ seed: DEFAULT_SEED });
  const ey = sim.entryTile.gy;
  sim.drachmae = 6000;
  sim.placeRoadLine(buildRoadLPath({ gx: 8, gy: ey }, { gx: 18, gy: ey }));
  sim.placeBuilding('common_house', 10, ey - 2);
  sim.placeBuilding('fountain', 12, ey - 2);

  // 1) Préchauffage + mesure à zoom = 0.9 (plaine de départ)
  const focusW = gridToWorld(sim.startFocusTile.gx, sim.startFocusTile.gy);
  const cam09 = { x: focusW.wx, y: focusW.wy, zoom: 0.9, viewW: 1280, viewH: 720 };
  renderer.render(sim, cam09, { activeTool: 'select', overlayMode: 'none', hoverTile: null, selection: null }, 1.0);

  const chunksAfter09 = renderer.terrainCache.stats.chunksBaked;
  assert.ok(chunksAfter09 > 0 && chunksAfter09 < 20, `Cuisson paresseuse attendue (< 20 chunks à zoom 0.9, obtenu: ${chunksAfter09})`);
  assert.equal(renderer.terrainCache.stats.treeVariantsBaked, 12, 'L’atlas d’arbres doit pré-rendre 6 cyprès + 6 oliviers = 12 variantes');

  for (const k of Object.keys(mainCounts)) delete mainCounts[k];
  renderer.render(sim, cam09, { activeTool: 'select', overlayMode: 'none', hoverTile: null, selection: null }, 1.4);
  const ops09 = Object.values(mainCounts).reduce((a, b) => a + b, 0);
  assert.ok(ops09 < 3500, `Trop d’opérations Canvas à zoom=0.9 après préchauffage : ${ops09} (cible < 3 500)`);
  assert.equal(renderer.terrainCache.stats.chunksBaked, chunksAfter09, 'Aucun chunk ne doit être recuit sans changement de carte');
  assert.equal((mainCounts.createLinearGradient || 0) + (mainCounts.createRadialGradient || 0), 0, 'Les gradients doivent être mis en cache');
  assert.ok((mainCounts.drawImage || 0) >= 4, 'Le rendu doit utiliser drawImage() pour les chunks & arbres');

  // 2) Préchauffage + mesure à zoom = 0.5 (vue large incluant mer Égée, côtes, falaises & forêts)
  const bayW = gridToWorld(40, 48);
  const cam05 = { x: bayW.wx, y: bayW.wy, zoom: 0.5, viewW: 1280, viewH: 720 };
  renderer.render(sim, cam05, { activeTool: 'select', overlayMode: 'none', hoverTile: null, selection: null }, 2.0);

  for (const k of Object.keys(mainCounts)) delete mainCounts[k];
  renderer.render(sim, cam05, { activeTool: 'select', overlayMode: 'none', hoverTile: null, selection: null }, 2.5);
  const ops05 = Object.values(mainCounts).reduce((a, b) => a + b, 0);
  assert.ok(ops05 < 3500, `Trop d’opérations Canvas à zoom=0.5 après préchauffage : ${ops05} (cible < 3 500)`);
  assert.equal((mainCounts.createLinearGradient || 0) + (mainCounts.createRadialGradient || 0), 0, 'Zéro recréation de gradient à zoom=0.5');

  // 3) Invalidation intelligente : ajouter une route ne recuit que les chunks visibles (pas toute la carte)
  const totalChunksBeforeRoad = renderer.terrainCache.stats.chunksBaked;
  const cachedTotalSize = renderer.terrainCache.chunks.size;
  sim.placeBuilding('road', 19, ey);
  renderer.render(sim, cam09, { activeTool: 'select', overlayMode: 'none', hoverTile: null, selection: null }, 3.0);
  const rebuiltDelta = renderer.terrainCache.stats.chunksBaked - totalChunksBeforeRoad;
  assert.ok(
    rebuiltDelta > 0 && rebuiltDelta <= chunksAfter09 && rebuiltDelta < cachedTotalSize,
    `L’invalidation ne doit recuire que les chunks visibles (recuits=${rebuiltDelta}, totalCache=${cachedTotalSize})`
  );

  // 4) Équilibre strict save/restore & globalAlpha
  const bal = mainCtx.getBalance();
  assert.equal(bal.saves, bal.restores, `Déséquilibre save/restore avec cache actif (${bal.saves} vs ${bal.restores})`);
  assert.equal(mainCtx.globalAlpha, 1, 'globalAlpha doit revenir à 1 après render()');
  assert.ok(offscreenAllocated >= 12, 'Les canvas offscreen (atlas + chunks) doivent avoir été créés');

  // 5) Validation bundle autonome avec terrainCache.js et bouton d’export .html
  const res = buildBundle();
  assert.ok(res.moduleCount >= 23, `Le bundle doit inclure src/render/terrainCache.js (obtenu: ${res.moduleCount} modules)`);
  assert.ok(res.bundledJs.includes('src/render/terrainCache.js'), 'src/render/terrainCache.js manquant du bundle');
  assert.ok(res.bundledJs.includes('PRISTINE_HTML'), 'Capture PRISTINE_HTML manquante du bundle');

  const html = fs.readFileSync(res.outHtmlPath, 'utf8');
  assert.ok(html.includes('id="btn-download-html"'), 'Le bouton #btn-download-html doit figurer dans le HTML bundlé');
  assert.equal(/https?:\/\//i.test(html), false, 'Zéro URL externe autorisée dans le bundle');
  const scriptMatch = html.match(/<script>([\s\S]*?)<\/script>/);
  assert.ok(scriptMatch);
  assert.equal(/^\s*(import|export)\s+/m.test(scriptMatch[1]), false, 'Aucun import/export résiduel');
  assert.doesNotThrow(() => new vm.Script(scriptMatch[1], { filename: 'olympia-perf60.js' }));
});
