# Journal de Boucle — Olympia : Le Maître de l'Olympe

Ce fichier trace l'avancement itération par itération entre **Agent 1 (Analyste, QA & Game Designer)** et **Agent 2 (Développeur)**.

---

## Itération #1 — Initialisation, Architecture & Fondation Jouable
- **Date** : 2026-11-26
- **Statut** : Implémenté & Validé par Agent 2 (Développeur Senior & Artiste Isométrique)
- **Audit initial** : Dépôt vierge, Node.js `v22.23.5` disponible.
- **Next Step #1 livré** :
  - Architecture ES Modules zéro-dépendance créée : `package.json`, `index.html`, `style.css`, `src/main.js`, `src/data/{constants,buildings,walkers}.js`, `src/engine/{rng,mapGen,pathfinding,simulation}.js`, `src/render/{iso,palette,sprites,renderer}.js`, `src/ui/{input,hud}.js`, `scripts/bundle.mjs`, `tests/core.test.mjs`.
  - Carte isométrique méditerranéenne `36×36` déterministe (`seed=4201`) avec Mer Égée animée, plages de sable, vallée fertile, collines de calcaire & marbre, cyprès/oliviers et route royale pré-construite `(0,14)→(5,14)`.
  - 11 bâtiments/outils (`road`, `roadblock`, `common_house`, `wheat_farm`, `granary`, `agora_food`, `fountain`, `maintenance_office`, `tax_office`, `garden`, `statue`) + Sélection & Démolition (clic ou glisser, protection `entryTile`).
  - 7 types de promeneurs animés (`immigrant`, `water_carrier`, `market_lady`, `agora_buyer`, `wheat_carrier`, `maintainer`, `tax_collector`) avec patrouille respectant les barrages routiers et trajets BFS dirigés les traversant, plus résilience complète à la démolition de routes.
  - Évolution complète des maisons Niv. 0→4 (Terrain réservé → Tente → Cabane → Maison de briques → Résidence crétoise) avec visuels isométriques distincts, chaîne blé→Grenier→Agora, maintenance/ruines, impôts flottants et calendrier attique.
  - HUD marbre/bronze/terre cuite/bleu égéen (barre supérieure, menu construction par catégories avec icônes SVG, inspecteur bâtiment & promeneur avec diagnostics du Conseiller, journal).
- **Vérifications QA** :
  - `node --test tests/*.test.mjs` : **8/8 tests passés** (déterminisme carte, aller-retour `iso.js`, placement/trésorerie, pathfinding/roadblocks, simulation end-to-end 180s jusqu'à Résidence crétoise Niv.4 + impôts + maintenance, résilience démolition de route, validation bundle, rendu headless complet).
  - `node scripts/bundle.mjs` : `dist/olympia-zeus.html` généré (14 modules, 156,1 Ko, 0 dépendance/URL externe, 0 `import`/`export` résiduel, validé par `new vm.Script` et `node --check`).
- **Rapport détaillé** : `docs/iteration_report.md`

---

## Itération #2 — Audit QA, Corrections & L'Âge d'Or de la Polis
- **Date** : 2026-11-26
- **Statut** : Implémenté & Validé par Agent 2 (Développeur Senior & Artiste Isométrique)
- **Audit & Stress-tests initiaux (Agent 1)** : 8/8 passés, soak-test 1 000s, 7 groupes de bugs identifiés (B1–B7).
- **Corrections B1 à B7 livrées** :
  - **B1** : Helper unifié `localToScreen(b, lx, ly, cam)` dans `src/render/sprites.js` supprimant le décalage `+0.5` tuile sur tous les détails internes de bâtiments.
  - **B2** : `updateWorkforce()` n'affecte la main-d'œuvre qu'aux bâtiments ayant `hasRoadAccess === true` ; badge distinctif ambre `⊘` affiché sur les bâtiments déconnectés de la route.
  - **B3** : Pied fixe `#inspector-footer` hors de `#inspector-body` + garde-fou d'égalité HTML pour ne jamais avaler les clics sur Démolir/Déblayer lors du refresh 4 Hz.
  - **B4** : Distinction `ok && !w.nextTile` vs `!ok` (zéro téléportation si route coupée) + `dispatchCooldown` (`1.5s`) sur producteurs et Agoras contre le spam BFS.
  - **B5** : Blocage de `growthProgress` en régression ou sans route, plancher de dette `-500 Dr`, alertes de trésorerie trimestrielles, badge `En ruines` sur les maisons.
  - **B6** : Masquage du fantôme de pose lorsque le curseur survole un panneau HUD + réinitialisation clavier/souris sur `window.blur`.
  - **B7** : Tri topologique isométrique exact `sortIsometricItems()` par boîtes englobantes dans `src/render/renderer.js`.
- **Next Step #2 livré ("L'Âge d'Or de la Polis")** :
  - 3 nouvelles ressources (`wool`, `olive_oil`, `marble`) + **10 nouveaux bâtiments** : `sheep_farm` (moutons animés), `olive_press`, `marble_quarry`, `storehouse` multi-ressources (32 cap., 4 quais visuels), `agora_wool`, `agora_oil`, `infirmary`, `college`, `gymnasium`, `theater` (hémicycle marbre), répartis en 6 onglets avec icônes SVG.
  - **7 nouveaux promeneurs** animés : `goods_carrier` (ballot/amphore/bloc marbre), `wool_lady`, `oil_lady`, `healer`, `philosopher`, `athlete`, `actor`.
  - **Maisons Niveaux 5 & 6** (*Demeure athénienne* & *Villa de l'Olympe*) avec sprites isométriques distincts, hygiène, culture & 3 disciplines actives (Philosophie / Athlétisme / Théâtre).
  - **6 Filtres visuels (Overlays)** (`src/render/overlays.js`, raccourcis `F1`–`F6` / `V`) : Normal, Eau, Entretien, Attrait, Culture & Santé, Impôts.
  - **Minimap interactive isométrique** (`src/render/minimap.js`) + barre supérieure multi-ressources & tendance mensuelle de trésorerie (`+/-X/m`).
- **Vérifications QA** :
  - `node --test tests/*.test.mjs` : **13/13 tests passés** (`588 ms`, 0 échec), incluant Tests 9–13 (B2/B4, artisanat & entrepôt, Villa de l'Olympe Niv. 6, B1/B7 + rendu headless des 6 overlays & minimap, dette `-500 Dr` & régression).
  - `node scripts/bundle.mjs` : `dist/olympia-zeus.html` regénéré (**16 modules**, **222,3 Ko**, 0 dépendance/URL externe, 0 `import`/`export` résiduel, validé par `new vm.Script` et `node --check`).
- **Rapport détaillé** : `docs/iteration_report.md`

---

## Itération #3 — Audit QA Itération 2, Corrections & Le Panthéon de l'Olympe
- **Date** : 26 novembre 2026
- **Statut** : Implémenté & Validé par Agent 2 (Développeur Senior & Artiste Isométrique)
- **Audit & Stress-tests initiaux (Agent 1)** : 13/13 passés, 5 bugs ciblés (C1–C5).
- **Corrections C1 à C5 livrées** :
  - **C1** : `wool_lady` restreinte aux maisons `level >= 3`, `oil_lady` restreinte aux maisons `level >= 4` (`src/engine/simulation.js`).
  - **C2** : `#overlay-bar` repositionnée en haut-centre sous `#top-bar` (`top: 74px; left: 50%; transform: translateX(-50%)`), supprimant tout chevauchement avec l'inspecteur et la minimap sur 1280px.
  - **C3** : Seuil d'élagage de `sortIsometricItems()` relevé de `6.5` à `10.5` dans `src/render/renderer.js` pour le tri exact des Sanctuaires `4×4`.
  - **C4** : Cache hors-écran par `sim.mapVersion` + `ctx.clip()` sur le losange dans `src/render/minimap.js` ; pilule marbre encadrée derrière `Attrait : +X.X` dans `src/render/overlays.js`.
  - **C5** : Nettoyage complet de `activeWalkerId`, `activeBuyerId`, `blessedTimer` et retrait des promeneurs orphelins lors du passage `b.ruined = true`.
- **Next Step #3 livré ("Le Panthéon de l'Olympe, Commerce Hellénique & Campagne")** :
  - **Panthéon Olympien** : `sanctuary_zeus` (`4×4`, 8 Marbre, unique) & `sanctuary_athena` (`3×3`, 6 Marbre, unique) construits en 4 étapes visuelles par `sanctuary_builder`. Une fois achevés, **Zeus** (`god_zeus`, halo doré + foudre) et **Athéna** (`god_athena`, halo + égide + chouette) marchent dans la cité et bénissent maisons et ateliers (`blessedTimer`, étincelles dorées/azur, +35 % impôts, +40 % / +50 % production, culture 100 %).
  - **Commerce Hellénique** : `src/data/trade.js` (Sparte, Athènes, Corinthe, Delphes), bâtiment `trading_post` (`3×3`), caravanes marchandes `trade_caravan` Export/Import depuis la route royale, et modal **Carte de la Grèce** (SVG vectoriel inline + gestionnaire d'ordres, raccourci `T`).
  - **Objectifs & Victoire** : 4 objectifs d'épisode (« La Naissance d'Olympia ») suivis en direct (`🏆 X/4`, raccourci `O`) + **Bannière de Victoire** avec mode libre ou Nouvelle Cité.
  - **Sauvegarde/Chargement & Audio Lyre** : `sim.serialize()` / `GameSimulation.deserialize()`, boutons `💾 / 📂 / 🔄` (`localStorage` `olympia_zeus_save_v1`) et synthétiseur Web Audio dorien `src/ui/audio.js` (`LyreAudio`, bouton `🔊/🔇` raccourci `M`).
- **Vérifications QA finales** :
  - `node --test tests/*.test.mjs` : **18/18 tests passés** (`791 ms`, 0 échec), incluant Tests 14–18 (C1/C3, Sanctuaire de Zeus + bénédictions + unicité, Commerce Export/Import, Objectifs/Victoire + aller-retour JSON Save/Load, rendu headless complet des 4 étapes de Sanctuaires/Dieux/Audio Lyre + bundle final).
  - `node scripts/bundle.mjs` : `dist/olympia-zeus.html` généré (**18 modules**, **288,9 Ko**, 0 dépendance/URL externe, 0 `import`/`export` résiduel, validé par `new vm.Script` et `node --check`).
- **Rapport détaillé** : `docs/iteration_report.md`

---

## Itération #4 (Boucle 1 / 3) — Carte Hellénique 80×80 & Refonte Visuelle du Monde
- **Date** : 26 novembre 2026
- **Statut** : Implémenté & Validé par Agent 2 (Développeur Senior & Artiste Isométrique)
- **Corrections D1 à D6 livrées** :
  - **D1** : `CAMERA_LIMITS` élargi à `{ minZoom: 0.35, maxZoom: 2.0 }` dans `src/data/constants.js` ; `clampCamera()` dynamique depuis `sim.width/height` + `HALF_W/HALF_H` avec marge `±180 px`, `centerCamera()` sur `sim.startFocusTile` à `zoom = 0.9`, et `panSpeed = 540 / Math.max(0.35, cam.zoom)` dans `src/ui/input.js`.
  - **D2** : Frustum culling analytique strict `getVisibleTileBounds(sim, cam, padTiles)` dans `src/render/iso.js` (réexporté par `src/render/renderer.js`), appliqué aux tuiles terrain, à l'overlay `appeal` (`src/render/overlays.js`), et filtrage viewport des bâtiments/promeneurs avant `sortIsometricItems()` (`< 1 000` tuiles parcourues à `1280×720` contre `6 400` sans culling).
  - **D3** : Minimap `src/render/minimap.js` recalibrée pour `80×80` (`canvas 210×210`, `dotW`/`dotH` nets, import `HALF_W`/`HALF_H`, 4 nuances de profondeur marine, cache hors-écran par `sim.mapVersion`).
  - **D4** : BFS `findRoadPath()` optimisé sur indices entiers (`Int32Array`, `maxVisited = 2500`) dans `src/engine/pathfinding.js` (chemin 60 tuiles en `< 1 ms`).
  - **D5** : Sérialisation `version: 2` avec `width` et `height` dans `src/engine/simulation.js` + rejet propre des anciennes sauvegardes `version: 1` ou `36×36`.
  - **D6** : Tests 3–18 de `tests/core.test.mjs` adaptés aux coordonnées dynamiques relatives à `sim.entryTile`.
- **Chantier A — Carte Hellénique `80×80` (`src/data/constants.js`, `src/engine/mapGen.js`)** :
  - `MAP_WIDTH = 80`, `MAP_HEIGHT = 80`, `GRID_SIZE = 80` (`6 400` tuiles, ~5× la surface précédente), déterministe par `seed`.
  - Géographie hellénique : grande baie égéenne au Sud/Sud-Est, péninsule panoramique, crique portuaire, 3 îlots méditerranéens, vaste vallée fertile alluviale (~250 tuiles), 3 massifs calcaires & gisements de marbre du Pentélique (`elevation ∈ {1, 2, 3}` lissée), bosquets organiques, vaste plaine de départ dégagée avec route royale `(0,36)→(8,36)` et `startFocusTile = (14,36)`.
  - Métadonnées précalculées par tuile : `noise`, `tint`, `moisture`, `waterDepth` (1..4 par BFS), `coastMask`, `landWaterMask`, `rockMask`, `rockConnMask`, `detailSeed`.
- **Chantier B — Refonte Visuelle Terrain, Mer, Rivages, Relief 3D, Végétation & Routes (`src/render/palette.js`, `src/render/sprites.js`)** :
  - Palette méditerranéenne chaude & lumineuse (soleil NO -> ombre SE), interpolation chromatique continue des prairies (`GRASS_STOPS`) sans aucun quadrillage ni damier visible, micro-textures peintes (touffes d'herbe, fleurs sauvages, galets, sillons fertiles doux, sable humide).
  - Mer Égée à 4 profondeurs (`#46b6c9` → `#145382`), transitions côtières auto-tuilées par `coastMask` (sable immergé turquoise + vagues d'écume blanche animées épousant le littoral) et reflets solaires scintillants.
  - Relief 3D isométrique en gradins (1 à 3 strates) fusionné par `rockConnMask`/`rockMask`, fissures calcaires, veines et éclats nacrés du marbre du Pentélique.
  - Cyprès élancés multicouches (4 strates + ombre directionnelle), oliviers au tronc noueux & grappes argentées, buissons de maquis, placements variés par `detailSeed` et LOD propre sous `zoom < 0.50`.
  - Routes antiques pavées (dalles calcaires chaudes, accotements de poussière, carrefours en placette) épousant `roadMask`, propylée dorique à l'entrée royale et barrages grecs à balustrade terre cuite/bronze + bouclier solaire doré.
- **Vérifications QA finales** :
  - `node --test tests/*.test.mjs` : **22/22 tests passés** (`1 571 ms`, 0 échec), incluant Tests 19–22 (biomes & métadonnées `80×80`, frustum culling + caméra + perf BFS, sérialisation v2 + garde-fou `36×36`, rendu headless complet `80×80` sur 4 panoramas × 3 zooms + 16 masques routiers).
  - `node scripts/bundle.mjs` : `dist/olympia-zeus.html` généré (**18 modules**, **326,5 Ko**, 0 dépendance/URL externe, validé par `new vm.Script`) et copié vers l'artefact `olympia_zeus.html`.
- **Rapport détaillé** : `docs/iteration_report.md`

---

## Itération #5 (Boucle 2 / 3) — Audit QA Itération 4 & Refonte Architecturale Complète (Bâtiments, Maisons Niv. 0→6, Sanctuaires & Promeneurs)
- **Date** : 26 novembre 2026
- **Statut** : Analysé & Planifié par Agent 1 (en attente d'implémentation par Agent 2)
- **Audit QA Itération 4** : **22 / 22 tests verts** (`1 818 ms`). 5 bugs QA ciblés identifiés (**E1–E5**) :
  - **E1** : Marge horizontale `padH` trop serrée (`0.5`) dans `getVisibleTileBounds()` (`src/render/iso.js:L106`).
  - **E2** : Décalage asymétrique `fillRect` quand `facing === -1` sur les charrettes/accessoires de 7 promeneurs (`src/render/sprites.js:L2673-2786`).
  - **E3** : `ctx.lineJoin = 'round'` manquant avant le stroke anti-fente des tuiles de terrain (`src/render/sprites.js:L456-462`).
  - **E4** : Hauteur fixe `-36 * z` des badges `⊘`/`!` recouvrant le toit des grands bâtiments (`src/render/sprites.js:L1158-1164`).
  - **E5** : Doublon de colonne d'angle SE et absence de périptère 4 côtés / fronton triangulaire sur `drawSanctuary()` (`src/render/sprites.js:L2482-2517`).
- **Next Step #5 planifié (Boucle 2 / 3)** :
  - Création d'un module de primitives architecturales peintes **`src/render/arch.js`** (`drawCastShadow`, `drawPlinth`, `drawIsoBox`, `drawTerracottaRoof`, `drawGabledRoof`, `drawDoricColumn`, `drawWindowDoor`, `drawCourtyard`, `drawAmphora`, `drawBrazier`) avec éclairage solaire NO / ombres portées chaudes SE et LOD zoom `< 0.50`.
  - Refonte complète des **Habitations Niv. 0→6** (du terrain borné et de la tente drapée jusqu'à la Demeure athénienne à péristyle et la Villa de l'Olympe palatiale en marbre), de **tous les bâtiments civiques, productifs, culturels, commerciaux et ruines**, des **Sanctuaires monumentaux de Zeus & Athéna (4 étapes)** et des **16 Promeneurs & Dieux** (tunique drapée, accessoires lisibles, miroir symétrique).
  - Ajout des **Tests 23–25** (objectif **25 / 25 tests verts** + bundle autonome mis à jour).
- **Rapport détaillé** : `docs/iteration_report.md`




---

## Itération #5 (Boucle 2 / 3) — Refonte Architecturale Complète (Bâtiments, Maisons Niv. 0→6, Sanctuaires & Promeneurs)
- **Date** : 26 novembre 2026
- **Statut** : Implémenté & Validé par Agent 2 (Développeur Senior & Artiste Isométrique)
- **Corrections E1 à E5 livrées** :
  - **E1** : Marge horizontale `padH = Math.max(1.2, padTiles * 0.75)` dans `getVisibleTileBounds()` (`src/render/iso.js`), éliminant tout pop latéral des grands cyprès et falaises tout en conservant `< 1 100` tuiles parcourues sur `1280×720`.
  - **E2** : Miroir gauche/droite rigoureusement symétrique (`fillCenteredRect` & offsets centrés) pour `facing === +1` et `facing === -1` sur tous les promeneurs, charrettes, ânes de bât et accessoires (`src/render/walkerSprites.js`).
  - **E3** : `ctx.lineJoin = 'round'` et `lineWidth = Math.max(0.85, 0.9 * Math.min(1.2, z))` dans `drawTerrainTile()` (`src/render/sprites.js`) pour des raccords sans pointes à tous les zooms (`0.35×`–`2.0×`).
  - **E4** : Hauteur dynamique des badges `⊘` / `!` selon la taille/hauteur du bâtiment (`isSanct ? 66 : 28 + Math.max(b.w, b.h) * 8`) dans `src/render/buildingSprites.js`.
  - **E5** : Périptère dorique complet sur les 4 côtés des Sanctuaires sans aucun doublon d'angle sud-est, avec entablement, fronton triangulaire sculpté et statue divine.
- **Next Step #5 livré** :
  - **Nouveau module `src/render/arch.js`** : primitives architecturales méditerranéennes peintes avec LOD (`drawCastShadow`, `drawPlinth`, `drawIsoBox` avec corniche/frise/appareil pierre, `drawTerracottaRoof`, `drawGabledRoof` à fronton sculpté, `drawDoricColumn` cannelée, `drawWindowDoor` en perspective iso, `drawCourtyard` pierre/marbre/mosaïque/sable, `drawAmphora`, `drawBrazier` animé, `drawMiniCypress`, `drawMiniOlive`).
  - **Nouveau module `src/render/buildingSprites.js`** : refonte visuelle complète des **Habitations Niv. 0→6** (Piquets → Tente lin + feu de camp → Cabane pisé/chaume → Maison briques en L + volets bleu égéen → Résidence crétoise à étage + pergola rouge → Demeure athénienne à péristyle central & bassin → Villa de l'Olympe en marbre blanc, double péristyle, mosaïque bleue & or, fontaine & acrotères dorés), des **18 autres bâtiments** (Ferme de blé ondulant, Bergerie + moutons, Pressoir à meule, Carrière de marbre + grue antique, Grenier surélevé, Entrepôt à 4 quais, Agoras sous auvents rayés, Comptoir à bannière flottante, Fontaine octogonale à jets animés, Maintenance, Percepteur, Infirmerie d'Asclépios, Collège en stoa, Gymnase/palestre animée, Grand Théâtre en gradins de marbre + skènè, Jardins & Statues), des **Ruines** et des **Sanctuaires de Zeus (4×4) & Athéna (3×3)** sur 4 étapes de chantier.
  - **Nouveau module `src/render/walkerSprites.js`** : refonte des **18 Promeneurs & Dieux Olympiens** (chiton drapé + himation, jambes/bras animés, accessoires lisibles, Zeus avec éclair crépitant et Athéna avec casque corinthien, égide & chouette voletante).
- **Vérifications QA finales** :
  - `node --test tests/*.test.mjs` : **25/25 tests passés** (`1 679 ms`, 0 échec), incluant Tests 23–25 (primitives `arch.js`, rendu headless exhaustif de tous les bâtiments/maisons Niv. 0→6/ruines/sanctuaires 4 étapes/18 promeneurs `facing ±1` à `0.4×` & `1.4×`, validation E1 & bundle 21 modules).
  - `node scripts/bundle.mjs` : `dist/olympia-zeus.html` généré (**21 modules**, **359,8 Ko**, 0 dépendance/URL externe, validé par `new vm.Script`) et copié vers l'artefact `olympia_zeus.html`.
- **Rapport détaillé** : `docs/iteration_report.md`

---

## Itération #6 (Boucle 3 / 3 — Finition Finale) — Audit QA Itération 5, Atmosphère Vivante Méditerranéenne & Polissage Artistique du HUD
- **Date** : 26 novembre 2026
- **Statut** : Analysé & Planifié par Agent 1 (en attente d'implémentation par Agent 2)
- **Audit QA Itération 5** : **25 / 25 tests verts** (`1 688 ms`). 4 points QA identifiés (**F1–F4**) :
  - **F1** : Normalisation de `ctx.lineCap`/`lineJoin`/`globalAlpha`/`shadowBlur` en début de `GameRenderer.render()` (`src/render/renderer.js:L133`).
  - **F2** : Rehausse du badge `⊘`/`!` à `78 * z` sur `sanctuary_zeus` + isolation `ctx.save()/ctx.restore()` dans `drawMiniBadge()` (`src/render/buildingSprites.js:L125-151`).
  - **F3** : Contrôles visuels de zoom (`− / % / +`) + raccourcis `+`/`-` manquants pour la carte `80×80` (`index.html`, `src/ui/input.js`, `src/ui/hud.js`).
  - **F4** : Fond `#game-root` encore sur `#1e6999`, absence de frise grecque méandre sur `#top-bar` et micro-animations HUD à affiner (`style.css`).
- **Next Step #6 planifié (Boucle 3 / 3 — finale)** :
  - **Chantier A (`src/render/atmosphere.js`)** : Trirèmes & voiliers grecs naviguant exclusivement en eau profonde avec sillage d'écume, vols de mouettes/colombes avec ombres portées légères au sol, fumées légères de cheminées & particules dorées/azur autour des Sanctuaires achevés et des Dieux, ombres de nuages lentes + halo solaire chaud discret + vignettage léger sans assombrissement.
  - **Chantier B (Polissage HUD grec)** : Frise grecque (méandre) en bordure de `#top-bar`, relief marbre & bronze brossé, micro-transitions tactiles et barre de zoom `#zoom-controls` (`− / 100% / +`) intégrée en pied de `#minimap-panel`.
  - **Tests finaux (Tests 26–28)** : objectif **28 / 28 tests verts** (navires 100 % sur l'eau, équilibre strict `ctx.save === ctx.restore` & perf `< 25 ms/frame`, bundle autonome final `dist/olympia-zeus.html`).
- **Rapport détaillé** : `docs/iteration_report.md`


---

## Itération #6 (Boucle 3 / 3 — Finition Finale) — Atmosphère Vivante Méditerranéenne & Polissage Artistique du HUD
- **Date** : 26 novembre 2026
- **Statut** : Implémenté & Validé par Agent 2 (Développeur Senior & Artiste Isométrique)
- **Corrections F1 à F4 livrées** :
  - **F1** : Normalisation stricte de l'état Canvas (`lineCap = 'butt'`, `lineJoin = 'round'`, `globalAlpha = 1`, `shadowBlur = 0`) en début de `GameRenderer.render()` (`src/render/renderer.js`) et encadrement strict `ctx.save() / ctx.restore()` sur toutes les passes de `src/render/atmosphere.js`.
  - **F2** : Hauteur du badge `⊘`/`!` portée à `78 * z` sur `sanctuary_zeus` (`66 * z` sur `sanctuary_athena`) et `drawMiniBadge()` encadré dans `ctx.save()/ctx.restore()` (`src/render/buildingSprites.js`).
  - **F3** : Contrôles de zoom compacts `#zoom-controls` (`− / % / +`) ajoutés en pied du `#minimap-panel` (`index.html`, `style.css`), reliés à `input.zoomBy()` / `input.setZoom(1.0)` + raccourcis clavier `+`/`=`/`-` (`src/ui/input.js`, `src/ui/hud.js`, `src/main.js`) avec synchronisation en direct du pourcentage.
  - **F4** : Fond `#game-root` aligné sur `#145382` (Mer Égée profonde), frise méandre grecque en bordure inférieure de `#top-bar`, relief marbre/bronze brossé sur `.marble-panel` et micro-transitions douces au survol des boutons (`style.css`).
- **Chantier A — Nouveau module `src/render/atmosphere.js`** :
  - **Trirèmes & voiliers grecs** (`drawAegeanShips`, `getAegeanShipRoutes`) naviguant exclusivement sur les eaux navigables (`WATER`/`COAST`) de la baie égéenne avec éperon bronze, rames rythmées, voiles gonflées et sillage d'écume en V animé.
  - **Fumées légères & particules sacrées** (`drawBuildingAtmosphere`) réutilisant la liste `sorted` déjà frustum-cullée : volutes de fumée chaude des cheminées (maisons Niv. 2–5, pressoirs, maintenance), spirales dorées/azur autour des Sanctuaires achevés et traînées divines derrière Zeus & Athéna.
  - **Vols de mouettes & colombes** (`drawAmbientBirds`) planant sur la baie et la cité avec battements d'ailes et ombre portée légère au sol.
  - **Lumière chaude méditerranéenne & ombres de nuages** (`drawMediterraneanLighting`) : nuages très doux glissant en coordonnées monde, halo solaire matinal haut-gauche discret et vignettage atmosphérique ultra-léger sans aucun assombrissement du centre.
- **Vérifications QA finales** :
  - `node --test tests/*.test.mjs` : **28/28 tests passés** (`1 732 ms`, 0 échec), incluant Tests 26–28 (navires 100 % sur eau + oiseaux/fumées/lumière 0 NaN, audit strict `save === restore` & `globalAlpha === 1` + perf `< 25 ms/frame` sur `80×80`, validation `#zoom-controls` & bundle 22 modules).
  - `node scripts/bundle.mjs` : `dist/olympia-zeus.html` généré (**22 modules**, **379,8 Ko**, 0 dépendance/URL externe, validé par `new vm.Script`) et copié vers l'artefact `olympia_zeus.html`.
- **Rapport détaillé** : `docs/iteration_report.md`

---

## Patch Performance 60 FPS & Export Navigateur (.html)
- **Date** : 26 novembre 2026
- **Statut** : Implémenté & Validé par Agent 2 (Développeur Senior & Artiste Isométrique)
- **Cause racine du lag identifiée** : ~35 500 opérations Canvas 2D / frame à `zoom = 0.9` et ~106 100 opérations / frame à `zoom = 0.5` sur `80×80` (re-dessin complet des tuiles, falaises 3D, arbres et vagues à 60 Hz + DPR non plafonné à 1.5 + gradients recréés par frame + minimap à 60 Hz).
- **Optimisations livrées (réduction 62× à 192× des appels Canvas, 0 régression visuelle)** :
  - **Nouveau module `src/render/terrainCache.js`** (bundlé automatiquement par `scripts/bundle.mjs`) :
    - `TerrainChunkCache` : découpage de l'espace monde isométrique en chunks offscreen `512×512 px` (+ bleed `2 px` anti-coutures, marge de collecte `48–64 px` pour ne rien couper), cuisson paresseuse des seuls chunks visibles (terrain statique via `drawTerrainTile(..., staticOnly = true)`, routes pavées & barrages routiers, reliefs 3D `ROCK`/`MARBLE` en 2 passes diagonales exactes sauf sous un bâtiment comme `marble_quarry`), invalidation intelligente par `sim.mapVersion` ne recuisant que les chunks visibles.
    - **Atlas de sprites offscreen pour les arbres (`TREES`)** : 6 variantes déterministes (`detailSeed % 6`) pour `'cypress'` et `'olive'` (12 sprites `72×96 px` pré-rendus une fois) → **1 seul `ctx.drawImage()` par bosquet** au lieu de ~40–120 paths/ellipses.
    - **Passe d'animation aquatique légère `drawWaterAnimations()`** : écume côtière animée batchée en 1 path (`sim._coastTilesCache`), houle et reflets solaires épars batchés avec `step = zoom < 0.6 ? 2 : 1` (< 300 ops/frame).
  - **Optimisations moteur de rendu (`src/render/renderer.js`, `src/render/atmosphere.js`, `src/main.js`)** :
    - Plafonnement `this.dpr = Math.min(window.devicePixelRatio || 1, 1.5)` dans `GameRenderer.resize()`.
    - Mise en cache des gradients `bgGrad` (`renderer.js`) et `sunGrad`/`vigGrad` (`WeakMap` par contexte dans `atmosphere.js`), recréés uniquement si le viewport change.
    - Suppression des tuiles `ROCK`/`MARBLE` de `renderItems`/`sortIsometricItems()` lorsque le cache est actif (fallback headless intact sans canvas offscreen).
    - Throttling de `minimap.render()` à **~8 Hz** (`0.12s`) dans `src/main.js` avec rafraîchissement immédiat lors d'un changement `sim.mapVersion` ou d'un drag minimap.
- **Export Navigateur plein écran (`index.html`, `style.css`, `src/ui/hud.js`, `src/main.js`)** :
  - Capture de `PRISTINE_HTML = '<!DOCTYPE html>\n' + document.documentElement.outerHTML` au tout début de `bootstrap()`.
  - Bouton compact `⬇ .html` (`#btn-download-html`) dans `#top-bar` déclenchant le téléchargement de `olympia-zeus.html` via `Blob` + `<a download="olympia-zeus.html">` avec notification du Conseiller.
- **Mesures Avant / Après (`1280×720`, `80×80`)** :
  - Plaine de départ `(14,36)` à `zoom = 0.9` : **26 530 → 138 ops/frame** (**192× moins**, `12.55 → 0.71 ms`).
  - Plaine de départ `(14,36)` à `zoom = 0.5` : **68 888 → 511 ops/frame** (**135× moins**, `30.78 → 1.40 ms`).
  - Centre `(40,40)` à `zoom = 0.9` : **39 033 → 364 ops/frame** (**107× moins**, `15.47 → 0.59 ms`).
  - Centre `(40,40)` à `zoom = 0.5` : **103 391 → 868 ops/frame** (**119× moins**, `41.91 → 1.24 ms`).
  - Baie Égée `(40,56)` à `zoom = 0.5` : **86 030 → 1 050 ops/frame** (**82× moins**, `35.28 → 0.94 ms`).
- **Vérifications QA finales** :
  - `node --test tests/*.test.mjs` : **29/29 tests passés** (`2 037 ms`, 0 échec), incluant **Test 29** (`TerrainChunkCache`, atlas 12 variantes, invalidation paresseuse, DPR `<= 1.5`, `< 3 500 ops` aux zooms `0.9` & `0.5`, gradients en cache, équilibre `save/restore`, bundle `#btn-download-html`).
  - `node scripts/bundle.mjs` : `dist/olympia-zeus.html` généré (**23 modules**, **402,4 Ko**, 0 dépendance/URL externe, validé par `new vm.Script`) et copié vers l'artefact `olympia_zeus.html`.
