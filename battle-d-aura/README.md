# ⚡ Battle d'Aura

Mini-jeu arcade **mobile-first** inspiré du phénomène viral 2026 des **battles d'aura** (*aura farming battles*).

> **Ne souris pas. Garde ton sang-froid. Farm ton aura devant tout le cercle.**

---

## 🎯 Concept & Inspirations Culturelles

Inspiré des vraies battles d'aura de rue (Mexique, Málaga, cours de lycée en France) :
- **Aucun contact physique** : deux rivaux face à face dans un cercle de spectateurs qui filment au smartphone sur un beat phonk.
- **12 mouvements authentiques** répartis en **3 familles tactiques** :
  - 🎭 **LA REF (Mèmes)** : *Le 6-7*, *Mewing Sigma*, *L de Grizou (Take the L)*, *6-7 au Sol*
  - 🗿 **SANG-FROID (Nonchalance)** : *Pose Piccolo*, *Boat Kid (Pacu Jalur)*, *Le Vent*, *Sortie Sans Regard*
  - ⚡ **FLEX (Technique)** : *SIUUU ! (CR7)*, *Dab 360°*, *High Kick Vide*, *Moscow Move*
- **👑 Ultime — Éveil Main Character** : slow-mo, flashs partout et onde de choc d'aura à 100% de Hype.

### Mécaniques de jeu
1. **Triangle tactique** : `LA REF > SANG-FROID > FLEX > LA REF`. Observe le move télégraphié par ton rival pour placer le contre (`×1.4`).
2. **QTE Timing sur le Beat** : tape sur l'arène (ou `Espace`) pile dans l'anneau doré pour décrocher **AURA PARFAITE** — rate ton coup et c'est le **MALAISE** (`-Aura`).
3. **Anti-Spam / Fraîcheur** : répéter le même move lasse la foule (`DÉJÀ VU` → `SPAM CRINGE`).
4. **Duel de Regard (« Ne souris pas ! »)** : maintiens le bouton (ou `Espace`) face aux provocations du public sans jamais craquer.
5. **Progression & Personnalisation** : 4 rivaux à battre (*Léo "6-7"*, *Inès "Sigma"*, *Mateo "El Pro"*, *M. Moreau le Proviseur*), un **Mode Infini Live 90s**, un **Move-Dex animé**, 4 skins déblocables (dont le *Costume Grenouille* viral de Mexico) et 4 couleurs d'aura.

---

## 📱 Pensé pour devenir une App Mobile

- Format portrait **100dvh** tactile (un seul pouce en duel), prêt pour **PWA** (`manifest.webmanifest`) ou packaging **Capacitor / React Native**.
- Audio **Phonk / Street Beat** + *Vine Boom* générés en pur **Web Audio API** (zéro dépendance, chargement instantané).
- Retour haptique (`navigator.vibrate`) + partage rapide du score façon commentaire TikTok (`+13 650 AURA 👑`).

---

## ▶️ Lancer & Tester en Local

```bash
# Lancer les tests unitaires du moteur
node --test battle-d-aura/tests/engine.test.mjs

# Servir le jeu localement
npx serve battle-d-aura
# ou
python3 -m http.server 8080 --directory battle-d-aura
```

### Contrôles
- **Tactile / Souris** : touche une carte-move, tape sur le cercle au bon moment, maintiens lors du *Duel de Regard*.
- **Clavier** : `1` `2` `3` `4` pour choisir un move, `U` pour l'Ultime, `Espace` pour le timing / maintenir le sang-froid.
