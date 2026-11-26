import { RESOURCE } from './constants.js';

export const GREEK_CITIES = [
  {
    id: 'sparta',
    name: 'Sparte',
    x: 158,
    y: 162,
    description: 'Cité guerrière du Péloponnèse, avide de laine chaude et riche en marbre.',
    buys: { [RESOURCE.WOOL]: 14 },
    sells: { [RESOURCE.MARBLE]: 30 },
  },
  {
    id: 'athens',
    name: 'Athènes',
    x: 242,
    y: 124,
    description: 'Métropole de l’Attique, achète votre huile d’olive et exporte du blé.',
    buys: { [RESOURCE.OLIVE_OIL]: 18 },
    sells: { [RESOURCE.WHEAT]: 8 },
  },
  {
    id: 'corinth',
    name: 'Corinthe',
    x: 188,
    y: 118,
    description: 'Carrefour maritime de l’Isthme, paie cher le marbre et vend de la laine.',
    buys: { [RESOURCE.MARBLE]: 24 },
    sells: { [RESOURCE.WOOL]: 16 },
  },
  {
    id: 'delphi',
    name: 'Delphes',
    x: 170,
    y: 74,
    description: 'Sanctuaire d’Apollon, prise particulièrement l’huile d’olive et le marbre.',
    buys: { [RESOURCE.OLIVE_OIL]: 20, [RESOURCE.MARBLE]: 26 },
    sells: { [RESOURCE.OLIVE_OIL]: 22 },
  },
];

export const OLYMPIA_MAP_POS = { x: 112, y: 136 };

export const TRADABLE_RESOURCES = [
  RESOURCE.WHEAT,
  RESOURCE.WOOL,
  RESOURCE.OLIVE_OIL,
  RESOURCE.MARBLE,
];

/**
 * Retourne la meilleure offre commerciale parmi les cités partenaires
 * pour une ressource donnée et un mode ('export' ou 'import').
 */
export function getBestTradeOffer(resource, mode) {
  let best = null;
  for (const city of GREEK_CITIES) {
    if (mode === 'export' && city.buys[resource]) {
      const price = city.buys[resource];
      if (!best || price > best.price) {
        best = { city, price };
      }
    } else if (mode === 'import' && city.sells[resource]) {
      const price = city.sells[resource];
      if (!best || price < best.price) {
        best = { city, price };
      }
    }
  }
  return best;
}
