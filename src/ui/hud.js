import { BUILD_CATEGORIES, BUILDING_LIST, BUILDINGS } from '../data/buildings.js';
import { HOUSE_TIERS, OVERLAY_MODES, RESOURCE_LABELS } from '../data/constants.js';
import { GREEK_CITIES, getBestTradeOffer, OLYMPIA_MAP_POS, TRADABLE_RESOURCES } from '../data/trade.js';
import { WALKERS } from '../data/walkers.js';
import { countActiveDisciplines, getStorehouseTotal } from '../engine/simulation.js';

// Favicon vectoriel Dorique injecté dynamiquement (évite le 404 /favicon.ico tout en restant 100 % autonome)
const FAVICON_BASE64 =
  'PHN2ZyB4bWxucz0iaHR0cDovL3d3dy53My5vcmcvMjAwMC9zdmciIHZpZXdCb3g9IjAgMCAzMiAzMiI+PHJlY3Qgd2lkdGg9IjMyIiBoZWlnaHQ9IjMyIiByeD0iNyIgZmlsbD0iIzBmMTgyNiIvPjxwYXRoIGQ9Ik0xNiA1TDI3IDExSDVaIiBmaWxsPSIjZTVjMTcxIi8+PHJlY3QgeD0iNyIgeT0iMTIuNSIgd2lkdGg9IjMiIGhlaWdodD0iMTEiIHJ4PSIwLjgiIGZpbGw9IiNmNGVkZTAiLz48cmVjdCB4PSIxNC41IiB5PSIxMi41IiB3aWR0aD0iMyIgaGVpZ2h0PSIxMSIgcng9IjAuOCIgZmlsbD0iI2Y0ZWRlMCIvPjxyZWN0IHg9IjIyIiB5PSIxMi41IiB3aWR0aD0iMyIgaGVpZ2h0PSIxMSIgcng9IjAuOCIgZmlsbD0iI2Y0ZWRlMCIvPjxyZWN0IHg9IjUiIHk9IjI0LjUiIHdpZHRoPSIyMiIgaGVpZ2h0PSIyLjUiIHJ4PSIxIiBmaWxsPSIjZDhiMjYzIi8+PC9zdmc+';

if (typeof document !== 'undefined' && document.head && !document.querySelector('link[rel~="icon"]')) {
  const iconLink = document.createElement('link');
  iconLink.rel = 'icon';
  iconLink.type = 'image/svg+xml';
  iconLink.href = `data:image/svg+xml;base64,${FAVICON_BASE64}`;
  document.head.appendChild(iconLink);
}

const UI_SVG = {
  muteOff: `<svg class="btn-svg" viewBox="0 0 18 18" fill="none" aria-hidden="true"><path d="M3.2 7H6.2L10 3.8V14.2L6.2 11H3.2V7Z" stroke="currentColor" stroke-width="1.4" stroke-linejoin="round"/><path d="M12.5 6.5C13.6 7.5 13.6 10.5 12.5 11.5M14.4 4.8C16.3 6.8 16.3 11.2 14.4 13.2" stroke="currentColor" stroke-width="1.35" stroke-linecap="round"/></svg>`,
  muteOn: `<svg class="btn-svg" viewBox="0 0 18 18" fill="none" aria-hidden="true"><path d="M3.2 7H6.2L10 3.8V14.2L6.2 11H3.2V7Z" stroke="currentColor" stroke-width="1.4" stroke-linejoin="round"/><path d="M12.2 6.6L15.8 11.4M15.8 6.6L12.2 11.4" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"/></svg>`,
  worker: `<svg viewBox="0 0 14 14" width="11" height="11" fill="none" aria-hidden="true"><circle cx="7" cy="4.4" r="2.2" stroke="currentColor" stroke-width="1.3"/><path d="M3.2 11.5C3.5 9.2 5 8 7 8C9 8 10.5 9.2 10.8 11.5" stroke="currentColor" stroke-width="1.3" stroke-linecap="round"/></svg>`,
  warning: `<svg viewBox="0 0 18 18" fill="none" aria-hidden="true"><path d="M9 2.6L16 14.8H2L9 2.6Z" stroke="#ff9f87" stroke-width="1.4" stroke-linejoin="round"/><path d="M9 7V10.4M9 12.6V12.8" stroke="#ff9f87" stroke-width="1.5" stroke-linecap="round"/></svg>`,
  objDone: `<svg class="obj-icon" viewBox="0 0 18 18" fill="none" aria-hidden="true"><circle cx="9" cy="9" r="7" fill="#52a668" fill-opacity="0.25" stroke="#7de098" stroke-width="1.4"/><path d="M5.8 9.2L8 11.4L12.4 6.8" stroke="#7de098" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"/></svg>`,
  objTodo: `<svg class="obj-icon" viewBox="0 0 18 18" fill="none" aria-hidden="true"><path d="M9 3L15.2 6.8H2.8L9 3Z" fill="#e5c171"/><rect x="4.4" y="7.8" width="1.8" height="5.8" fill="#d8b263"/><rect x="8.1" y="7.8" width="1.8" height="5.8" fill="#d8b263"/><rect x="11.8" y="7.8" width="1.8" height="5.8" fill="#d8b263"/><rect x="3" y="14" width="12" height="1.6" rx="0.5" fill="#d8b263"/></svg>`,
  bolt: `<svg viewBox="0 0 16 16" width="13" height="13" fill="none" aria-hidden="true"><path d="M9.4 1.8L4 8.8H8L6.6 14.2L12 7.2H8L9.4 1.8Z" fill="#f6db78"/></svg>`,
  owl: `<svg viewBox="0 0 16 16" width="13" height="13" fill="none" aria-hidden="true"><circle cx="8" cy="8.5" r="5.2" stroke="#f0cf85" stroke-width="1.3"/><circle cx="6.2" cy="7.5" r="1.2" fill="#f0cf85"/><circle cx="9.8" cy="7.5" r="1.2" fill="#f0cf85"/><path d="M7.3 9.4L8 10.6L8.7 9.4" stroke="#f0cf85" stroke-width="1.2" stroke-linecap="round"/></svg>`,
};

const CATEGORY_ICONS = {
  roads: `<svg viewBox="0 0 16 16" fill="none" aria-hidden="true"><polygon points="8,2 14,8 8,14 2,8" stroke="currentColor" stroke-width="1.3"/><path d="M5.5 8H10.5" stroke="currentColor" stroke-width="1.2" stroke-dasharray="1.5 1.5"/></svg>`,
  housing: `<svg viewBox="0 0 16 16" fill="none" aria-hidden="true"><path d="M2.5 7.5L8 2.8L13.5 7.5V13.2H2.5V7.5Z" stroke="currentColor" stroke-width="1.3" stroke-linejoin="round"/><rect x="6.5" y="9.2" width="3" height="4" stroke="currentColor" stroke-width="1.1"/></svg>`,
  food: `<svg viewBox="0 0 16 16" fill="none" aria-hidden="true"><path d="M8 14V2.8" stroke="currentColor" stroke-width="1.3" stroke-linecap="round"/><path d="M8 5.4L5.2 3.8M8 5.4L10.8 3.8M8 8.6L5 7M8 8.6L11 7M8 11.4L5.4 10M8 11.4L10.6 10" stroke="currentColor" stroke-width="1.2" stroke-linecap="round"/></svg>`,
  industry: `<svg viewBox="0 0 16 16" fill="none" aria-hidden="true"><path d="M3 13V7.5L7 5.5V7.5L11 5.5V13H3Z" stroke="currentColor" stroke-width="1.3" stroke-linejoin="round"/><path d="M11 13H13.5V3.5H11V5.5" stroke="currentColor" stroke-width="1.2"/></svg>`,
  services: `<svg viewBox="0 0 16 16" fill="none" aria-hidden="true"><path d="M8 2.4C8 2.4 4.2 6.8 4.2 9.6C4.2 11.8 5.9 13.5 8 13.5C10.1 13.5 11.8 11.8 11.8 9.6C11.8 6.8 8 2.4 8 2.4Z" stroke="currentColor" stroke-width="1.3"/></svg>`,
  culture: `<svg viewBox="0 0 16 16" fill="none" aria-hidden="true"><path d="M8 2.4L14 6H2L8 2.4Z" stroke="currentColor" stroke-width="1.25" stroke-linejoin="round"/><path d="M4.2 6V12.5M8 6V12.5M11.8 6V12.5M2.5 13H13.5" stroke="currentColor" stroke-width="1.25" stroke-linecap="round"/></svg>`,
};

const RESOURCE_ICONS = {
  wheat: `<svg class="res-svg" viewBox="0 0 16 16" fill="none" aria-hidden="true"><path d="M8 14V3" stroke="#e6ba52" stroke-width="1.4" stroke-linecap="round"/><path d="M8 5.5L5.2 3.8M8 5.5L10.8 3.8M8 8.3L4.8 6.6M8 8.3L11.2 6.6M8 11.1L5.2 9.5M8 11.1L10.8 9.5" stroke="#f0cd70" stroke-width="1.3" stroke-linecap="round"/></svg>`,
  wool: `<svg class="res-svg" viewBox="0 0 16 16" fill="none" aria-hidden="true"><path d="M5 11.8H11.4C12.8 11.8 13.8 10.8 13.8 9.5C13.8 8.3 12.9 7.3 11.7 7.2C11.4 5.4 9.8 4.1 7.9 4.1C6.1 4.1 4.6 5.3 4.3 7C3.1 7.3 2.2 8.3 2.2 9.5C2.2 10.8 3.4 11.8 5 11.8Z" fill="#f3ede1" fill-opacity="0.22" stroke="#f0e7d8" stroke-width="1.25"/></svg>`,
  olive_oil: `<svg class="res-svg" viewBox="0 0 16 16" fill="none" aria-hidden="true"><path d="M8 2.4C8 2.4 4.2 6.8 4.2 9.7C4.2 11.9 5.9 13.6 8 13.6C10.1 13.6 11.8 11.9 11.8 9.7C11.8 6.8 8 2.4 8 2.4Z" fill="#7cb34b" fill-opacity="0.3" stroke="#9ad165" stroke-width="1.3"/></svg>`,
  marble: `<svg class="res-svg" viewBox="0 0 16 16" fill="none" aria-hidden="true"><polygon points="8,2.2 13.5,5.3 8,8.4 2.5,5.3" fill="#f5f0e6" fill-opacity="0.32" stroke="#e4dac8" stroke-width="1.15" stroke-linejoin="round"/><polygon points="2.5,5.3 8,8.4 8,13.8 2.5,10.7" fill="#d3c9b7" fill-opacity="0.25" stroke="#cfc4b0" stroke-width="1.15" stroke-linejoin="round"/><polygon points="13.5,5.3 8,8.4 8,13.8 13.5,10.7" fill="#a89e8c" fill-opacity="0.28" stroke="#cfc4b0" stroke-width="1.15" stroke-linejoin="round"/></svg>`,
};

const BUILDING_ICONS = {
  road: `<svg viewBox="0 0 32 32"><polygon points="16,4 30,16 16,28 2,16" fill="#cfc4ad" stroke="#8e7f67" stroke-width="1.5"/><line x1="9" y1="16" x2="23" y2="16" stroke="#a6987e" stroke-width="1.5"/></svg>`,
  roadblock: `<svg viewBox="0 0 32 32"><rect x="6" y="10" width="4" height="16" fill="#efe9dc" stroke="#8e7f67"/><rect x="22" y="10" width="4" height="16" fill="#efe9dc" stroke="#8e7f67"/><rect x="4" y="14" width="24" height="4" fill="#b84a2d"/><circle cx="16" cy="16" r="3" fill="#e3bb62" stroke="#8c6420"/></svg>`,
  common_house: `<svg viewBox="0 0 32 32"><polygon points="16,5 28,15 4,15" fill="#c8603c" stroke="#8e391f"/><rect x="7" y="15" width="18" height="12" fill="#f6f1e5" stroke="#a39782"/><rect x="13" y="19" width="6" height="8" fill="#8c5a32"/></svg>`,
  wheat_farm: `<svg viewBox="0 0 32 32"><rect x="3" y="20" width="26" height="8" rx="2" fill="#749c3b"/><path d="M9 22 V9 M16 22 V7 M23 22 V10" stroke="#e5ba4c" stroke-width="2.6" stroke-linecap="round"/><path d="M9 12 l-3-2 M9 12 l3-2 M16 10 l-3-2 M16 10 l3-2 M23 13 l-3-2 M23 13 l3-2" stroke="#c5922b" stroke-width="1.6"/></svg>`,
  fishery: `<svg viewBox="0 0 32 32"><rect x="3" y="20" width="26" height="8" rx="2" fill="#2b7ea8"/><path d="M4 18 H18 V22 H4 Z" fill="#c9a87a" stroke="#7c5b34" stroke-width="1.2"/><polygon points="6,11 16,11 14,18 8,18" fill="#c8603c" stroke="#8d391f"/><path d="M19 21 C22 18 26 18 28 21 C26 24 22 24 19 21 Z" fill="#d9eef7" stroke="#1e5675" stroke-width="1.1"/><polygon points="19,21 16,18.5 16,23.5" fill="#9bd0e8"/><circle cx="25.2" cy="20.4" r="0.9" fill="#17384d"/></svg>`,
  hunting_lodge: `<svg viewBox="0 0 32 32"><rect x="3" y="21" width="26" height="7" rx="2" fill="#6b8a43"/><polygon points="15,6 26,15 4,15" fill="#9e5a34" stroke="#61331a"/><rect x="7" y="15" width="16" height="10" fill="#d6c5a7" stroke="#7c6343"/><rect x="13" y="18" width="4" height="7" fill="#5e3e22"/><path d="M23 11 L27 24 M23 11 L21 14 M23 11 L26 13" stroke="#e5c882" stroke-width="1.7" stroke-linecap="round"/></svg>`,
  granary: `<svg viewBox="0 0 32 32"><polygon points="16,4 29,14 3,14" fill="#c8603c" stroke="#8d391f"/><rect x="6" y="14" width="20" height="13" fill="#f3ecdc" stroke="#a2957f"/><path d="M12 27 V19 A4 4 0 0 1 20 19 V27 Z" fill="#8c5a32"/><circle cx="16" cy="24" r="2.2" fill="#e5ba4c"/></svg>`,
  agora_food: `<svg viewBox="0 0 32 32"><rect x="5" y="14" width="22" height="12" fill="#f2ead9" stroke="#a2957f"/><polygon points="3,14 29,14 26,7 6,7" fill="#c8603c"/><line x1="11" y1="7" x2="10" y2="14" stroke="#fbf7ee" stroke-width="3"/><line x1="21" y1="7" x2="22" y2="14" stroke="#fbf7ee" stroke-width="3"/><circle cx="12" cy="22" r="2.6" fill="#e5ba4c"/><circle cx="20" cy="22" r="2.6" fill="#e5ba4c"/></svg>`,
  agora_wool: `<svg viewBox="0 0 32 32"><rect x="5" y="14" width="22" height="12" fill="#f2ead9" stroke="#a2957f"/><polygon points="3,14 29,14 26,7 6,7" fill="#c86f60"/><line x1="11" y1="7" x2="10" y2="14" stroke="#fbf7ee" stroke-width="3"/><line x1="21" y1="7" x2="22" y2="14" stroke="#fbf7ee" stroke-width="3"/><circle cx="12" cy="21" r="3" fill="#ffffff" stroke="#c3b69f"/><circle cx="20" cy="21" r="3" fill="#ffffff" stroke="#c3b69f"/></svg>`,
  agora_oil: `<svg viewBox="0 0 32 32"><rect x="5" y="14" width="22" height="12" fill="#f2ead9" stroke="#a2957f"/><polygon points="3,14 29,14 26,7 6,7" fill="#68883e"/><line x1="11" y1="7" x2="10" y2="14" stroke="#f0d379" stroke-width="3"/><line x1="21" y1="7" x2="22" y2="14" stroke="#f0d379" stroke-width="3"/><ellipse cx="12" cy="21" rx="2.4" ry="3.8" fill="#5a7c36"/><ellipse cx="20" cy="21" rx="2.4" ry="3.8" fill="#5a7c36"/></svg>`,
  sheep_farm: `<svg viewBox="0 0 32 32"><rect x="3" y="17" width="26" height="10" rx="2" fill="#92b04e" stroke="#8c5a32" stroke-width="1.5"/><ellipse cx="14" cy="19" rx="6" ry="4" fill="#fbf8f1" stroke="#bfb49f"/><circle cx="20.5" cy="18" r="2.2" fill="#473c33"/><line x1="11" y1="22" x2="11" y2="25" stroke="#473c33" stroke-width="1.5"/><line x1="17" y1="22" x2="17" y2="25" stroke="#473c33" stroke-width="1.5"/></svg>`,
  olive_grove: `<svg viewBox="0 0 32 32"><path d="M3 22 L16 17 L29 22 L29 27 L3 27 Z" fill="#829e4c" stroke="#c8bda5" stroke-width="1.3"/><line x1="4" y1="25" x2="28" y2="25" stroke="#cfc5ae" stroke-width="1.6"/><rect x="9.5" y="15" width="2.4" height="7" rx="0.8" fill="#6b4b2c"/><circle cx="10.7" cy="12" r="5.2" fill="#6d8c54"/><circle cx="8.8" cy="10.8" r="2.6" fill="#90ad74"/><rect x="20.2" y="16" width="2.2" height="6.5" rx="0.8" fill="#6b4b2c"/><circle cx="21.3" cy="13.2" r="4.6" fill="#5f7e48"/><circle cx="22.8" cy="12" r="2.2" fill="#88a66e"/><circle cx="9.2" cy="14" r="1.1" fill="#e5ca63"/><circle cx="12.4" cy="12.6" r="1.1" fill="#465f26"/><circle cx="20.2" cy="14.5" r="1.1" fill="#e5ca63"/><circle cx="22.8" cy="14.8" r="1.1" fill="#465f26"/></svg>`,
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

function getProductionChainHint(def) {
  if (def.isOliveGrove) {
    return 'Synergie : +45 % de rendement par Oliveraie (max 3) à ≤ 4 tuiles d’un Pressoir à olives';
  }
  if (def.id === 'olive_press') {
    return 'Chaîne : Produit Huile d’olive (+45 % par Oliveraie voisine jusqu’à +150 %) → Entrepôt → Étal d’huile';
  }
  if (def.produces) {
    const resName = RESOURCE_LABELS[def.produces] || def.produces;
    const isFood = def.produces === 'wheat' || def.produces === 'fish' || def.produces === 'game';
    const dest = isFood ? 'Grenier' : 'Entrepôt';
    return `Chaîne : Produit ${resName} (×${def.batchSize || 4}) → ${dest}`;
  }
  if (def.isAgora && def.agoraResource) {
    const isFood = def.agoraResource === 'wheat';
    const resName = isFood ? 'Vivres (Blé, Poisson, Gibier)' : (RESOURCE_LABELS[def.agoraResource] || def.agoraResource);
    const src = isFood ? 'Grenier' : 'Entrepôt';
    return `Chaîne : ${src} → Distribue ${resName} aux Maisons`;
  }
  if (def.id === 'granary') {
    return `Logistique : Stocke Blé, Poisson & Gibier (${def.storageCap}) → approvisionne les Agoras`;
  }
  if (def.isStorehouse) {
    return `Logistique : Stocke Laine, Huile & Marbre (${def.storageCap}) → Agoras & Sanctuaires`;
  }
  if (def.isTradingPost) {
    return `Commerce : Caravanes ↔ Sparte, Athènes, Corinthe & Delphes`;
  }
  if (def.isSanctuary) {
    const godName = def.godType === 'god_zeus' ? 'Zeus' : 'Athéna';
    return `Chantier sacré : ${def.marbleNeeded} Marbre (Entrepôt) → Invoque ${godName}`;
  }
  if (def.patrolWalker && WALKERS[def.patrolWalker]) {
    return `Service : Patrouille (${WALKERS[def.patrolWalker].name}) le long des routes`;
  }
  return '';
}

function getTerrainRequirementHint(def) {
  if (def.requiresFertileMin) {
    return `Terrain requis : Vallée fertile (≥ ${def.requiresFertileMin} tuiles)`;
  }
  if (def.requiresCoastAdjacent) {
    return 'Terrain requis : Rivage / bord de mer adjacent (+35 % près des bancs de poissons)';
  }
  if (def.requiresGameOrTreesNearby) {
    return 'Terrain requis : Forêt ou gibier à ≤ 5 tuiles (+35 % près du gibier)';
  }
  if (def.requiresRockOrMarbleMin) {
    return `Terrain requis : Collines de marbre / roche (≥ ${def.requiresRockOrMarbleMin} tuiles)`;
  }
  if (def.requiresRoad) {
    return 'Placement : Se pose directement sur une Route pavée';
  }
  if (def.unique) {
    return 'Monument unique (1 par cité) · Accès route requis';
  }
  return '';
}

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
    this._cache = Object.create(null);
    this._buildCards = [];
    this._overlayBtns = [];
    this._cardsVersion = 0;
    this._lastNotifKey = '';
    this._lastObjectivesHtml = '';
    this._lastVictoryKey = '';
    this._lastZoomPct = -1;
    this._lastSpeedKey = '';
    this._lastToolKey = '';
    this._lastOverlayKey = '';
    this._lastAffordKey = '';
    this._inspectorVisible = false;
    this._inspectorFooterVisible = false;
    this._inspectorDemolishLabel = '';

    this.els = {
      drachmae: document.getElementById('hud-drachmae'),
      drachmaeBox: document.getElementById('hud-drachmae-box'),
      treasuryTrend: document.getElementById('hud-treasury-trend'),
      population: document.getElementById('hud-population'),
      workforce: document.getElementById('hud-workforce'),
      workforceBox: document.getElementById('hud-workforce-box'),
      unemployed: document.getElementById('hud-unemployed'),
      foodChip: document.getElementById('hud-food-chip'),
      wheat: document.getElementById('hud-wheat'),
      wool: document.getElementById('hud-wool'),
      oil: document.getElementById('hud-oil'),
      marble: document.getElementById('hud-marble'),
      date: document.getElementById('hud-date'),
      speedButtons: document.querySelectorAll('[data-speed]'),
      centerBtn: document.getElementById('btn-center-camera'),
      tradeBtn: document.getElementById('btn-open-trade'),
      objectivesBtn: document.getElementById('btn-open-objectives'),
      objectivesCount: document.getElementById('hud-objectives-count'),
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
      buildPanel: document.getElementById('build-panel'),
      buildTooltip: document.getElementById('build-tooltip'),
      buildListWrap: document.getElementById('build-list-wrap'),
      shortcutsBtn: document.getElementById('btn-shortcuts-help'),
      shortcutsPopover: document.getElementById('shortcuts-popover'),
      shortcutsClose: document.getElementById('shortcuts-close'),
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

  _setText(key, el, val) {
    if (!el || this._cache[key] === val) return;
    this._cache[key] = val;
    el.textContent = val;
  }

  _setClass(key, el, cls, active) {
    const flag = Boolean(active);
    if (!el || this._cache[key] === flag) return;
    this._cache[key] = flag;
    el.classList.toggle(cls, flag);
  }

  _setClassName(key, el, clsName) {
    if (!el || this._cache[key] === clsName) return;
    this._cache[key] = clsName;
    el.className = clsName;
  }

  setSimulation(sim) {
    this.sim = sim;
    this.lastInspectorHtml = '';
    this._cache = Object.create(null);
    this._lastNotifKey = '';
    this._lastObjectivesHtml = '';
    this._lastVictoryKey = '';
    this._lastSpeedKey = '';
    this._lastAffordKey = '';
    this.closeAllModals();
    this.refresh();
  }

  syncZoomLabel(zoom) {
    const pct = Math.round((zoom || 1) * 100);
    if (this.els.zoomResetBtn && this._lastZoomPct !== pct) {
      this._lastZoomPct = pct;
      this.els.zoomResetBtn.textContent = `${pct}%`;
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
    if (this.els.tradeModal) {
      this.els.tradeModal.addEventListener('click', (e) => {
        if (e.target === this.els.tradeModal) this.closeAllModals();
      });
    }
    if (this.els.objectivesBtn) this.els.objectivesBtn.addEventListener('click', () => this.toggleObjectivesModal());
    if (this.els.objectivesClose) this.els.objectivesClose.addEventListener('click', () => this.closeAllModals());
    if (this.els.objectivesModal) {
      this.els.objectivesModal.addEventListener('click', (e) => {
        if (e.target === this.els.objectivesModal) this.closeAllModals();
      });
    }

    if (this.els.saveBtn) this.els.saveBtn.addEventListener('click', (ev) => this.onSaveGame(ev));
    if (this.els.loadBtn) this.els.loadBtn.addEventListener('click', (ev) => this.onLoadGame(ev));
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
      this.els.advisorToggle.classList.toggle('is-collapsed', this.journalCollapsed);
    });

    this.els.guideClose.addEventListener('click', () => {
      this.guideDismissed = true;
      this.els.guideBox.classList.add('hidden');
    });

    if (this.els.buildList) {
      this.els.buildList.addEventListener('mouseleave', () => this.hideBuildTooltip());
      this.els.buildList.addEventListener('scroll', () => this.updateBuildListScrollIndicators());
      this.els.buildList.addEventListener(
        'wheel',
        (e) => {
          const el = this.els.buildList;
          if (el.scrollWidth > el.clientWidth && Math.abs(e.deltaY) >= Math.abs(e.deltaX)) {
            e.preventDefault();
            el.scrollLeft += e.deltaY;
            this.updateBuildListScrollIndicators();
          }
        },
        { passive: false }
      );
    }

    if (this.els.shortcutsBtn && this.els.shortcutsPopover) {
      this.els.shortcutsBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        const willOpen = this.els.shortcutsPopover.classList.contains('hidden');
        this.els.shortcutsPopover.classList.toggle('hidden', !willOpen);
        this.els.shortcutsBtn.setAttribute('aria-expanded', willOpen ? 'true' : 'false');
        if (willOpen) this.hideBuildTooltip();
      });
      if (this.els.shortcutsClose) {
        this.els.shortcutsClose.addEventListener('click', () => this.closeShortcutsPopover());
      }
      document.addEventListener('click', (e) => {
        if (
          !this.els.shortcutsPopover.classList.contains('hidden') &&
          !this.els.shortcutsPopover.contains(e.target) &&
          e.target !== this.els.shortcutsBtn
        ) {
          this.closeShortcutsPopover();
        }
      });
    }

    if (typeof window !== 'undefined') {
      window.addEventListener('resize', () => this.updateBuildListScrollIndicators());
    }
  }

  closeShortcutsPopover() {
    if (this.els.shortcutsPopover && !this.els.shortcutsPopover.classList.contains('hidden')) {
      this.els.shortcutsPopover.classList.add('hidden');
      if (this.els.shortcutsBtn) this.els.shortcutsBtn.setAttribute('aria-expanded', 'false');
      return true;
    }
    return false;
  }

  updateBuildListScrollIndicators() {
    const wrap = this.els.buildListWrap;
    const list = this.els.buildList;
    if (!wrap || !list) return;
    const maxScroll = list.scrollWidth - list.clientWidth;
    wrap.classList.toggle('can-scroll-left', list.scrollLeft > 4);
    wrap.classList.toggle('can-scroll-right', maxScroll > 4 && list.scrollLeft < maxScroll - 4);
  }

  syncMuteButton(muted) {
    if (!this.els.muteBtn) return;
    this.els.muteBtn.innerHTML = muted ? UI_SVG.muteOn : UI_SVG.muteOff;
    this.els.muteBtn.classList.toggle('is-muted', Boolean(muted));
    this.els.muteBtn.title = muted ? 'Activer le son (M)' : 'Couper le son (M)';
  }

  closeAllModals() {
    let closedAny = this.closeShortcutsPopover();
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

  showBuildTooltip(def, cardEl) {
    const tt = this.els.buildTooltip;
    const panel = this.els.buildPanel;
    if (!tt || !panel) return;
    if (this.els.shortcutsPopover && !this.els.shortcutsPopover.classList.contains('hidden')) return;

    const chainHint = getProductionChainHint(def);
    const terrainHint = getTerrainRequirementHint(def);
    const statChips = [`<span class="tt-stat">Emprise : ${def.w}×${def.h}</span>`];
    if (def.workers > 0) statChips.push(`<span class="tt-stat">Ouvriers : ${def.workers}</span>`);
    if (def.storageCap) statChips.push(`<span class="tt-stat">Stock max : ${def.storageCap}</span>`);
    if (def.marbleNeeded) statChips.push(`<span class="tt-stat">Marbre : ${def.marbleNeeded}</span>`);
    if (def.appeal) {
      const cls = def.appeal > 0 ? 'pos' : 'neg';
      const sign = def.appeal > 0 ? '+' : '';
      statChips.push(`<span class="tt-stat ${cls}">Attrait : ${sign}${def.appeal} (r=${def.appealRadius})</span>`);
    }

    tt.innerHTML = `
      <div class="tt-head">
        <span class="tt-title">${def.name}</span>
        <span class="tt-cost">${def.cost} Dr</span>
      </div>
      <div class="tt-desc">${def.description}</div>
      ${chainHint ? `<div class="tt-chain">${chainHint}</div>` : ''}
      ${terrainHint ? `<div class="tt-req">${terrainHint}</div>` : ''}
      <div class="tt-stats">${statChips.join('')}</div>
    `;

    tt.classList.remove('hidden');
    const panelRect = panel.getBoundingClientRect();
    const cardRect = cardEl.getBoundingClientRect();
    const ttWidth = tt.offsetWidth || 304;
    const cardCenter = cardRect.left - panelRect.left + cardRect.width / 2;
    const desiredLeft = cardCenter - ttWidth / 2;
    const maxLeft = Math.max(8, panelRect.width - ttWidth - 8);
    const finalLeft = Math.max(8, Math.min(maxLeft, desiredLeft));
    tt.style.left = `${finalLeft}px`;
    const caretX = Math.max(18, Math.min(ttWidth - 18, cardCenter - finalLeft));
    tt.style.setProperty('--caret-x', `${Math.round(caretX)}px`);
  }

  hideBuildTooltip() {
    if (this.els.buildTooltip) {
      this.els.buildTooltip.classList.add('hidden');
    }
  }

  renderTradeModal() {
    if (!this.els.tradeOrdersBody || !this.els.tradeMapSvg) return;

    const activeCities = new Set();
    for (const res of TRADABLE_RESOURCES) {
      const mode = this.sim.tradeOrders[res];
      if (mode !== 'none') {
        const offer = getBestTradeOffer(res, mode);
        if (offer) activeCities.add(offer.city.id);
      }
    }

    const labelOffsets = {
      sparta: { dx: 0, dy: 18, anchor: 'middle' },
      corinth: { dx: 0, dy: -11, anchor: 'middle' },
      athens: { dx: 4, dy: -11, anchor: 'middle' },
      delphi: { dx: 0, dy: -11, anchor: 'middle' },
    };

    const routesSvg = GREEK_CITIES.map((c) => {
      const active = activeCities.has(c.id);
      return `<line x1="${OLYMPIA_MAP_POS.x}" y1="${OLYMPIA_MAP_POS.y}" x2="${c.x}" y2="${c.y}"
        stroke="${active ? '#f0cf85' : 'rgba(244,237,224,0.34)'}"
        stroke-width="${active ? 2.6 : 1.25}"
        stroke-dasharray="${active ? '6 3' : '3 4'}" />`;
    }).join('');

    const citiesSvg = GREEK_CITIES.map((c) => {
      const active = activeCities.has(c.id);
      const off = labelOffsets[c.id] || { dx: 0, dy: -10, anchor: 'middle' };
      return `
        <g>
          ${active ? `<circle cx="${c.x}" cy="${c.y}" r="10.5" fill="#f0cf85" fill-opacity="0.22"/>` : ''}
          <circle cx="${c.x}" cy="${c.y}" r="${active ? 6 : 4.8}" fill="${active ? '#f0cf85' : '#f4ede0'}" stroke="#112236" stroke-width="1.6"/>
          <text x="${c.x + off.dx}" y="${c.y + off.dy}" text-anchor="${off.anchor}" font-size="10.5" font-weight="700" fill="#f7f1e3" stroke="#0d2238" stroke-width="3" paint-order="stroke">${c.name}</text>
        </g>`;
    }).join('');

    this.els.tradeMapSvg.innerHTML = `
      <defs>
        <radialGradient id="aegeanSeaGrad" cx="62%" cy="42%" r="72%">
          <stop offset="0%" stop-color="#1c5c8e"/>
          <stop offset="58%" stop-color="#123f66"/>
          <stop offset="100%" stop-color="#0b2844"/>
        </radialGradient>
        <linearGradient id="hellasLandGrad" x1="0" y1="0" x2="0.4" y2="1">
          <stop offset="0%" stop-color="#ded0a6"/>
          <stop offset="55%" stop-color="#cbb887"/>
          <stop offset="100%" stop-color="#b59f6e"/>
        </linearGradient>
      </defs>
      <rect width="340" height="210" rx="7" fill="url(#aegeanSeaGrad)"/>
      <g stroke="rgba(168,214,244,0.09)" stroke-width="0.75">
        <line x1="0" y1="52" x2="340" y2="52"/>
        <line x1="0" y1="105" x2="340" y2="105"/>
        <line x1="0" y1="158" x2="340" y2="158"/>
        <line x1="85" y1="0" x2="85" y2="210"/>
        <line x1="170" y1="0" x2="170" y2="210"/>
        <line x1="255" y1="0" x2="255" y2="210"/>
        <line x1="36" y1="174" x2="290" y2="30" stroke-dasharray="3 4"/>
      </g>
      <path d="M44,18 L156,14 L196,36 L216,64 L244,96 L263,122 L255,141 L234,132 L206,125 L194,123 L212,144 L194,152 L185,169 L180,190 L166,178 L157,194 L142,176 L124,186 L104,164 L96,142 L92,124 L110,108 L144,107 L176,113 L183,115 L174,102 L148,95 L114,94 L90,96 L74,72 L54,44 Z"
        fill="url(#hellasLandGrad)" stroke="#8a7548" stroke-width="1.4" stroke-linejoin="round"/>
      <path d="M224,52 L252,72 L281,104 L273,114 L244,86 L219,62 Z"
        fill="url(#hellasLandGrad)" stroke="#8a7548" stroke-width="1.1" stroke-linejoin="round"/>
      <path d="M68,112 L79,115 L77,128 L66,125 Z M75,137 L84,140 L81,149 L73,146 Z"
        fill="url(#hellasLandGrad)" stroke="#8a7548" stroke-width="0.9"/>
      <path d="M286,128 L296,133 L292,141 L282,136 Z M304,148 L315,152 L311,163 L300,158 Z M282,158 L291,161 L288,169 L279,166 Z M264,174 L274,176 L271,183 L261,180 Z"
        fill="url(#hellasLandGrad)" stroke="#8a7548" stroke-width="0.9"/>
      <text x="304" y="92" text-anchor="middle" font-size="8.5" font-style="italic" letter-spacing="0.16em" fill="rgba(196,228,248,0.45)">MER ÉGÉE</text>
      <g transform="translate(34,174)" opacity="0.72">
        <circle cx="0" cy="0" r="13" fill="rgba(9,26,44,0.45)" stroke="#d9b263" stroke-width="0.9"/>
        <polygon points="0,-10 2.5,-2 0,-4 -2.5,-2" fill="#f0cf85"/>
        <polygon points="0,10 2.2,2 0,4 -2.2,2" fill="#9fb6cc"/>
        <polygon points="-10,0 -2,-2.2 -4,0 -2,2.2" fill="#9fb6cc"/>
        <polygon points="10,0 2,-2.2 4,0 2,2.2" fill="#9fb6cc"/>
        <text x="0" y="-15" text-anchor="middle" font-size="7.5" font-weight="700" fill="#f0cf85">N</text>
      </g>
      ${routesSvg}
      <circle cx="${OLYMPIA_MAP_POS.x}" cy="${OLYMPIA_MAP_POS.y}" r="11" fill="#d45b3f" fill-opacity="0.28"/>
      <circle cx="${OLYMPIA_MAP_POS.x}" cy="${OLYMPIA_MAP_POS.y}" r="6.8" fill="#d45b3f" stroke="#fff7e2" stroke-width="2"/>
      <text x="${OLYMPIA_MAP_POS.x - 11}" y="${OLYMPIA_MAP_POS.y + 4}" text-anchor="end" font-size="11" font-weight="700" letter-spacing="0.06em" fill="#f7e3ab" stroke="#182230" stroke-width="3.2" paint-order="stroke">OLYMPIA</text>
      ${citiesSvg}
    `;

    const hasPost = this.sim.buildings.some((b) => b.type === 'trading_post' && !b.ruined && b.hasRoadAccess);
    const revStr = Math.floor(this.sim.stats.totalTradeRevenue).toLocaleString('fr-FR');
    const spentStr = Math.floor(this.sim.stats.totalTradeSpent).toLocaleString('fr-FR');
    this.els.tradeSummary.innerHTML = `
      <div class="trade-summary-metrics">
        <span>Revenus d’exportation : <strong class="trade-rev">+${revStr} Dr</strong></span>
        <span>Dépenses d’import : <strong class="trade-exp">−${spentStr} Dr</strong></span>
      </div>
      ${
        !hasPost
          ? `<div class="trade-warn">${UI_SVG.warning}<span>Construisez un <strong>Comptoir de commerce</strong> relié à la route royale pour accueillir les caravanes.</span></div>`
          : ''
      }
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
          <strong class="trade-res-name">${RESOURCE_ICONS[res] || ''}${RESOURCE_LABELS[res]}</strong>
          <span class="trade-stock">Stock : ${stock}</span>
          <span class="trade-prices">
            ${exp ? `Export : +${exp.price} Dr (${exp.city.name})` : 'Export indisponible'} ·
            ${imp ? `Import : −${imp.price} Dr (${imp.city.name})` : 'Import indisponible'}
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
    const fmtDetail = (str) =>
      String(str).replace(/\b(\d{4,})\b/g, (m) => Number(m).toLocaleString('fr-FR'));
    const html = obj.items
      .map(
        (item) => `
      <div class="obj-item ${item.done ? 'obj-done' : ''}">
        <div class="obj-head">
          <span class="obj-title-wrap">${item.done ? UI_SVG.objDone : UI_SVG.objTodo}<strong>${item.title}</strong></span>
          <span class="obj-detail">${fmtDetail(item.detail)}</span>
        </div>
        <div class="gauge-track"><div class="gauge-fill ${item.done ? 'fill-hygiene' : 'fill-food'}" style="width:${Math.round(item.progress * 100)}%"></div></div>
      </div>`
      )
      .join('');
    if (html !== this._lastObjectivesHtml) {
      this._lastObjectivesHtml = html;
      this.els.objectivesBody.innerHTML = html;
    }
  }

  renderVictoryBannerIfNeeded() {
    if (!this.els.victoryModal) return;
    const show = Boolean(this.sim.victoryReached && !this.sim.victoryAcknowledged);
    if (show) {
      const sanctuaries = this.sim.buildings.filter((b) => BUILDINGS[b.type].isSanctuary && b.completed).length;
      const key = `1|${this.sim.getDateString()}|${this.sim.stats.population}|${Math.floor(this.sim.drachmae)}|${sanctuaries}`;
      if (key !== this._lastVictoryKey) {
        this._lastVictoryKey = key;
        this.els.victoryStats.innerHTML = `
          <div><span>Date</span><strong>${this.sim.getDateString()}</strong></div>
          <div><span>Population</span><strong>${this.sim.stats.population.toLocaleString('fr-FR')} citoyens</strong></div>
          <div><span>Trésorerie</span><strong>${Math.floor(this.sim.drachmae).toLocaleString('fr-FR')} Dr</strong></div>
          <div><span>Sanctuaires</span><strong>${sanctuaries} achevé(s)</strong></div>
        `;
      }
      if (this.els.victoryModal.classList.contains('hidden')) {
        this.els.victoryModal.classList.remove('hidden');
      }
    } else if (this._lastVictoryKey !== '0') {
      this._lastVictoryKey = '0';
      if (!this.els.victoryModal.classList.contains('hidden')) {
        this.els.victoryModal.classList.add('hidden');
      }
    }
  }

  setTool(toolId) {
    this.uiState.activeTool = toolId;
    this.uiState.roadPreview = null;
    this.syncToolHighlight();
  }

  syncToolHighlight() {
    const t = this.uiState.activeTool;
    const key = `${t}|${this._cardsVersion}`;
    if (key === this._lastToolKey) return;
    this._lastToolKey = key;

    this.els.selectBtn.classList.toggle('active', t === 'select');
    this.els.demolishBtn.classList.toggle('active', t === 'demolish');
    for (let i = 0; i < this._buildCards.length; i++) {
      const card = this._buildCards[i];
      card.classList.toggle('active', card.dataset.building === t);
    }
  }

  renderOverlayBar() {
    if (!this.els.overlayBar) return;
    this.els.overlayBar.innerHTML = '';
    this._overlayBtns = [];
    this._lastOverlayKey = '';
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
      this._overlayBtns.push(btn);
    }
    this._lastOverlayKey = this.uiState.overlayMode;
  }

  syncOverlayHighlight() {
    if (!this.els.overlayBar) return;
    const mode = this.uiState.overlayMode;
    if (mode === this._lastOverlayKey) return;
    this._lastOverlayKey = mode;
    for (let i = 0; i < this._overlayBtns.length; i++) {
      const btn = this._overlayBtns[i];
      btn.classList.toggle('active', btn.dataset.overlay === mode);
    }
  }

  renderCategoryTabs() {
    this.els.catTabs.innerHTML = '';
    for (const cat of BUILD_CATEGORIES) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `cat-tab${cat.id === this.activeCategory ? ' active' : ''}`;
      btn.innerHTML = `${CATEGORY_ICONS[cat.id] || ''}<span>${cat.label}</span>`;
      btn.addEventListener('click', () => {
        this.activeCategory = cat.id;
        this.hideBuildTooltip();
        this.renderCategoryTabs();
        this.renderBuildCards();
      });
      this.els.catTabs.appendChild(btn);
    }
  }

  renderBuildCards() {
    const items = BUILDING_LIST.filter((b) => b.category === this.activeCategory);
    this.els.buildList.innerHTML = '';
    this._buildCards = [];
    this._cardsVersion++;
    this._lastToolKey = '';
    this._lastAffordKey = '';
    this.hideBuildTooltip();

    for (const def of items) {
      const card = document.createElement('button');
      card.type = 'button';
      card.className = `build-card${this.uiState.activeTool === def.id ? ' active' : ''}`;
      card.dataset.building = def.id;

      const sizeText = `${def.w}×${def.h}`;
      const workerSuffix = def.workers > 0 ? ` · ${def.workers}` : '';
      const specialDot = def.marbleNeeded
        ? `<span class="tile-dot tile-dot-marble" title="${def.marbleNeeded} Marbre requis"></span>`
        : def.requiresFertileMin
          ? `<span class="tile-dot tile-dot-fertile" title="Vallée fertile requise"></span>`
          : def.requiresCoastAdjacent
            ? `<span class="tile-dot tile-dot-coast" title="Rivage requis"></span>`
            : def.requiresRockOrMarbleMin
              ? `<span class="tile-dot tile-dot-marble" title="Collines rocheuses requises"></span>`
              : '';

      card.innerHTML = `
        <span class="tile-size-badge" title="Emprise ${sizeText}${def.workers > 0 ? ` · ${def.workers} ouvriers` : ''}">${sizeText}${workerSuffix}${specialDot}</span>
        <span class="tile-cost-badge build-cost">${def.cost} Dr</span>
        <div class="build-icon">${BUILDING_ICONS[def.id] || ''}</div>
        <span class="build-name">${def.name}</span>
      `;

      card.addEventListener('click', () => this.setTool(def.id));
      card.addEventListener('mouseenter', () => this.showBuildTooltip(def, card));
      card.addEventListener('focus', () => this.showBuildTooltip(def, card));
      card.addEventListener('blur', () => this.hideBuildTooltip());
      this.els.buildList.appendChild(card);
      this._buildCards.push(card);
    }
    this.els.buildList.scrollLeft = 0;
    this.syncToolHighlight();
    this.syncAffordability();
    this.updateBuildListScrollIndicators();
  }

  syncAffordability() {
    if (!this.els.buildList) return;
    const cash = Math.floor(this.sim.drachmae);
    const key = `${cash}|${this._cardsVersion}`;
    if (key === this._lastAffordKey) return;
    this._lastAffordKey = key;

    for (let i = 0; i < this._buildCards.length; i++) {
      const card = this._buildCards[i];
      const def = BUILDINGS[card.dataset.building];
      if (!def) continue;
      const unaffordable = this.sim.drachmae < def.cost;
      if (card.classList.contains('unaffordable') !== unaffordable) {
        card.classList.toggle('unaffordable', unaffordable);
      }
    }
  }

  refresh() {
    const s = this.sim.stats;
    const drachmaeFloor = Math.floor(this.sim.drachmae);
    if (this._cache.drachmaeNum !== drachmaeFloor) {
      this._cache.drachmaeNum = drachmaeFloor;
      this._setText('drachmae', this.els.drachmae, `${drachmaeFloor.toLocaleString('fr-FR')} Dr`);
    }
    this._setClass('drachmaeAlert', this.els.drachmaeBox, 'alert', this.sim.drachmae < 0);

    if (this.els.treasuryTrend) {
      const net = Math.round(this.sim.lastMonthNet || 0);
      if (this._cache.treasuryNet !== net) {
        this._cache.treasuryNet = net;
        const sign = net > 0 ? '+' : '';
        this._setText('treasuryTrend', this.els.treasuryTrend, `${sign}${net}/m`);
        this._setClassName(
          'treasuryTrendCls',
          this.els.treasuryTrend,
          `trend-tag ${net > 0 ? 'trend-pos' : net < 0 ? 'trend-neg' : ''}`
        );
      }
    }

    this._setText('pop', this.els.population, `${s.population} / ${s.maxPopulation}`);
    this._setText('wf', this.els.workforce, `${s.workersEmployed} / ${s.workersNeeded}`);
    this._setClass('wfAlert', this.els.workforceBox, 'alert', s.workersNeeded > s.workforce);

    if (this.els.unemployed) {
      const unemp =
        typeof s.unemployed === 'number'
          ? s.unemployed
          : Math.max(0, (s.workforce || 0) - (s.workersEmployed || 0));
      this._setClass('unempHidden', this.els.unemployed, 'hidden', unemp <= 0);
      if (unemp > 0) {
        this._setText('unempText', this.els.unemployed, `${unemp} chôm.`);
      }
    }

    const foodTotal =
      typeof s.foodInGranaries === 'number' ? s.foodInGranaries : s.wheatInGranaries;
    this._setText('wheat', this.els.wheat, `${foodTotal}`);
    if (this.els.foodChip) {
      const foodTitle = `Vivres en Greniers : Blé ${s.wheatInGranaries || 0} · Poisson ${s.fishInGranaries || 0} · Gibier ${s.gameInGranaries || 0}`;
      if (this._cache.foodTitle !== foodTitle) {
        this._cache.foodTitle = foodTitle;
        this.els.foodChip.title = foodTitle;
      }
    }
    this._setText('wool', this.els.wool, `${s.woolInStorehouses}`);
    this._setText('oil', this.els.oil, `${s.oilInStorehouses}`);
    this._setText('marble', this.els.marble, `${s.marbleInStorehouses}`);
    this._setText('date', this.els.date, this.sim.getDateString());

    if (this.els.objectivesBtn) {
      const obj = this.sim.getObjectives();
      const objText = `${obj.completedCount}/${obj.totalCount}`;
      if (this.els.objectivesCount) {
        this._setText('objCount', this.els.objectivesCount, objText);
      } else {
        this._setText('objCount', this.els.objectivesBtn, objText);
      }
      this._setClass('objReady', this.els.objectivesBtn, 'obj-ready', obj.allCompleted);
    }

    const speedKey = `${this.sim.paused ? 1 : 0}|${this.sim.speed}`;
    if (speedKey !== this._lastSpeedKey) {
      this._lastSpeedKey = speedKey;
      this.els.speedButtons.forEach((btn) => {
        const v = btn.dataset.speed;
        const isActive =
          (v === 'pause' && this.sim.paused) ||
          (!this.sim.paused && Number(v) === this.sim.speed);
        btn.classList.toggle('active', isActive);
      });
    }

    this.syncToolHighlight();
    this.syncAffordability();
    this.syncOverlayHighlight();
    this.renderNotifications();
    this.renderInspector();
    this.renderVictoryBannerIfNeeded();

    if (this.els.objectivesModal && !this.els.objectivesModal.classList.contains('hidden')) {
      this.renderObjectivesModal();
    }
  }

  renderNotifications() {
    const notifs = this.sim.notifications;
    const count = Math.min(4, notifs.length);
    let key = `${count}`;
    for (let i = 0; i < count; i++) {
      key += `|${notifs[i].id}`;
    }
    if (key === this._lastNotifKey) return;
    this._lastNotifKey = key;

    let html = '';
    for (let i = 0; i < count; i++) {
      const n = notifs[i];
      html += `
        <li class="notif notif-${n.level}">
          <span class="notif-date">${n.dateStr}</span>
          <span class="notif-text">${n.text}</span>
        </li>`;
    }
    this.els.notifList.innerHTML = html;
  }

  renderInspector() {
    const sel = this.uiState.selection;
    if (!sel) {
      if (this._inspectorVisible || !this.els.inspector.classList.contains('hidden')) {
        this.els.inspector.classList.add('hidden');
        this._inspectorVisible = false;
      }
      this.lastInspectorHtml = '';
      return;
    }

    if (sel.kind === 'walker') {
      const w = this.sim.walkers.find((item) => item.id === sel.id);
      if (!w) {
        this.uiState.selection = null;
        if (this._inspectorVisible || !this.els.inspector.classList.contains('hidden')) {
          this.els.inspector.classList.add('hidden');
          this._inspectorVisible = false;
        }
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
      if (!this._inspectorVisible) {
        this.els.inspector.classList.remove('hidden');
        this._inspectorVisible = true;
      }
      if (this.els.inspectorFooter && this._inspectorFooterVisible) {
        this.els.inspectorFooter.classList.add('hidden');
        this._inspectorFooterVisible = false;
      }
      if (html !== this.lastInspectorHtml) {
        this.lastInspectorHtml = html;
        this.els.inspectorBody.innerHTML = html;
      }
      return;
    }

    const b = this.sim.getBuildingById(sel.id);
    if (!b) {
      this.uiState.selection = null;
      if (this._inspectorVisible || !this.els.inspector.classList.contains('hidden')) {
        this.els.inspector.classList.add('hidden');
        this._inspectorVisible = false;
      }
      this.lastInspectorHtml = '';
      return;
    }

    const def = BUILDINGS[b.type];
    const diag = this.sim.getBuildingDiagnosis(b);
    if (!this._inspectorVisible) {
      this.els.inspector.classList.remove('hidden');
      this._inspectorVisible = true;
    }

    const gauge = (label, pct, colorClass = '') => `
      <div class="gauge-row">
        <div class="gauge-label"><span>${label}</span><span>${Math.round(pct)}%</span></div>
        <div class="gauge-track"><div class="gauge-fill ${colorClass}" style="width:${Math.max(0, Math.min(100, pct))}%"></div></div>
      </div>
    `;

    const blessTag =
      b.blessedTimer > 0
        ? `<div class="bless-banner">${
            b.blessedBy === 'zeus' ? `${UI_SVG.bolt} Béni par Zeus` : `${UI_SVG.owl} Béni par Athéna`
          } (${Math.ceil(b.blessedTimer)}s)</div>`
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
          ${gauge('Nourriture', b.food, 'fill-food')}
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
                     <div><span>Statut</span><strong>${b.completed ? 'Achevé' : `${Math.round(pct)}%`}</strong></div>`;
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
            ? def.isFoodAgora
              ? 'Nourriture'
              : RESOURCE_LABELS[def.agoraResource]
            : 'Nourriture';
        stockRows = `<div><span>Stock (${resLabel})</span><strong>${b.stock} / ${def.storageCap}</strong></div>`;
      }

      const sanctBadge = def.isSanctuary
        ? b.completed
          ? '<span class="tier-badge badge-gold">Achevé</span>'
          : '<span class="tier-badge">Chantier</span>'
        : '';

      const oliveSynergyRows =
        b.type === 'olive_press'
          ? `
          <div><span>Bonus Oliveraies</span><strong class="${(b.groveBonus || 0) > 0 ? 'text-olive' : ''}">+${Math.round((b.groveBonus || 0) * 100)} % (${b.nearbyGroveCount || 0}/3)</strong></div>
          <div><span>Cadence huile</span><strong class="${(b.groveBonus || 0) > 0 ? 'text-olive' : ''}">×${(1 + (b.groveBonus || 0)).toFixed(2)}</strong></div>
        `
          : def.isOliveGrove
            ? `<div><span>Synergie Pressoir</span><strong class="text-olive">+${Math.round((def.groveYieldBonus || 0.45) * 100)} % (r=${def.groveRadius || 4})</strong></div>`
            : '';

      bodyHtml = `
        <div class="insp-title">${def.name} ${b.ruined ? '<span class="tier-badge badge-danger">En ruines</span>' : sanctBadge}</div>
        ${blessTag}
        <div class="insp-grid">
          ${def.workers > 0 ? `<div><span>Ouvriers</span><strong>${b.workersAssigned} / ${b.workersNeeded}</strong></div>` : ''}
          ${def.workers > 0 ? `<div><span>Rendement</span><strong>${Math.round(b.efficiency * 100)}%</strong></div>` : ''}
          ${def.workers > 0 ? `<div><span>Accès route</span><strong class="${!b.hasRoadAccess ? 'text-danger' : ''}">${roadStatus}</strong></div>` : ''}
          ${oliveSynergyRows}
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
      if (!this._inspectorFooterVisible) {
        this.els.inspectorFooter.classList.remove('hidden');
        this._inspectorFooterVisible = true;
      }
      const nextLabel = b.ruined
        ? 'Déblayer les ruines (Gratuit)'
        : 'Démolir cet édifice';
      if (this._inspectorDemolishLabel !== nextLabel) {
        this._inspectorDemolishLabel = nextLabel;
        this.els.inspectorDemolishBtn.textContent = nextLabel;
      }
    }
  }
}
