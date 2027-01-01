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
  eq(L.convertir(v1), { version: 4, charges: [{ ...c, payee: true, famille: 'abonnements', pause: false, envie: false }] });
  eq(L.convertir({ version: 2, charges: [{ ...c, payee: true }] }), L.convertir(v1));
  const v3 = { version: 3, salaire: 5, charges: [{ ...c, nom: 'Netflix', payee: false, famille: 'sante', pause: true }] };
  eq(L.convertir(v3), { version: 4, salaire: 5, charges: [{ ...v3.charges[0], envie: true }] });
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

test('répartir le salaire : besoins, puis le reste à 60 % envies et 40 % épargne', () => {
  const r = (s, ...cs) => L.repartir(s, cs.map(([centimes, envie = false, pause = false]) => ({ centimes, envie, pause })));
  eq(r(200000, [100000]), { besoins: 100000, envies: 60000, epargne: 40000, engagees: 0, manque: 0, parts: [50, 30, 20] });
  // une envie déjà en carré est prise dans la part des envies, sans changer l'épargne
  eq(r(200000, [100000], [20000, true], [9999, false, true]), { besoins: 100000, envies: 60000, epargne: 40000, engagees: 20000, manque: 0, parts: [50, 30, 20] });
  // au-delà de cette part, les envies mordent sur l'épargne
  eq(r(200000, [100000], [80000, true]), { besoins: 100000, envies: 80000, epargne: 20000, engagees: 80000, manque: 0, parts: [50, 40, 10] });
  eq(r(100000, [90000], [20000, true]), { besoins: 90000, envies: 20000, epargne: 0, engagees: 20000, manque: 10000, parts: [90, 20, 0] });
  eq(r(100000, [120050]), { besoins: 120050, envies: 0, epargne: 0, engagees: 0, manque: 20050, parts: [120, 0, 0] });
  const x = r(100001, [33333]);
  eq(x.besoins + x.envies + x.epargne, 100001);
  eq(x.parts[0] + x.parts[1] + x.parts[2], 100);
});

test('envie proposée d’après le nom', () => {
  eq(['Netflix', 'Musique', 'Salle de sport', 'Internet', 'Loyer', 'Eau', ''].map(L.devinerEnvie), [true, true, true, false, false, false, false]);
});

test('le salaire est gardé quand on recommence', () => {
  const e = L.changerSalaire(base(), 200000);
  eq(L.toutRemettre(e).salaire, 200000);
  eq(L.changerSalaire(e, null).salaire, null);
});
