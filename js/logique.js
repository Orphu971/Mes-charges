// Règles de l'application, sans accès à la page ni au stockage.
// Les montants sont des centimes entiers. Aucune fonction ne modifie l'état reçu.

export const etatVide = () => ({ version: 4, charges: [] });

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

// Le salaire moins les besoins va à 60 % aux envies et 40 % à l'épargne (le rapport 30/20).
// Les envies déjà en carrés sont prises dans leur part ; si elles la dépassent, l'épargne diminue.
export function repartir(salaire, lignes) {
  const somme = (envie) => lignes.reduce((s, l) => s + (l.pause || l.envie !== envie ? 0 : l.centimes), 0);
  const besoins = somme(false);
  const engagees = somme(true);
  const reste = Math.max(0, salaire - besoins);
  const envies = Math.max(engagees, Math.round(reste * 0.6));
  const epargne = Math.max(0, reste - envies);
  const manque = Math.max(0, besoins + engagees - salaire);
  const p = (v) => Math.round((v / salaire) * 100);
  const parts = [p(besoins), p(envies), epargne ? 100 - p(besoins) - p(envies) : 0];
  return { besoins, envies, epargne, engagees, manque, parts };
}

// ---------- Anciennes versions ----------
// 1 : des mois ; on garde ce qui est payé dans le dernier. 2 : sans famille ni pause. 3 : sans envie.
export function convertir(ancien) {
  const { mois, ...reste } = ancien;
  let { charges } = ancien;
  if (ancien.version === 1) {
    const lignes = mois[Object.keys(mois).sort().at(-1)] ?? [];
    const payees = new Set(lignes.filter((l) => l.payee).map((l) => l.id));
    charges = charges.map((c) => ({ ...c, payee: payees.has(c.id) }));
  }
  if (ancien.version < 3) charges = charges.map((c) => ({ ...c, famille: devinerFamille(c.nom), pause: false }));
  return { ...reste, version: 4, charges: charges.map((c) => ({ ...c, envie: devinerEnvie(c.nom) })) };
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
