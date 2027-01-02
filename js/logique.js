// Règles de l'application, sans accès à la page ni au stockage.
// Les montants sont des centimes entiers. Aucune fonction ne modifie l'état reçu.

export const etatVide = () => ({ version: 5, charges: [], categories: [], depenses: [] });

// La date du jour est « AAAA-MM-JJ ». Le 31 compte pour le dernier jour d'un mois plus court.
export function statut(ligne, iso) {
  if (ligne.pause) return 'pause';
  if (ligne.payee) return 'payee';
  const [a, m, j] = iso.split('-').map(Number);
  const dernier = new Date(Date.UTC(a, m, 0)).getUTCDate();
  return Math.min(ligne.jour, dernier) <= j ? 'verifier' : 'venir';
}

export function taille(centimes) {
  if (centimes >= 50000) return 'grand';
  return centimes >= 3000 ? 'moyen' : 'petit';
}

export const trier = (lignes) => [...lignes].sort((a, b) => b.centimes - a.centimes || a.jour - b.jour);

// Ordre d'affichage des lignes triées, pour que les carrés s'emboîtent sans trou :
// si un grand est seul sur sa rangée, quatre petits occupent la place à côté de lui.
export function disposer(triees) {
  const actives = triees.filter((l) => !l.pause);
  const de = (t) => actives.filter((l) => taille(l.centimes) === t);
  const [grands, moyens, petits] = [de('grand'), de('moyen'), de('petit')];
  const n = grands.length % 2 && petits.length >= 4 ? 4 : 0;
  return [...grands, ...petits.slice(0, n), ...moyens, ...petits.slice(n), ...triees.filter((l) => l.pause)];
}

export function resume(lignes, iso) {
  const r = { reste: 0, paye: 0, prevu: 0, payees: 0, total: 0, averifier: 0, pause: 0 };
  for (const l of lignes) {
    if (l.pause) { r.pause += 1; continue; }
    r.total += 1;
    r.prevu += l.centimes;
    if (l.payee) { r.payees += 1; r.paye += l.centimes; continue; }
    r.reste += l.centimes;
    if (statut(l, iso) === 'verifier') r.averifier += 1;
  }
  return r;
}

const changerCharges = (etat, f) => ({ ...etat, charges: f(etat.charges) });
const changerUne = (etat, id, f) => changerCharges(etat, (cs) => cs.map((c) => (c.id === id ? f(c) : c)));

export const basculer = (etat, id) => changerUne(etat, id, (c) => ({ ...c, payee: !c.payee }));
export const ajouter = (etat, { nom, centimes, jour, famille, envie }, id) =>
  changerCharges(etat, (cs) => [...cs, { id, nom, centimes, jour, famille, envie, payee: false, pause: false }]);
export const modifier = (etat, id, { nom, centimes, jour, famille, envie }) =>
  changerUne(etat, id, (c) => ({ ...c, nom, centimes, jour, famille, envie }));
export const supprimer = (etat, id) => changerCharges(etat, (cs) => cs.filter((c) => c.id !== id));
export const toutRemettre = (etat) => changerCharges(etat, (cs) => cs.map((c) => ({ ...c, payee: false })));

// Mettre en pause sort la charge du total sans la supprimer ; la reprendre la remet à payer.
export const pauser = (etat, id) => changerUne(etat, id, (c) => ({ ...c, pause: !c.pause, payee: false }));

// ---------- Familles ----------
export const FAMILLES = [
  { id: 'maison', nom: 'Maison' }, { id: 'credits', nom: 'Crédits' }, { id: 'abonnements', nom: 'Abonnements' },
  { id: 'assurances', nom: 'Assurances' }, { id: 'impots', nom: 'Impôts' }, { id: 'transport', nom: 'Transport' },
  { id: 'sante', nom: 'Santé' }, { id: 'autres', nom: 'Autres' },
];

// La première famille dont un mot apparaît l'emporte : « Crédit voiture » est un crédit.
const INDICES = [
  ['impots', 'impots?|taxes?|tresor'],
  ['credits', 'prets?|credits?|emprunts?'],
  ['assurances', 'assurances?'],
  ['sante', 'mutuelle|sante|medecin|pharmacie'],
  ['transport', 'voiture|vehicule|auto|moto|scooter|carburant|essence|bus|train|parking|garagiste'],
  ['abonnements', 'abonnements?|internet|box|fibre|telephone|mobile|forfait|tv|tele|netflix|disney|prime|amazon|canal|spotify|deezer|musique|films?|series?|cloud|ia|journal|salle|sport'],
  ['maison', 'loyer|logement|maison|appartement|electricite|edf|eau|gaz|syndic|syndicat|copropriete|charges'],
].map(([id, mots]) => [id, new RegExp(`\\b(?:${mots})\\b`)]);

const simplifier = (nom) => nom.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');

export function devinerFamille(nom) {
  const t = simplifier(nom);
  return INDICES.find(([, r]) => r.test(t))?.[0] ?? 'autres';
}

const LOISIRS = /\b(?:netflix|disney|prime|amazon|canal|spotify|deezer|musique|films?|series?|cinema|jeux?|sport|loisirs?|sorties?|restaurants?|vacances|voyages?)\b/;
export const devinerEnvie = (nom) => LOISIRS.test(simplifier(nom));

export function parFamille(lignes) {
  const sommes = new Map();
  for (const l of lignes) sommes.set(l.famille, (sommes.get(l.famille) ?? 0) + (l.pause ? 0 : l.centimes));
  return [...sommes].map(([id, centimes]) => ({ id, centimes })).sort((a, b) => b.centimes - a.centimes);
}

// ---------- Salaire et règle 50/30/20 ----------
export const changerSalaire = (etat, centimes) => ({ ...etat, salaire: centimes });

// Le salaire moins les besoins va à 60 % au confort et 40 % à l'épargne (le rapport 30/20).
// Les carrés « confort » et les dépenses quotidiennes sont pris dans cette part ; au-delà, l'épargne diminue.
export function repartir(salaire, lignes, depenses = 0) {
  const somme = (envie) => lignes.reduce((s, l) => s + (l.pause || l.envie !== envie ? 0 : l.centimes), 0);
  const besoins = somme(false);
  const engagees = somme(true);
  const pris = engagees + depenses;
  const libre = Math.max(0, salaire - besoins);
  const part = Math.round(libre * 0.6);
  const envies = Math.max(part, pris);
  const epargne = Math.max(0, libre - envies);
  const manque = Math.max(0, besoins + pris - salaire);
  const p = (v) => Math.round((v / salaire) * 100);
  const parts = [p(besoins), p(envies), epargne ? 100 - p(besoins) - p(envies) : 0];
  return { besoins, part, envies, engagees, reste: part - pris, epargne, manque, parts };
}

// ---------- Confort : catégories et dépenses quotidiennes ----------
export const ajouterCategorie = (etat, nom, id) => ({ ...etat, categories: [...etat.categories, { id, nom }] });
export const renommerCategorie = (etat, id, nom) =>
  ({ ...etat, categories: etat.categories.map((c) => (c.id === id ? { ...c, nom } : c)) });
export const supprimerCategorie = (etat, id) =>
  ({ ...etat, categories: etat.categories.filter((c) => c.id !== id), depenses: etat.depenses.filter((d) => d.categorie !== id) });

export const ajouterDepense = (etat, { categorie, centimes, date, note }, id) =>
  ({ ...etat, depenses: [...etat.depenses, { id, categorie, centimes, date, note }] });
export const modifierDepense = (etat, id, { categorie, centimes, date, note }) =>
  ({ ...etat, depenses: etat.depenses.map((d) => (d.id === id ? { id, categorie, centimes, date, note } : d)) });
export const supprimerDepense = (etat, id) => ({ ...etat, depenses: etat.depenses.filter((d) => d.id !== id) });
export const viderDepenses = (etat) => ({ ...etat, depenses: [] });
export const totalDepenses = (depenses) => depenses.reduce((s, d) => s + d.centimes, 0);

// Journées de la plus récente à la plus ancienne ; dans une journée, la dernière saisie d'abord.
export function parDate(depenses) {
  const g = new Map();
  for (const d of depenses) g.set(d.date, [d, ...(g.get(d.date) ?? [])]);
  return [...g].sort(([a], [b]) => (a < b ? 1 : -1)).map(([date, ds]) => ({ date, centimes: totalDepenses(ds), depenses: ds }));
}

// Ce qu'on peut dépenser chaque jour jusqu'à la fin du mois, aujourd'hui compris.
export function parJour(reste, iso) {
  const [a, m, j] = iso.split('-').map(Number);
  const dernier = new Date(Date.UTC(a, m, 0)).getUTCDate();
  const jours = dernier - j + 1;
  return { centimes: Math.floor(Math.max(0, reste) / jours), jours, dernier };
}

// ---------- Anciennes versions ----------
// 1 : des mois ; on garde ce qui est payé dans le dernier. 2 : sans famille ni pause. 3 : sans envie. 4 : sans page Confort.
export function convertir(ancien) {
  const { mois, ...reste } = ancien;
  let { charges } = ancien;
  if (ancien.version === 1) {
    const lignes = mois[Object.keys(mois).sort().at(-1)] ?? [];
    const payees = new Set(lignes.filter((l) => l.payee).map((l) => l.id));
    charges = charges.map((c) => ({ ...c, payee: payees.has(c.id) }));
  }
  if (ancien.version < 3) charges = charges.map((c) => ({ ...c, famille: devinerFamille(c.nom), pause: false }));
  if (ancien.version < 4) charges = charges.map((c) => ({ ...c, envie: devinerEnvie(c.nom) }));
  return { ...reste, version: 5, charges, categories: [], depenses: [] };
}

// « 1 234,50 », « 34.5 », « 20 € » → centimes ; null si ce n'est pas un montant positif.
export function lireMontant(texte) {
  const t = String(texte ?? '').replace(/[\s€]/g, '');
  const m = /^(\d{1,7})(?:[.,](\d{1,2}))?$/.exec(t);
  if (!m) return null;
  return Number(m[1]) * 100 + Number((m[2] ?? '').padEnd(2, '0')) || null;
}

export function formater(centimes) {
  const d = centimes % 100 ? 2 : 0;
  return (centimes / 100).toLocaleString('fr-FR', { style: 'currency', currency: 'EUR', minimumFractionDigits: d, maximumFractionDigits: d });
}
