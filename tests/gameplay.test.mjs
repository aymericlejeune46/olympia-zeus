import test from 'node:test';
import assert from 'node:assert/strict';

import { DEFAULT_SEED, RESOURCE, STOREHOUSE_BAY_RESERVE, TERRAIN } from '../src/data/constants.js';
import { BUILDINGS } from '../src/data/buildings.js';
import { getBestTradeOffer, TRADABLE_RESOURCES } from '../src/data/trade.js';
import {
  computeOliveGroveBonus,
  GameSimulation,
  getStorehouseFreeSpaceFor,
  getStorehouseTotal,
} from '../src/engine/simulation.js';
import { buildRoadLPath } from '../src/ui/input.js';

function setupBasicWorkforce(sim, ey, houseCount = 3) {
  sim.drachmae = 9000;
  for (let i = 0; i < houseCount; i++) {
    const h = sim.placeBuilding('common_house', 6 + i * 2, ey - 2).building;
    h.level = 4;
    h.inhabitants = 38;
    h.water = 100;
    h.food = 100;
  }
  sim.placeBuilding('fountain', 6 + houseCount * 2, ey - 2);
  sim.placeBuilding('maintenance_office', 8 + houseCount * 2, ey - 2);
}

test('G1. Anti-engorgement Entrepôt (4 quais) : Laine + Marbre ne bloquent JAMAIS l’Huile d’olive', () => {
  const sim = new GameSimulation({ seed: DEFAULT_SEED });
  const ey = sim.entryTile.gy;
  sim.placeRoadLine(buildRoadLPath({ gx: 8, gy: ey }, { gx: 26, gy: ey }));
  setupBasicWorkforce(sim, ey, 3);

  const store = sim.placeBuilding('storehouse', 12, ey + 1).building;
  assert.ok(store);

  // Vérifications unitaires de la formule 4 quais (10 garanties/ressource + 10 partagées = 40)
  assert.equal(getStorehouseFreeSpaceFor(store, RESOURCE.WOOL), 20);
  assert.equal(getStorehouseFreeSpaceFor(store, RESOURCE.OLIVE_OIL), 20);
  assert.equal(getStorehouseFreeSpaceFor(store, RESOURCE.MARBLE), 20);

  // Simuler un entrepôt saturé de Laine (20) et de Marbre (10) -> 30/40
  store.stocks.wool = 20;
  store.stocks.marble = 10;
  assert.equal(getStorehouseFreeSpaceFor(store, RESOURCE.WOOL), 0, 'Laine ne doit pas empiéter sur le quai réservé à l’Huile');
  assert.equal(getStorehouseFreeSpaceFor(store, RESOURCE.MARBLE), 0, 'Marbre ne doit pas empiéter sur le quai réservé à l’Huile');
  assert.equal(
    getStorehouseFreeSpaceFor(store, RESOURCE.OLIVE_OIL),
    STOREHOUSE_BAY_RESERVE,
    'L’Huile d’olive doit conserver 10 places garanties'
  );

  // Construire Bergerie + Pressoir alors que Laine + Marbre occupent déjà 24/32
  const sheep = sim.placeBuilding('sheep_farm', 6, ey + 1).building;
  const press = sim.placeBuilding('olive_press', 16, ey + 1).building;
  assert.ok(sheep && press);

  for (let i = 0; i < 480; i++) {
    sim.step(0.25);
  }

  assert.ok(
    store.stocks.olive_oil >= 8,
    `Le Pressoir doit pouvoir livrer ses 8 unités d’Huile malgré la Laine/Marbre (obtenu: ${store.stocks.olive_oil})`
  );
  assert.equal(getStorehouseTotal(store), BUILDINGS.storehouse.storageCap, 'Les 40 places de l’Entrepôt doivent être 100 % exploitées sans famine');
});

test('G2. Oliveraies (olive_grove) : synergie de rendement (+45 %/oliveraie, max +150 %) et diagnostics clairs', () => {
  const sim = new GameSimulation({ seed: DEFAULT_SEED });
  const ey = sim.entryTile.gy;
  sim.placeRoadLine(buildRoadLPath({ gx: 8, gy: ey }, { gx: 30, gy: ey }));
  setupBasicWorkforce(sim, ey, 3);

  // Deux pressoirs reliés à un entrepôt : un isolé (base), un entouré de 3 Oliveraies
  const store = sim.placeBuilding('storehouse', 15, ey + 1).building;
  const basePress = sim.placeBuilding('olive_press', 6, ey + 1).building;
  const boostPress = sim.placeBuilding('olive_press', 20, ey + 1).building;
  assert.ok(store && basePress && boostPress);

  // Nettoyer d'éventuels oliviers sauvages dans le rayon des deux pressoirs pour une comparaison pure
  for (let y = ey - 4; y <= ey + 8; y++) {
    for (let x = 2; x <= 32; x++) {
      const t = sim.getTile(x, y);
      if (t && t.terrain === TERRAIN.TREES) t.terrain = TERRAIN.GRASS;
    }
  }
  sim.recomputeGroveBonuses();
  assert.equal(basePress.groveBonus, 0);
  assert.equal(boostPress.groveBonus, 0);

  // Diagnostic du pressoir sans oliveraie conseille de planter des Oliveraies
  sim.updateWorkforce();
  assert.match(sim.getBuildingDiagnosis(basePress), /Oliveraies/i);

  // Planter 3 Oliveraies autour de boostPress (distance <= 4) + 1 Oliveraie trop loin (distance > 4)
  const g1 = sim.placeBuilding('olive_grove', 23, ey + 1).building;
  const g2 = sim.placeBuilding('olive_grove', 23, ey + 3).building;
  const g3 = sim.placeBuilding('olive_grove', 20, ey + 4).building;
  const gFar = sim.placeBuilding('olive_grove', 29, ey + 4).building;
  assert.ok(g1 && g2 && g3 && gFar);

  assert.equal(boostPress.groveBonus, 1.35, '3 Oliveraies voisines doivent donner exactement +135 %');
  assert.equal(boostPress.nearbyGroveCount, 3);
  assert.equal(basePress.groveBonus, 0, 'Les oliveraies éloignées ne doivent pas affecter basePress');
  assert.match(sim.getBuildingDiagnosis(g1), /alimente 1 Pressoir/i);
  assert.match(sim.getBuildingDiagnosis(gFar), /Aucun Pressoir à olives à portée/i);

  // Ajouter 2 jardins d'oliviers à portée : plafonné à +150 % (1.5)
  const j1 = sim.placeBuilding('garden', 19, ey + 1).building;
  const j2 = sim.placeBuilding('garden', 19, ey + 2).building;
  assert.ok(j1 && j2);
  assert.equal(computeOliveGroveBonus(sim, boostPress).bonus, 1.5, 'Le bonus total doit être plafonné à +150 %');

  // Démolir les 2 jardins pour comparer exactement +135 % vs 0 % en production réelle
  sim.demolishTile(j1.gx, j1.gy);
  sim.demolishTile(j2.gx, j2.gy);
  assert.equal(boostPress.groveBonus, 1.35);

  // Mesurer la production brute sur 30 secondes (sans livraison en débranchant temporairement l'entrepôt)
  sim.demolishTile(store.gx, store.gy);
  basePress.stock = 0;
  basePress.prodProgress = 0;
  boostPress.stock = 0;
  boostPress.prodProgress = 0;

  for (let i = 0; i < 121; i++) {
    sim.step(0.25);
  }

  assert.equal(basePress.stock, 5, `Pressoir sans oliveraie : 30.25s / 6s = 5 unités (obtenu: ${basePress.stock})`);
  assert.ok(
    boostPress.stock >= 11,
    `Pressoir avec 3 oliveraies (+135 %) doit produire >= 11 unités en 30.25s (obtenu: ${boostPress.stock})`
  );

  // Démolir les 3 oliveraies -> le bonus retombe dynamiquement à 0
  sim.demolishTile(g1.gx, g1.gy);
  sim.demolishTile(g2.gx, g2.gy);
  sim.demolishTile(g3.gx, g3.gy);
  assert.equal(boostPress.groveBonus, 0);
});

test('G3. Conservation stricte des ressources : agora_buyer ne détruit jamais le surplus', () => {
  const sim = new GameSimulation({ seed: DEFAULT_SEED });
  const ey = sim.entryTile.gy;
  sim.placeRoadLine(buildRoadLPath({ gx: 8, gy: ey }, { gx: 20, gy: ey }));
  setupBasicWorkforce(sim, ey, 2);

  // Retirer les habitants pour qu'aucune market_lady / oil_lady ne distribue aux maisons pendant le test
  const houses = sim.buildings.filter((b) => b.type === 'common_house');
  // Garder assez d'ouvriers mais rendre les maisons niv 2 (ni huile ni laine) et food=100
  houses[0].level = 2;
  houses[0].inhabitants = 16;
  houses[0].food = 100;
  houses[1].level = 2;
  houses[1].inhabitants = 16;
  houses[1].food = 100;

  const store = sim.placeBuilding('storehouse', 14, ey + 1).building;
  const agoraOil = sim.placeBuilding('agora_oil', 8, ey + 1).building;
  store.stocks.olive_oil = 12;
  agoraOil.stock = 7; // < buyThreshold (8), donc seulement 5 places libres sur 12 !

  const initialTotalOil = store.stocks.olive_oil + agoraOil.stock; // 19

  for (let i = 0; i < 160; i++) {
    sim.step(0.25);
  }

  const inWalkers = sim.walkers
    .filter((w) => w.resource === RESOURCE.OLIVE_OIL)
    .reduce((acc, w) => acc + (w.cargo || 0), 0);
  const finalTotalOil = store.stocks.olive_oil + agoraOil.stock + inWalkers;

  assert.equal(
    finalTotalOil,
    initialTotalOil,
    `Aucune goutte d’huile ne doit disparaître lors du ravitaillement d’Agora (initial=${initialTotalOil}, final=${finalTotalOil})`
  );
  assert.equal(agoraOil.stock + inWalkers, BUILDINGS.agora_oil.storageCap, 'L’étal doit avoir atteint sa capacité sans perte');
});

test('G4. Commerce Hellénique : tourniquet équitable (pas de famine), protection Entrepôt à l’import & bilan mensuel', () => {
  const sim = new GameSimulation({ seed: DEFAULT_SEED });
  const ey = sim.entryTile.gy;
  sim.placeRoadLine(buildRoadLPath({ gx: 8, gy: ey }, { gx: 20, gy: ey }));
  setupBasicWorkforce(sim, ey, 3);

  const post = sim.placeBuilding('trading_post', 16, ey - 3).building;
  const store = sim.placeBuilding('storehouse', 6, ey + 1).building;
  assert.ok(post && store);

  store.stocks.wool = 12;
  store.stocks.olive_oil = 12;

  // Activer Export sur Laine ET Huile en simultané
  sim.tradeTimer = 15.0;
  sim.setTradeOrder(RESOURCE.WOOL, 'export');
  assert.ok(sim.tradeTimer <= 2.0, 'Activer un ordre commercial doit accélérer l’arrivée de la caravane (<= 2s)');
  sim.setTradeOrder(RESOURCE.OLIVE_OIL, 'export');

  for (let i = 0; i < 400; i++) {
    sim.step(0.25);
    if (store.stocks.wool < 12 && store.stocks.olive_oil < 12) break;
  }

  assert.ok(store.stocks.wool < 12, 'De la Laine doit avoir été exportée');
  assert.ok(
    store.stocks.olive_oil < 12,
    'L’Huile d’olive doit aussi être exportée grâce au tourniquet (pas de famine par la Laine)'
  );

  // Import de Laine ne doit pas saturer le quai réservé à l'Huile ni au Marbre
  sim.setTradeOrder(RESOURCE.WOOL, 'import');
  sim.setTradeOrder(RESOURCE.OLIVE_OIL, 'none');
  store.stocks.wool = 18;
  store.stocks.olive_oil = 0;
  store.stocks.marble = 0;
  const accumBefore = sim.monthTaxesAccum;

  sim.executeTradeAtPost(post, {
    resource: RESOURCE.WOOL,
    mode: 'import',
    price: 16,
    cityName: 'Corinthe',
  });
  assert.equal(store.stocks.wool, 20, 'L’import de Laine doit s’arrêter à 20 (laissant 10 pour l’Huile et 10 pour le Marbre)');
  assert.equal(getStorehouseFreeSpaceFor(store, RESOURCE.OLIVE_OIL), 10);
  assert.equal(sim.monthTaxesAccum, accumBefore - 32, 'Le coût d’import doit être déduit du flux mensuel (lastMonthNet)');
});

test('G5. Barrage routier : les patrouilleurs ne naissent jamais sur la case barrée', () => {
  const sim = new GameSimulation({ seed: DEFAULT_SEED });
  const ey = sim.entryTile.gy;
  sim.placeRoadLine(buildRoadLPath({ gx: 8, gy: ey }, { gx: 14, gy: ey }));

  // Fontaine en (10, ey-2) touche les routes (10, ey) et (11, ey)
  const fountain = sim.placeBuilding('fountain', 10, ey - 2).building;
  assert.ok(fountain);
  // Poser un barrage en (11, ey)
  assert.equal(sim.placeBuilding('roadblock', 11, ey).ok, true);

  const adjRoads = [
    { gx: 10, gy: ey },
    { gx: 11, gy: ey },
  ];
  for (let i = 0; i < 40; i++) {
    const start = sim.pickPatrolStartRoad(adjRoads);
    assert.deepEqual(start, { gx: 10, gy: ey }, 'Le patrouilleur ne doit jamais apparaître sur le barrage (11,ey)');
  }
});

test('G6. Démolition d’un Entrepôt cible : conservation des cargaisons en cours et survie des acheteurs sur le retour', () => {
  const sim = new GameSimulation({ seed: DEFAULT_SEED });
  const ey = sim.entryTile.gy;
  sim.placeRoadLine(buildRoadLPath({ gx: 8, gy: ey }, { gx: 22, gy: ey }));
  setupBasicWorkforce(sim, ey, 3);

  const press = sim.placeBuilding('olive_press', 6, ey + 1).building;
  const store = sim.placeBuilding('storehouse', 18, ey + 1).building;
  press.stock = 4;

  // Faire partir un livreur d'huile vers l'Entrepôt
  let carrier = null;
  for (let i = 0; i < 20; i++) {
    sim.step(0.25);
    carrier = sim.walkers.find((w) => w.type === 'goods_carrier');
    if (carrier) break;
  }
  assert.ok(carrier && carrier.cargo === 4);
  assert.equal(press.stock, 0);

  // Démolir l'Entrepôt pendant le trajet aller
  sim.demolishTile(store.gx, store.gy);
  assert.equal(carrier.state, 'returning', 'Le livreur doit faire demi-tour vers le Pressoir au lieu de détruire sa cargaison');

  // Laisser rentrer le livreur
  for (let i = 0; i < 80; i++) {
    sim.step(0.25);
    if (!sim.walkers.includes(carrier)) break;
  }
  assert.ok(press.stock >= 4, `La cargaison d’huile doit être restituée au Pressoir (stock=${press.stock})`);

  // Maintenant tester une agora_buyer déjà sur le chemin du retour quand l'Entrepôt est démoli
  const store2 = sim.placeBuilding('storehouse', 18, ey + 1).building;
  store2.stocks.olive_oil = 8;
  const agora = sim.placeBuilding('agora_oil', 10, ey + 1).building;

  let buyer = null;
  for (let i = 0; i < 120; i++) {
    sim.step(0.25);
    buyer = sim.walkers.find((w) => w.type === 'agora_buyer' && w.state === 'returning' && w.cargo > 0);
    if (buyer) break;
  }
  assert.ok(buyer, 'Une acheteuse d’Agora doit être sur le retour avec de l’huile');
  const cargoCarried = buyer.cargo;

  sim.demolishTile(store2.gx, store2.gy);
  assert.ok(sim.walkers.includes(buyer), 'L’acheteuse déjà sur le retour ne doit PAS être supprimée');

  for (let i = 0; i < 80; i++) {
    sim.step(0.25);
    if (!sim.walkers.includes(buyer)) break;
  }
  assert.ok(agora.stock >= cargoCarried, 'L’huile déjà achetée doit bien arriver dans l’Agora');
});

test('G7. Pénurie de main-d’œuvre en Priorité 2 : la chaîne alimentaire (Blé) est servie avant le luxe/industrie', () => {
  const sim = new GameSimulation({ seed: DEFAULT_SEED });
  const ey = sim.entryTile.gy;
  sim.drachmae = 6000;
  sim.placeRoadLine(buildRoadLPath({ gx: 8, gy: ey }, { gx: 22, gy: ey }));

  // Une seule tente avec 8 habitants -> workforce = floor(8 * 0.65) = 5 ouvriers
  const h = sim.placeBuilding('common_house', 6, ey - 2).building;
  h.level = 1;
  h.inhabitants = 8;

  // Bâtir l'industrie AVANT l'alimentation pour vérifier le tri par priorité alimentaire
  const press = sim.placeBuilding('olive_press', 6, ey + 1).building;
  const sheep = sim.placeBuilding('sheep_farm', 9, ey + 1).building;
  const granary = sim.placeBuilding('granary', 12, ey + 1).building;
  const agoraFood = sim.placeBuilding('agora_food', 15, ey + 1).building;
  assert.ok(press && sheep && granary && agoraFood);

  sim.updateWorkforce();
  assert.ok(
    granary.workersAssigned >= 1 && agoraFood.workersAssigned >= 1,
    'En pénurie, Grenier et Agora (Nourriture) doivent recevoir des ouvriers en priorité'
  );
  assert.ok(
    granary.workersAssigned + agoraFood.workersAssigned >= press.workersAssigned + sheep.workersAssigned,
    'La chaîne alimentaire doit être privilégiée face aux ateliers de luxe en cas de pénurie'
  );
});

test('G8. Stabilité des Villas de l’Olympe (Niv. 6, 68 hab.) : aucune oscillation de nourriture', () => {
  const sim = new GameSimulation({ seed: DEFAULT_SEED });
  const ey = sim.entryTile.gy;
  sim.drachmae = 9000;
  sim.placeRoadLine(buildRoadLPath({ gx: 8, gy: ey }, { gx: 18, gy: ey }));
  sim.placeBuilding('roadblock', 18, ey);

  const villa = sim.placeBuilding('common_house', 8, ey - 2).building;
  villa.level = 6;
  villa.inhabitants = 68;
  villa.water = 100;
  villa.food = 90;
  villa.wool = 90;
  villa.oil = 90;
  villa.hygiene = 100;
  villa.culture = 100;
  villa.cultureTimers = { philosophy: 90, athletics: 90, drama: 90 };

  sim.placeBuilding('statue', 6, ey - 4);
  sim.placeBuilding('statue', 8, ey - 4);
  sim.placeBuilding('statue', 10, ey - 4);
  sim.placeBuilding('fountain', 10, ey - 2);
  sim.placeBuilding('maintenance_office', 12, ey - 2);
  sim.placeBuilding('infirmary', 14, ey - 2);
  sim.placeBuilding('college', 10, ey + 1);
  sim.placeBuilding('theater', 13, ey + 1);
  const agoraFood = sim.placeBuilding('agora_food', 6, ey + 1).building;
  const agoraWool = sim.placeBuilding('agora_wool', 8, ey + 1).building;
  const agoraOil = sim.placeBuilding('agora_oil', 16, ey + 1).building;
  const granary = sim.placeBuilding('granary', 16, ey - 3).building;
  const store = sim.placeBuilding('storehouse', 3, ey + 1).building;
  agoraFood.stock = 12;
  agoraWool.stock = 12;
  agoraOil.stock = 12;
  granary.stock = 32;
  store.stocks = { wool: 12, olive_oil: 12, marble: 0 };

  for (let i = 0; i < 400; i++) {
    sim.step(0.25);
    // Maintenir les stocks du grenier/entrepôt approvisionnés
    if (granary.stock < 16) granary.stock = 32;
    if (store.stocks.wool < 8) store.stocks.wool = 12;
    if (store.stocks.olive_oil < 8) store.stocks.olive_oil = 12;
  }

  assert.equal(villa.level, 6, `La Villa de l’Olympe doit rester stable au Niveau 6 (actuel: ${villa.level}, food=${villa.food.toFixed(1)})`);
  assert.equal(villa.inhabitants, 68);
});

test('G9. Sérialisation complète : cargaisons en transit, tradeOrderCursor, monthTaxesAccum & groveBonus restaurés', () => {
  const sim = new GameSimulation({ seed: DEFAULT_SEED });
  const ey = sim.entryTile.gy;
  sim.placeRoadLine(buildRoadLPath({ gx: 8, gy: ey }, { gx: 22, gy: ey }));
  setupBasicWorkforce(sim, ey, 3);

  const press = sim.placeBuilding('olive_press', 6, ey + 1).building;
  const grove = sim.placeBuilding('olive_grove', 9, ey + 1).building;
  const store = sim.placeBuilding('storehouse', 16, ey + 1).building;
  assert.ok(press && grove && store);
  assert.ok(press.groveBonus >= 0.45);

  // Mettre un livreur en transit avec 4 unités d'huile
  press.stock = 4;
  let carrier = null;
  for (let i = 0; i < 20; i++) {
    sim.step(0.25);
    carrier = sim.walkers.find((w) => w.type === 'goods_carrier');
    if (carrier) break;
  }
  assert.ok(carrier && carrier.cargo === 4);

  sim.tradeOrderCursor = 2;
  sim.monthTaxesAccum = 77;

  const saved = JSON.parse(JSON.stringify(sim.serialize()));
  const restored = GameSimulation.deserialize(saved);

  assert.equal(restored.tradeOrderCursor, 2);
  assert.equal(restored.monthTaxesAccum, 77);

  const rPress = restored.buildings.find((b) => b.type === 'olive_press');
  assert.ok(rPress);
  assert.ok(rPress.stock >= 4, `Les 4 unités d’huile en transit doivent être sauvegardées dans le Pressoir (obtenu: ${rPress.stock})`);
  assert.equal(rPress.groveBonus, press.groveBonus, 'groveBonus doit être recalculé à l’identique au chargement');
});

test('G10. Diagnostics exploitables pour tous les cas de blocage (Sanctuaire, Comptoir, Pressoir, Étal d’huile)', () => {
  const sim = new GameSimulation({ seed: DEFAULT_SEED });
  const ey = sim.entryTile.gy;
  sim.drachmae = 9000;
  sim.placeRoadLine(buildRoadLPath({ gx: 8, gy: ey }, { gx: 18, gy: ey }));

  // 1) Sanctuaire sans ouvriers -> signale manque d'ouvriers
  const sanct = sim.placeBuilding('sanctuary_athena', 10, ey - 3).building;
  sim.updateWorkforce();
  assert.match(sim.getBuildingDiagnosis(sanct), /aucun ouvrier/i);

  // 2) Comptoir sans ouvriers -> signale manque d'ouvriers
  const post = sim.placeBuilding('trading_post', 14, ey - 3).building;
  sim.updateWorkforce();
  assert.match(sim.getBuildingDiagnosis(post), /Aucun ouvrier/i);

  // 3) Comptoir sur route isolée de la route royale -> signale non relié à la route royale
  const h = sim.placeBuilding('common_house', 6, ey - 2).building;
  h.level = 4;
  h.inhabitants = 38;
  sim.placeBuilding('road', 24, ey);
  const isolatedPost = sim.placeBuilding('trading_post', 24, ey - 3).building;
  sim.updateWorkforce();
  assert.match(sim.getBuildingDiagnosis(isolatedPost), /route royale/i);

  // 4) Sanctuaire avec ouvriers mais sans Marbre en Entrepôt -> signale En attente de Marbre
  assert.match(sim.getBuildingDiagnosis(sanct), /En attente de Marbre/i);

  // 5) Pressoir même sous-staffé sans aucun Entrepôt -> doit avertir "Aucun Entrepôt bâti" !
  const press = sim.placeBuilding('olive_press', 6, ey + 1).building;
  const agoraOil = sim.placeBuilding('agora_oil', 10, ey + 1).building;
  // Réduire légèrement la main-d'œuvre pour forcer un effectif partiel
  h.inhabitants = 12;
  sim.updateWorkforce();
  assert.ok(press.workersAssigned > 0 && press.workersAssigned < press.workersNeeded);
  assert.match(sim.getBuildingDiagnosis(press), /Aucun Entrepôt bâti/i);
  assert.match(sim.getBuildingDiagnosis(agoraOil), /Étal vide.*Huile d’olive/i);

  // Vérifier que BUILDINGS.olive_grove est bien défini et propre
  assert.equal(BUILDINGS.olive_grove.category, 'industry');
  assert.equal(BUILDINGS.olive_grove.cost, 25);
});

test('G11. Anti-arbitrage commercial (import > export partout) & exclusion des entrepôts sans route', () => {
  // 1) Vérifier qu'aucun arbitrage infini n'existe sur aucune ressource
  for (const res of TRADABLE_RESOURCES) {
    const bestExp = getBestTradeOffer(res, 'export');
    const bestImp = getBestTradeOffer(res, 'import');
    if (bestExp && bestImp) {
      assert.ok(
        bestImp.price > bestExp.price,
        `Arbitrage détecté sur ${res}: import=${bestImp.price} <= export=${bestExp.price}`
      );
    }
  }

  // 2) Entrepôt & Grenier sans route ne doivent ni compter ni recevoir/exporter en commerce
  const sim = new GameSimulation({ seed: DEFAULT_SEED });
  const ey = sim.entryTile.gy;
  sim.placeRoadLine(buildRoadLPath({ gx: 8, gy: ey }, { gx: 22, gy: ey }));
  setupBasicWorkforce(sim, ey, 3);

  const post = sim.placeBuilding('trading_post', 16, ey - 3).building;
  const roadlessStore = sim.placeBuilding('storehouse', 16, ey + 6).building;
  assert.ok(post && roadlessStore);
  assert.equal(roadlessStore.hasRoadAccess, false);
  roadlessStore.stocks.marble = 10;

  assert.equal(sim.getCityStock(RESOURCE.MARBLE), 0, 'Un entrepôt sans route ne doit pas compter dans le stock commercial');
  assert.equal(sim.getCityFreeSpace(RESOURCE.OLIVE_OIL), 0, 'Un entrepôt sans route ne doit pas compter dans l’espace d’import');

  const drBefore = sim.drachmae;
  sim.executeTradeAtPost(post, { resource: RESOURCE.MARBLE, mode: 'export', price: 26, cityName: 'Delphes' });
  assert.equal(roadlessStore.stocks.marble, 10, 'Le commerce ne doit pas téléporter du marbre depuis un entrepôt sans route');
  assert.equal(sim.drachmae, drBefore);

  sim.executeTradeAtPost(post, { resource: RESOURCE.OLIVE_OIL, mode: 'import', price: 22, cityName: 'Delphes' });
  assert.equal(roadlessStore.stocks.olive_oil, 0, 'L’import ne doit pas téléporter de l’huile dans un entrepôt sans route');
  assert.equal(sim.drachmae, drBefore);
});

test('G12. Route rasant un olivier sauvage met à jour groveBonus & coupure de route renvoie le livreur avec sa cargaison', () => {
  const sim = new GameSimulation({ seed: DEFAULT_SEED });
  const ey = sim.entryTile.gy;
  sim.placeRoadLine(buildRoadLPath({ gx: 8, gy: ey }, { gx: 24, gy: ey }));
  setupBasicWorkforce(sim, ey, 3);

  const press = sim.placeBuilding('olive_press', 6, ey + 1).building;
  const store = sim.placeBuilding('storehouse', 20, ey + 1).building;
  assert.ok(press && store);

  // Nettoyer les arbres voisins puis injecter un unique olivier sauvage à portée (9, ey+2)
  for (let y = ey - 3; y <= ey + 6; y++) {
    for (let x = 3; x <= 12; x++) {
      const t = sim.getTile(x, y);
      if (t && t.terrain === TERRAIN.TREES) t.terrain = TERRAIN.GRASS;
    }
  }
  const treeTile = sim.getTile(9, ey + 2);
  treeTile.terrain = TERRAIN.TREES;
  treeTile.treeKind = 'olive';
  sim.recomputeGroveBonuses();
  assert.equal(press.groveBonus, 0.1, 'Un olivier sauvage voisin doit donner +10 %');

  // Poser une route sur cet olivier sauvage -> groveBonus doit retomber à 0 immédiatement
  assert.equal(sim.placeBuilding('road', 9, ey + 2).ok, true);
  assert.equal(press.groveBonus, 0, 'Tracer une route sur un olivier sauvage doit recalculer groveBonus immédiatement');

  // Envoyer un livreur d'huile puis couper la route entre le pressoir et l'entrepôt
  press.stock = 4;
  let carrier = null;
  for (let i = 0; i < 20; i++) {
    sim.step(0.25);
    carrier = sim.walkers.find((w) => w.type === 'goods_carrier' && w.state === 'outbound');
    if (carrier) break;
  }
  assert.ok(carrier && carrier.cargo === 4);

  // Couper la route en (15, ey) devant le livreur
  assert.equal(sim.demolishTile(15, ey).ok, true);
  assert.equal(carrier.state, 'returning', 'Le livreur bloqué par une coupure de route doit faire demi-tour');

  for (let i = 0; i < 120; i++) {
    sim.step(0.25);
    if (!sim.walkers.includes(carrier)) break;
  }
  assert.ok(press.stock >= 4, `La cargaison d’huile doit revenir au Pressoir après coupure de route (stock=${press.stock})`);
});

test('G13. Clamp du chargement livreur à l’espace cible & sauvegarde sans perte si producteur rempli', () => {
  const sim = new GameSimulation({ seed: DEFAULT_SEED });
  const ey = sim.entryTile.gy;
  sim.placeRoadLine(buildRoadLPath({ gx: 8, gy: ey }, { gx: 22, gy: ey }));
  setupBasicWorkforce(sim, ey, 3);

  const press = sim.placeBuilding('olive_press', 6, ey + 1).building;
  const store = sim.placeBuilding('storehouse', 18, ey + 1).building;
  assert.ok(press && store);

  // Ne laisser exactement que 2 places libres pour l'huile dans l'entrepôt (wool=20, marble=10, olive_oil=8 -> 38/40, free oil = 2)
  store.stocks = { wool: 20, olive_oil: 8, marble: 10 };
  assert.equal(getStorehouseFreeSpaceFor(store, RESOURCE.OLIVE_OIL), 2);

  press.stock = 8;
  let carrier = null;
  for (let i = 0; i < 20; i++) {
    sim.step(0.25);
    carrier = sim.walkers.find((w) => w.type === 'goods_carrier');
    if (carrier) break;
  }
  assert.ok(carrier, 'Un livreur doit partir livrer les 2 unités acceptables');
  assert.equal(carrier.cargo, 2, 'Le chargement doit être borné à l’espace libre cible (2) pour éviter un retour en surplus');

  // Tester serialize() quand un producteur est déjà rempli à 11/12 pendant qu'un livreur transporte 4 unités vers un entrepôt
  store.stocks = { wool: 0, olive_oil: 0, marble: 0 };
  press.stock = 11; // seulement 1 place libre dans le pressoir !
  carrier.cargo = 4;
  carrier.state = 'outbound';
  carrier.targetBuildingId = store.id;

  const saved = JSON.parse(JSON.stringify(sim.serialize()));
  const restored = GameSimulation.deserialize(saved);
  const rPress = restored.buildings.find((b) => b.type === 'olive_press');
  const rStore = restored.buildings.find((b) => b.type === 'storehouse');
  assert.equal(
    rPress.stock + rStore.stocks.olive_oil,
    15,
    `Aucune unité en transit ne doit être perdue même si le producteur est quasi plein (obtenu: ${rPress.stock} + ${rStore.stocks.olive_oil})`
  );
  assert.equal(rPress.stock, 15);
  assert.equal(rStore.stocks.olive_oil, 0);
});

test('G14. Main-d’œuvre Priorité 2 : la chaîne alimentaire (Blé) est dotée à 100 % avant les ateliers de luxe', () => {
  const sim = new GameSimulation({ seed: DEFAULT_SEED });
  const ey = sim.entryTile.gy;
  sim.drachmae = 8000;
  sim.placeRoadLine(buildRoadLPath({ gx: 8, gy: ey }, { gx: 24, gy: ey }));

  // 18 habitants -> workforce = floor(18 * 0.65) = 11 ouvriers
  const h = sim.placeBuilding('common_house', 6, ey - 2).building;
  h.level = 3;
  h.inhabitants = 18;

  // Grenier (6) + Agora nourriture (5) = 11 ouvriers requis en sous-passe 2a
  // Pressoir (8) + Bergerie (6) = 14 ouvriers en sous-passe 2b
  const press = sim.placeBuilding('olive_press', 6, ey + 1).building;
  const sheep = sim.placeBuilding('sheep_farm', 9, ey + 1).building;
  const granary = sim.placeBuilding('granary', 12, ey + 1).building;
  const agoraFood = sim.placeBuilding('agora_food', 15, ey + 1).building;
  assert.ok(press && sheep && granary && agoraFood);

  sim.updateWorkforce();
  assert.equal(granary.workersAssigned, 6, 'Le Grenier doit recevoir 100 % de ses ouvriers avant le luxe');
  assert.equal(agoraFood.workersAssigned, 5, 'L’Agora (Nourriture) doit recevoir 100 % de ses ouvriers avant le luxe');
  assert.equal(press.workersAssigned, 0, 'Le Pressoir ne doit pas diluer la chaîne alimentaire vitale');
  assert.equal(sheep.workersAssigned, 0, 'La Bergerie ne doit pas diluer la chaîne alimentaire vitale');
});

test('G15. Barrage posé en plein pas devant un patrouilleur : redirection immédiate sans traversée', () => {
  const sim = new GameSimulation({ seed: DEFAULT_SEED });
  const ey = sim.entryTile.gy;
  sim.placeRoadLine(buildRoadLPath({ gx: 8, gy: ey }, { gx: 14, gy: ey }));
  const fountain = sim.placeBuilding('fountain', 8, ey - 2).building;
  assert.ok(fountain);

  const w = sim.spawnPatrolWalker('water_carrier', { gx: 10, gy: ey }, fountain.id, 0);
  w.prevTile = { gx: 9, gy: ey };
  w.nextTile = { gx: 11, gy: ey };
  w.moveProgress = 0.4;

  // Poser un barrage exactement sur w.nextTile pendant le pas
  assert.equal(sim.placeBuilding('roadblock', 11, ey).ok, true);

  sim.updateWalker(w, 0.25);
  assert.notEqual(w.gx, 11, 'Le patrouilleur ne doit JAMAIS franchir un barrage posé devant lui en plein pas');
  if (w.nextTile) {
    assert.notEqual(w.nextTile.gx, 11, 'La nouvelle case cible ne doit pas être le barrage');
  }
});

test('G16. Sanctuaire achevé : libère tous ses ouvriers (workersNeeded=0, efficiency=1) en jeu et après chargement', () => {
  const sim = new GameSimulation({ seed: DEFAULT_SEED });
  const ey = sim.entryTile.gy;
  sim.placeRoadLine(buildRoadLPath({ gx: 8, gy: ey }, { gx: 20, gy: ey }));
  setupBasicWorkforce(sim, ey, 2);

  const athena = sim.placeBuilding('sanctuary_athena', 15, ey - 3).building;
  assert.ok(athena);
  assert.equal(athena.workersNeeded, 8, 'Pendant le chantier, le Sanctuaire mobilise 8 ouvriers');

  sim.deliverMarbleToSanctuary(athena, 6);
  sim.updateWorkforce();
  assert.equal(athena.completed, true);
  assert.equal(athena.workersNeeded, 0, 'Une fois achevé, le Sanctuaire libère ses ouvriers');
  assert.equal(athena.workersAssigned, 0);
  assert.equal(athena.efficiency, 1);

  const restored = GameSimulation.deserialize(JSON.parse(JSON.stringify(sim.serialize())));
  const rAthena = restored.buildings.find((b) => b.type === 'sanctuary_athena');
  assert.equal(rAthena.completed, true);
  assert.equal(rAthena.workersNeeded, 0);
  assert.equal(rAthena.efficiency, 1);
});

test('G17. Deux Comptoirs de commerce : cadence accélérée (9s) et caravanes concurrentes', () => {
  const sim = new GameSimulation({ seed: DEFAULT_SEED });
  const ey = sim.entryTile.gy;
  sim.placeRoadLine(buildRoadLPath({ gx: 8, gy: ey }, { gx: 26, gy: ey }));
  setupBasicWorkforce(sim, ey, 3);

  const post1 = sim.placeBuilding('trading_post', 16, ey - 3).building;
  const post2 = sim.placeBuilding('trading_post', 20, ey - 3).building;
  const store = sim.placeBuilding('storehouse', 6, ey + 1).building;
  assert.ok(post1 && post2 && store);

  store.stocks.wool = 16;
  store.stocks.olive_oil = 8;
  sim.setTradeOrder(RESOURCE.WOOL, 'export');
  sim.setTradeOrder(RESOURCE.OLIVE_OIL, 'export');

  sim.tradeTimer = 0;
  sim.step(0.25);
  assert.ok(
    sim.tradeTimer <= 9.0,
    `Avec 2 Comptoirs actifs, la cadence doit être réduite à <= 9s (obtenu: ${sim.tradeTimer})`
  );

  // Faire avancer suffisamment pour qu'une 2e caravane parte pendant que la 1re est encore en route
  let maxConcurrent = 0;
  for (let i = 0; i < 80; i++) {
    sim.step(0.25);
    const activeCaravans = sim.walkers.filter((w) => w.type === 'trade_caravan').length;
    if (activeCaravans > maxConcurrent) maxConcurrent = activeCaravans;
  }
  assert.ok(maxConcurrent >= 2, `2 Comptoirs doivent permettre >= 2 caravanes simultanées (max=${maxConcurrent})`);
});

test('G18. Diagnostics propres : Blé plein ne ment pas sur l’export, Agora en patrouille non vide, zéro emoji brut', () => {
  const sim = new GameSimulation({ seed: DEFAULT_SEED });
  const ey = sim.entryTile.gy;
  sim.drachmae = 9000;
  sim.placeRoadLine(buildRoadLPath({ gx: 8, gy: ey }, { gx: 26, gy: ey }));
  setupBasicWorkforce(sim, ey, 3);

  // 1) Ferme de blé reliée à un Grenier plein -> ne doit PAS conseiller d'exporter le Blé
  let farmPos = null;
  for (let y = ey + 5; y <= ey + 45 && !farmPos; y++) {
    for (let x = 14; x <= 65 && !farmPos; x++) {
      if (sim.canPlaceBuilding('wheat_farm', x, y).ok) farmPos = { gx: x, gy: y };
    }
  }
  assert.ok(farmPos);
  sim.placeRoadLine(buildRoadLPath({ gx: 26, gy: ey }, { gx: farmPos.gx + 1, gy: ey }));
  sim.placeRoadLine(buildRoadLPath({ gx: farmPos.gx + 1, gy: ey }, { gx: farmPos.gx + 1, gy: farmPos.gy - 1 }));
  const farm = sim.placeBuilding('wheat_farm', farmPos.gx, farmPos.gy).building;
  const granary = sim.placeBuilding('granary', 6, ey + 1).building;
  granary.stocks.wheat = BUILDINGS.granary.storageCap;
  granary.stock = BUILDINGS.granary.storageCap;
  farm.stock = 8;
  sim.updateWorkforce();

  const farmDiag = sim.getBuildingDiagnosis(farm);
  assert.doesNotMatch(farmDiag, /exportez/i, `Le diagnostic Blé plein ne doit pas suggérer d’exporter le Blé: "${farmDiag}"`);
  assert.match(farmDiag, /Grenier plein/i);

  // 2) Agora avec stock interne = 0 mais vendeuse en patrouille avec 4 unités -> ne doit PAS dire "Étal vide"
  const agoraOil = sim.placeBuilding('agora_oil', 10, ey + 1).building;
  agoraOil.stock = 0;
  const lady = sim.spawnPatrolWalker('oil_lady', { gx: 10, gy: ey }, agoraOil.id, 4, RESOURCE.OLIVE_OIL);
  agoraOil.activeWalkerId = lady.id;
  sim.updateWorkforce();
  const agoraDiag = sim.getBuildingDiagnosis(agoraOil);
  assert.doesNotMatch(agoraDiag, /Étal vide/i, `Ne doit pas afficher "Étal vide" pendant qu’une vendeuse porte 4 unités: "${agoraDiag}"`);

  // 3) Comptoir sans ordre actif -> aucun emoji brut ⛵
  const post = sim.placeBuilding('trading_post', 16, ey - 3).building;
  sim.updateWorkforce();
  const postDiag = sim.getBuildingDiagnosis(post);
  assert.equal(postDiag.includes('⛵'), false, 'Aucun emoji brut ⛵ dans getBuildingDiagnosis');
});

test('G19. Carte 160×160 : bancs de poissons (hasFish) & hardes de gibier (hasGame) déterministes', () => {
  const simA = new GameSimulation({ seed: DEFAULT_SEED });
  const simB = new GameSimulation({ seed: DEFAULT_SEED });
  assert.equal(simA.width, 160);
  assert.equal(simA.height, 160);

  const fishTilesA = simA.tiles.filter((t) => t.hasFish);
  const gameTilesA = simA.tiles.filter((t) => t.hasGame);
  const fishTilesB = simB.tiles.filter((t) => t.hasFish);
  const gameTilesB = simB.tiles.filter((t) => t.hasGame);

  assert.ok(fishTilesA.length >= 16 && fishTilesA.length <= 28, `Attendu ~18-25 bancs de poissons, obtenu ${fishTilesA.length}`);
  assert.ok(gameTilesA.length >= 16 && gameTilesA.length <= 28, `Attendu ~18-25 hardes de gibier, obtenu ${gameTilesA.length}`);
  assert.deepEqual(
    fishTilesA.map((t) => [t.gx, t.gy]),
    fishTilesB.map((t) => [t.gx, t.gy]),
    'Les bancs de poissons doivent être 100 % déterministes'
  );
  assert.deepEqual(
    gameTilesA.map((t) => [t.gx, t.gy]),
    gameTilesB.map((t) => [t.gx, t.gy]),
    'Les hardes de gibier doivent être 100 % déterministes'
  );
  for (const ft of fishTilesA) {
    assert.ok(ft.terrain === TERRAIN.COAST || ft.terrain === TERRAIN.WATER);
  }
  for (const gt of gameTilesA) {
    assert.equal(gt.terrain, TERRAIN.GRASS);
  }
});

test('G20. Pêche (fishery) & Chasse (hunting_lodge) : règles de placement, production, livraison au Grenier & Agora', () => {
  const sim = new GameSimulation({ seed: DEFAULT_SEED });
  const ey = sim.entryTile.gy;
  sim.drachmae = 12000;

  // Refus en pleine plaine dégagée
  const badFish = sim.canPlaceBuilding('fishery', 10, ey - 3);
  assert.equal(badFish.ok, false);
  assert.equal(badFish.reason, 'Bord de mer ou rivage adjacent requis');

  const badHunt = sim.canPlaceBuilding('hunting_lodge', 10, ey - 3);
  assert.equal(badHunt.ok, false);
  assert.equal(badHunt.reason, 'Forêt ou gibier requis à proximité (≤ 5 tuiles)');

  // Trouver un emplacement valide de fishery près d'un banc de poissons et un hunting_lodge près d'une harde
  let fishPos = null;
  for (const ft of sim.tiles) {
    if (!ft.hasFish) continue;
    for (let dy = -3; dy <= 3 && !fishPos; dy++) {
      for (let dx = -3; dx <= 3 && !fishPos; dx++) {
        const gx = ft.gx + dx;
        const gy = ft.gy + dy;
        if (sim.canPlaceBuilding('fishery', gx, gy).ok) {
          fishPos = { gx, gy };
        }
      }
    }
    if (fishPos) break;
  }
  assert.ok(fishPos, 'Un emplacement valide de Quai de pêche près d’un banc de poissons doit exister');

  let huntPos = null;
  for (const gt of sim.tiles) {
    if (!gt.hasGame) continue;
    for (let dy = -3; dy <= 3 && !huntPos; dy++) {
      for (let dx = -3; dx <= 3 && !huntPos; dx++) {
        const gx = gt.gx + dx;
        const gy = gt.gy + dy;
        if (gx < 6 || gx > sim.width - 14 || gy < 6 || gy > sim.height - 8) continue;
        if (sim.canPlaceBuilding('hunting_lodge', gx, gy).ok) {
          huntPos = { gx, gy };
        }
      }
    }
    if (huntPos) break;
  }
  assert.ok(huntPos, 'Un emplacement valide de Pavillon de chasse près d’une harde doit exister');

  // Construire un petit village autour du Pavillon de chasse avec un Grenier et une Agora
  const granaryX = Math.max(2, Math.min(sim.width - 5, huntPos.gx + 3));
  const granaryY = Math.max(2, Math.min(sim.height - 5, huntPos.gy));
  // Dégager si besoin pour le test
  for (let y = huntPos.gy - 4; y <= huntPos.gy + 6; y++) {
    for (let x = huntPos.gx - 4; x <= huntPos.gx + 10; x++) {
      const t = sim.getTile(x, y);
      if (t && (t.terrain === TERRAIN.ROCK || t.terrain === TERRAIN.MARBLE || t.terrain === TERRAIN.WATER || t.terrain === TERRAIN.COAST)) {
        t.terrain = TERRAIN.GRASS;
      }
    }
  }

  const roadY = huntPos.gy - 1;
  sim.placeRoadLine(buildRoadLPath({ gx: huntPos.gx - 2, gy: roadY }, { gx: huntPos.gx + 8, gy: roadY }));

  const house = sim.placeBuilding('common_house', huntPos.gx - 2, roadY - 2).building;
  house.level = 3;
  house.inhabitants = 26;
  house.water = 100;
  house.food = 10;

  const lodge = sim.placeBuilding('hunting_lodge', huntPos.gx, huntPos.gy).building;
  const granary = sim.placeBuilding('granary', granaryX, granaryY).building;
  const agora = sim.placeBuilding('agora_food', granaryX + 3, granaryY).building;
  assert.ok(lodge && granary && agora);
  assert.equal(lodge.resourceBonus, 0.35, 'Le Pavillon de chasse près d’une harde doit avoir +35 % de bonus');

  // Placer aussi la fishery pour vérifier son bonus
  const fishery = sim.placeBuilding('fishery', fishPos.gx, fishPos.gy).building;
  assert.ok(fishery);
  assert.equal(fishery.resourceBonus, 0.35, 'Le Quai de pêche près d’un banc de poissons doit avoir +35 % de bonus');

  // Simuler pour que le chasseur livre du gibier au Grenier et que l'Agora nourrisse la maison
  for (let i = 0; i < 240; i++) {
    sim.step(0.25);
  }
  assert.ok(sim.stats.totalGameProduced > 0, 'Le Pavillon de chasse doit produire du gibier');
  assert.ok(house.food > 20, `L’Agora (Nourriture) doit nourrir la maison avec du gibier (food=${house.food})`);
});

test('G21. Statistiques : stats.unemployed exact', () => {
  const sim = new GameSimulation({ seed: DEFAULT_SEED });
  const ey = sim.entryTile.gy;
  sim.placeRoadLine(buildRoadLPath({ gx: 8, gy: ey }, { gx: 20, gy: ey }));
  const h = sim.placeBuilding('common_house', 6, ey - 2).building;
  h.level = 4;
  h.inhabitants = 38; // workforce = floor(38 * 0.65) = 24
  sim.placeBuilding('fountain', 10, ey - 2); // 4 workers
  sim.updateWorkforce();

  assert.equal(sim.stats.workforce, 24);
  assert.equal(sim.stats.workersEmployed, 4);
  assert.equal(sim.stats.unemployed, 20);
});

test('G22. Stress-test consommation & transport : 10 maisons Niv. 4–6 nourries par 1 Agora + Grenier à 30 tuiles', () => {
  const sim = new GameSimulation({ seed: DEFAULT_SEED });
  const ey = sim.entryTile.gy;
  sim.drachmae = 20000;

  // Longue route vers le Grenier distant (30 tuiles) + boucle de quartier classique Zeus
  sim.placeRoadLine(buildRoadLPath({ gx: 4, gy: ey }, { gx: 48, gy: ey }));
  sim.placeRoadLine(buildRoadLPath({ gx: 7, gy: ey - 3 }, { gx: 15, gy: ey - 3 }));
  sim.placeRoadLine(buildRoadLPath({ gx: 7, gy: ey - 3 }, { gx: 7, gy: ey }));
  sim.placeRoadLine(buildRoadLPath({ gx: 15, gy: ey - 3 }, { gx: 15, gy: ey }));
  // Barrages routiers à x=6 et x=16 pour confiner la vendeuse d'Agora dans la boucle des 10 maisons
  assert.equal(sim.placeBuilding('roadblock', 6, ey).ok, true);
  assert.equal(sim.placeBuilding('roadblock', 16, ey).ok, true);

  // 10 maisons Niv. 4–5 (5 au nord de la boucle, 5 au sud)
  const houses = [];
  const xs = [7, 9, 11, 13, 15];
  for (let i = 0; i < xs.length; i++) {
    const x = xs[i];
    const hn = sim.placeBuilding('common_house', x, ey - 5).building;
    const hs = sim.placeBuilding('common_house', x, ey + 1).building;
    for (const h of [hn, hs]) {
      h.level = i < 4 ? 4 : 5;
      h.inhabitants = h.level === 4 ? 38 : 52;
      h.water = 100;
      h.food = 95;
      h.wool = 100;
      h.oil = 100;
      h.hygiene = 100;
      h.culture = 100;
      h.cultureTimers = { philosophy: 100, athletics: 100, drama: 100 };
      houses.push(h);
    }
  }

  // Services au cœur de la boucle (Agora à x=10, ey-2)
  sim.placeBuilding('fountain', 8, ey - 2);
  sim.placeBuilding('maintenance_office', 12, ey - 2);
  const agora = sim.placeBuilding('agora_food', 10, ey - 2).building;
  agora.stock = 16;

  // Grenier distant à x=40 (30 tuiles de l'Agora en x=10)
  const granary = sim.placeBuilding('granary', 40, ey + 1).building;
  assert.ok(granary);
  granary.stocks = { wheat: 30, fish: 10, game: 8 };
  granary.stock = 48;

  // Maintenir le grenier approvisionné et vérifier qu'aucune maison ne régresse sur 180 s
  for (let i = 0; i < 720; i++) {
    if (granary.stock < 24) {
      granary.stocks.wheat += 20;
      granary.stock += 20;
    }
    for (const h of houses) {
      h.water = 100;
      h.wool = 100;
      h.oil = 100;
      h.hygiene = 100;
      h.culture = 100;
      h.cultureTimers = { philosophy: 100, athletics: 100, drama: 100 };
      h.appeal = 15;
    }
    sim.step(0.25);
  }

  const regressed = houses.filter((h) => h.level < 4);
  assert.equal(
    regressed.length,
    0,
    `Aucune des 10 maisons ne doit régresser sous Niv. 4 (régressions: ${regressed.length}, minFood=${Math.min(...houses.map((h) => h.food)).toFixed(1)})`
  );
});

test('G23. Compatibilité cross-version : chargement propre d’une sauvegarde v2 80×80 avec bâtiment inconnu & grenier legacy', () => {
  const legacySim = new GameSimulation({ seed: DEFAULT_SEED, width: 80, height: 80 });
  const ley = legacySim.entryTile.gy;
  legacySim.placeBuilding('common_house', 6, ley - 2);
  const g = legacySim.placeBuilding('granary', 6, ley + 1).building;
  g.stocks = { wheat: 19, fish: 0, game: 0 };
  g.stock = 19;

  const v2Data = legacySim.serialize();
  v2Data.version = 2;
  delete v2Data.mapWidth;
  delete v2Data.mapHeight;
  delete v2Data.mapSize;
  // Simuler un ancien grenier sans objet stocks + un bâtiment inconnu
  const rawG = v2Data.buildings.find((b) => b.type === 'granary');
  rawG.stocks = null;
  rawG.stock = 19;
  v2Data.buildings.push({ id: 9999, type: 'obsolete_monument', gx: 10, gy: 10 });

  const restored = GameSimulation.deserialize(v2Data);
  assert.equal(restored.width, 80);
  assert.equal(restored.height, 80);
  assert.equal(restored.buildings.length, 2, 'Le bâtiment inconnu doit être ignoré sans crash');
  const restoredG = restored.buildings.find((b) => b.type === 'granary');
  assert.equal(restoredG.stock, 19);
  assert.equal(restoredG.stocks.wheat, 19);
  assert.equal(restoredG.stocks.fish, 0);
  assert.equal(restoredG.stocks.game, 0);
});
