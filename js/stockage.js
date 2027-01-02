// Lecture, écriture, export et import de l'état. Tout reste sur l'appareil.
import { etatVide, convertir, FAMILLES } from './logique.js';

export const CLE = 'mes-charges-v1';

const estObjet = (o) => o !== null && typeof o === 'object' && !Array.isArray(o);
const estCharge = (c) => estObjet(c)
  && typeof c.id === 'string' && c.id !== ''
  && typeof c.nom === 'string' && c.nom.trim() !== ''
  && Number.isSafeInteger(c.centimes) && c.centimes > 0
  && Number.isInteger(c.jour) && c.jour >= 1 && c.jour <= 31;
const idsUniques = (l) => new Set(l.map((x) => x.id)).size === l.length;

const sontLignes = (ls) => Array.isArray(ls)
  && ls.every((l) => estCharge(l) && typeof l.payee === 'boolean') && idsUniques(ls);

const estRecent = (e, version) => estObjet(e) && e.version === version && sontLignes(e.charges)
  && (e.salaire == null || (Number.isSafeInteger(e.salaire) && e.salaire > 0))
  && e.charges.every((c) => typeof c.pause === 'boolean' && FAMILLES.some((f) => f.id === c.famille));
const ontEnvie = (e) => e.charges.every((c) => typeof c.envie === 'boolean');

const estDate = (d) => /^\d{4}-\d{2}-\d{2}$/.test(d) && !Number.isNaN(Date.parse(d)) && new Date(d).toISOString().startsWith(d);
const estCategorie = (c) => estObjet(c) && typeof c.id === 'string' && c.id !== '' && typeof c.nom === 'string' && c.nom.trim() !== '';
const estDepense = (d, categories) => estObjet(d) && typeof d.id === 'string' && d.id !== ''
  && categories.some((c) => c.id === d.categorie) && Number.isSafeInteger(d.centimes) && d.centimes > 0
  && estDate(d.date) && typeof d.note === 'string';

export const valider = (e) => estRecent(e, 5) && ontEnvie(e)
  && Array.isArray(e.categories) && e.categories.every(estCategorie) && idsUniques(e.categories)
  && Array.isArray(e.depenses) && e.depenses.every((d) => estDepense(d, e.categories)) && idsUniques(e.depenses);

const estVersion2 = (e) => estObjet(e) && e.version === 2 && sontLignes(e.charges);
const estVersion1 = (e) => estObjet(e) && e.version === 1
  && Array.isArray(e.charges) && e.charges.every(estCharge) && idsUniques(e.charges)
  && estObjet(e.mois) && Object.values(e.mois).every(sontLignes);

export function importer(texte) {
  try {
    const e = JSON.parse(texte);
    if (estVersion1(e) || estVersion2(e) || estRecent(e, 3) || (estRecent(e, 4) && ontEnvie(e))) return convertir(e);
    return valider(e) ? e : null;
  } catch {
    return null;
  }
}

export const exporter = (etat) => JSON.stringify(etat, null, 1);

// Des données illisibles sont signalées, jamais effacées.
export function lire(stockage) {
  let brut;
  try {
    brut = stockage.getItem(CLE);
  } catch {
    return { etat: etatVide(), erreur: 'inaccessible' };
  }
  if (brut === null) return { etat: etatVide(), erreur: null };
  const etat = importer(brut);
  return etat ? { etat, erreur: null } : { etat: etatVide(), erreur: 'illisible' };
}

export function ecrire(stockage, etat) {
  try {
    stockage.setItem(CLE, JSON.stringify(etat));
    return true;
  } catch {
    return false;
  }
}
