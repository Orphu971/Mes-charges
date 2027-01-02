import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as L from '../js/logique.js';

const eq = assert.deepEqual;
// Charges inventées
const base = () => L.ajouter(L.ajouter(L.etatVide(), { nom: 'Logement', centimes: 60000, jour: 5, famille: 'maison', envie: false }, 'a'),
  { nom: 'Internet', centimes: 3500, jour: 12, famille: 'abonnements', envie: false }, 'b');
const gel = (o) => { Object.values(o).forEach((v) => v && typeof v === 'object' && gel(v)); return Object.freeze(o); };

test('statut', () => {
  eq(L.statut({ jour: 12, payee: false }, '2027-01-11'), 'venir');
  eq(L.statut({ jour: 12, payee: false }, '2027-01-12'), 'verifier');
  eq(L.statut({ jour: 12, payee: true }, '2027-01-01'), 'payee');
  eq(L.statut({ jour: 31, payee: false }, '2027-02-28'), 'verifier');
  eq(L.statut({ jour: 31, payee: false }, '2027-01-30'), 'venir');
});

test('résumé', () => {
  const l = [{ centimes: 60000, jour: 5, payee: true }, { centimes: 10000, jour: 20, payee: false }, { centimes: 2500, jour: 12, payee: false }, { centimes: 9900, jour: 1, payee: false, pause: true }];
  eq(L.resume(l, '2027-01-12'), { reste: 12500, paye: 60000, prevu: 72500, payees: 1, total: 3, averifier: 1, pause: 1 });
});

test('basculer, modifier, supprimer, tout remettre', () => {
  const e = gel(base());
  const p = gel(L.basculer(e, 'a'));
  eq(p.charges.map((c) => c.payee), [true, false]);
  eq(L.basculer(p, 'a'), e);
  eq(L.modifier(p, 'a', { nom: 'Loyer', centimes: 61000, jour: 6, famille: 'maison', envie: true }).charges[0], { id: 'a', nom: 'Loyer', centimes: 61000, jour: 6, famille: 'maison', envie: true, payee: true, pause: false });
  eq(L.supprimer(p, 'a').charges.map((c) => c.id), ['b']);
  eq(L.toutRemettre(p), e);
});

test('convertir la première version', () => {
  const c = { id: 'a', nom: 'Internet', centimes: 3500, jour: 12 };
  const v1 = { version: 1, charges: [c], mois: { '2027-01': [{ ...c, payee: false }], '2027-02': [{ ...c, centimes: 4000, payee: true }] } };
  eq(L.convertir(v1), { ...L.etatVide(), charges: [{ ...c, payee: true, famille: 'abonnements', pause: false, envie: false }] });
  eq(L.convertir({ version: 2, charges: [{ ...c, payee: true }] }), L.convertir(v1));
  const v3 = { version: 3, salaire: 5, charges: [{ ...c, nom: 'Netflix', payee: false, famille: 'sante', pause: true }] };
  eq(L.convertir(v3), { ...L.etatVide(), salaire: 5, charges: [{ ...v3.charges[0], envie: true }] });
  const v4 = { version: 4, salaire: 5, charges: [{ ...v3.charges[0], envie: false }] };
  eq(L.convertir(v4), { ...v4, version: 5, categories: [], depenses: [] });
  eq(L.convertir({ version: 1, charges: [], mois: {} }), L.etatVide());
});

test('taille', () => {
  eq([50000, 49999, 3000, 2999].map(L.taille), ['grand', 'moyen', 'moyen', 'petit']);
});

test('tri : montant décroissant puis jour', () => {
  const t = L.trier([{ id: 1, centimes: 5, jour: 9 }, { id: 2, centimes: 9, jour: 1 }, { id: 3, centimes: 5, jour: 2 }]);
  eq(t.map((x) => x.id), [2, 3, 1]);
});

test('lire un montant', () => {
  eq(['1 234,50', '1\u202f234,50', '34.5', '20 €', '1,005', '12,'].map(L.lireMontant), [123450, 123450, 3450, 2000, null, null]);
  eq(['', 'abc', '-5', '0', '1.234,50', '12a', null, '99999999999'].map(L.lireMontant), Array(8).fill(null));
});

test('formater', () => {
  eq(L.formater(123450), '1\u202f234,50\u00a0€');
  eq(L.formater(70000), '700\u00a0€');
  eq(L.formater(0), '0\u00a0€');
});

test('disposer : un grand carré seul sur sa rangée reçoit quatre petits à côté', () => {
  const l = (...c) => c.map((centimes, id) => ({ id, centimes }));
  const ids = (x) => L.disposer(x).map((y) => y.id);
  eq(ids(l(60000, 5000, 400, 300, 200, 100, 50)), [0, 2, 3, 4, 5, 1, 6]);
  eq(ids(l(70000, 60000, 5000, 400, 300, 200, 100)), [0, 1, 2, 3, 4, 5, 6]);
  eq(ids(l(60000, 5000, 400)), [0, 1, 2]);
  eq(ids([]), []);
});

test('pause : hors du total, jamais payée, conservée quand on recommence', () => {
  const p = gel(L.pauser(L.basculer(base(), 'a'), 'a'));
  eq([p.charges[0].pause, p.charges[0].payee], [true, false]);
  eq(L.statut(p.charges[0], '2027-01-31'), 'pause');
  eq(L.resume(p.charges, '2027-01-01').reste, 3500);
  eq(L.toutRemettre(p).charges[0].pause, true);
  eq(L.pauser(p, 'a'), base());
  eq(L.disposer(p.charges).map((c) => c.id), ['b', 'a']);
});

test('total par famille, du plus lourd au plus léger, sans les pauses', () => {
  const l = [['abonnements', 1000], ['maison', 5000], ['abonnements', 2000], ['abonnements', 700, true], ['sante', 300, true]]
    .map(([famille, centimes, pause = false]) => ({ famille, centimes, pause }));
  eq(L.parFamille(l), [{ id: 'maison', centimes: 5000 }, { id: 'abonnements', centimes: 3000 }, { id: 'sante', centimes: 0 }]);
});

test('famille proposée d’après le nom', () => {
  const f = { 'Prêt maison': 'credits', 'Crédit voiture': 'credits', 'Assurance auto': 'assurances', 'Électricité': 'maison', Eau: 'maison',
    'Impôts': 'impots', Netflix: 'abonnements', 'Téléphone': 'abonnements', Mutuelle: 'sante', 'Maintenance voiture': 'transport', Bateau: 'autres', '': 'autres' };
  for (const [nom, id] of Object.entries(f)) eq(L.devinerFamille(nom), id, nom);
  for (const id of new Set(Object.values(f))) assert.ok(L.FAMILLES.some((x) => x.id === id), id);
});

test('répartir le salaire : besoins, puis le reste à 60 % confort et 40 % épargne', () => {
  const r = (s, d, ...cs) => L.repartir(s, cs.map(([centimes, envie = false, pause = false]) => ({ centimes, envie, pause })), d);
  const cas = (x, attendu) => eq(Object.fromEntries(Object.keys(attendu).map((k) => [k, x[k]])), attendu);
  cas(r(200000, 0, [100000]), { besoins: 100000, part: 60000, envies: 60000, reste: 60000, epargne: 40000, manque: 0, parts: [50, 30, 20] });
  // les carrés « confort » et les dépenses quotidiennes sont pris dans la part, sans changer l'épargne
  cas(r(200000, 5000, [100000], [20000, true], [9999, false, true]), { part: 60000, envies: 60000, engagees: 20000, reste: 35000, epargne: 40000, parts: [50, 30, 20] });
  // au-delà de la part, le confort mord sur l'épargne
  cas(r(200000, 60000, [100000], [20000, true]), { envies: 80000, reste: -20000, epargne: 20000, manque: 0, parts: [50, 40, 10] });
  cas(r(100000, 20000, [90000]), { envies: 20000, reste: -14000, epargne: 0, manque: 10000, parts: [90, 20, 0] });
  cas(r(100000, 0, [120050]), { besoins: 120050, envies: 0, reste: 0, epargne: 0, manque: 20050, parts: [120, 0, 0] });
  const x = r(100001, 0, [33333]);
  eq(x.besoins + x.envies + x.epargne, 100001);
});

test('budget par jour jusqu’à la fin du mois, aujourd’hui compris', () => {
  eq(L.parJour(31000, '2027-01-01'), { centimes: 1000, jours: 31, dernier: 31 });
  eq(L.parJour(1000, '2027-02-26'), { centimes: 333, jours: 3, dernier: 28 });
  eq(L.parJour(-500, '2027-01-31'), { centimes: 0, jours: 1, dernier: 31 });
});

test('catégories et dépenses', () => {
  const d = (categorie, centimes, date, note = '') => ({ categorie, centimes, date, note });
  let e = L.ajouterCategorie(L.ajouterCategorie(gel(L.etatVide()), 'Courses', 'c'), 'Sorties', 's');
  e = L.ajouterDepense(e, d('c', 1200, '2027-01-02'), '1');
  e = L.ajouterDepense(e, d('s', 3000, '2027-01-03', 'Ciné'), '2');
  e = gel(L.ajouterDepense(e, d('c', 800, '2027-01-03'), '3'));
  eq(L.totalDepenses(e.depenses), 5000);
  eq(L.parDate(e.depenses).map((g) => [g.date, g.centimes, g.depenses.map((x) => x.id)]), [['2027-01-03', 3800, ['3', '2']], ['2027-01-02', 1200, ['1']]]);
  eq(L.modifierDepense(e, '1', d('s', 500, '2027-01-01')).depenses[0], { id: '1', ...d('s', 500, '2027-01-01') });
  eq(L.supprimerDepense(e, '1').depenses.map((x) => x.id), ['2', '3']);
  eq(L.renommerCategorie(e, 'c', 'Marché').categories[0], { id: 'c', nom: 'Marché' });
  const s = L.supprimerCategorie(e, 'c');
  eq([s.categories.map((x) => x.id), s.depenses.map((x) => x.id)], [['s'], ['2']]);
  eq([L.viderDepenses(e).depenses, L.viderDepenses(e).categories], [[], e.categories]);
  eq(L.toutRemettre(e).depenses, e.depenses);
});

test('envie proposée d’après le nom', () => {
  eq(['Netflix', 'Musique', 'Salle de sport', 'Internet', 'Loyer', 'Eau', ''].map(L.devinerEnvie), [true, true, true, false, false, false, false]);
});

test('le salaire est gardé quand on recommence', () => {
  const e = L.changerSalaire(base(), 200000);
  eq(L.toutRemettre(e).salaire, 200000);
  eq(L.changerSalaire(e, null).salaire, null);
});
