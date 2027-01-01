import { demarrer } from './ui.js';

// Le navigateur peut refuser jusqu'à l'accès au stockage : l'écran l'explique.
let stockage = null;
try { stockage = window.localStorage; } catch { /* stockage bloqué */ }
demarrer(stockage);

// Hors connexion, et demande au navigateur de ne pas effacer les données pour faire de la place.
navigator.serviceWorker?.register('sw.js').catch(() => {});
navigator.storage?.persist?.().catch(() => {});
