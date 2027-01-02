import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as S from '../js/stockage.js';
import { etatVide, ajouter, basculer } from '../js/logique.js';

const eq = assert.deepEqual;
const faux = (v) => {
  const m = new Map(v === undefined ? [] : [[S.CLE, v]]);
  return { getItem: (k) => m.get(k) ?? null, setItem: (k, x) => m.set(k, x) };
};
const plein = () => basculer(ajouter(etatVide(), { nom: 'Internet', centimes: 3500, jour: 12, famille: 'abonnements', envie: false }, 'b'), 'b');

test('rien d’enregistré', () => eq(S.lire(faux()), { etat: etatVide(), erreur: null }));

test('écrire puis lire', () => {
  const s = faux();
  eq(S.ecrire(s, plein()), true);
  eq(S.lire(s), { etat: plein(), erreur: null });
});

test('données illisibles : signalées et laissées en place', () => {
  for (const brut of ['{abc', '{"version":1}', 'null']) {
    const s = faux(brut);
    eq(S.lire(s), { etat: etatVide(), erreur: 'illisible' });
    eq(s.getItem(S.CLE), brut);
  }
});

test('stockage inaccessible', () => {
  const s = { getItem() { throw new Error('refusé'); }, setItem() { throw new Error('plein'); } };
  eq(S.lire(s).erreur, 'inaccessible');
  eq(S.lire(null).erreur, 'inaccessible');
  eq(S.ecrire(s, plein()), false);
});

test('exporter puis importer', () => eq(S.importer(S.exporter(plein())), plein()));

test('import refusé si le fichier est invalide', () => {
  const avec = (f) => { const e = plein(); f(e); return JSON.stringify(e); };
  for (const t of ['x', '{"a":1}', 'null', '[]',
    avec((e) => { e.version = 6; }),
    avec((e) => { e.charges[0].jour = 32; }),
    avec((e) => { e.charges[0].centimes = 1.5; }),
    avec((e) => { e.charges[0].centimes = -1; }),
    avec((e) => { e.charges[0].nom = ''; }),
    avec((e) => { e.charges.push({ ...e.charges[0] }); }),
    avec((e) => { e.charges[0].famille = 'x'; }),
    avec((e) => { delete e.charges[0].pause; }),
    avec((e) => { delete e.charges[0].envie; }),
    avec((e) => { e.charges[0].payee = 'oui'; }),
  ]) eq(S.importer(t), null, t);
});

test('une sauvegarde de la première version est reprise', () => {
  const c = { id: 'b', nom: 'Internet', centimes: 3500, jour: 12 };
  const v1 = JSON.stringify({ version: 1, charges: [c], mois: { '2027-01': [{ ...c, payee: true }] } });
  eq(S.importer(v1), plein());
  eq(S.importer(JSON.stringify({ version: 2, charges: [{ ...c, payee: true }] })), plein());
  eq(S.lire(faux(v1)), { etat: plein(), erreur: null });
});

test('salaire enregistré, ou refusé s’il est invalide', () => {
  const e = { ...plein(), salaire: 200000 };
  eq(S.importer(S.exporter(e)), e);
  for (const salaire of [0, -1, 1.5, '2000']) eq(S.importer(JSON.stringify({ ...plein(), salaire })), null);
});

test('catégories et dépenses enregistrées, ou refusées si elles sont invalides', () => {
  const avec = (f) => { const e = { ...plein(), categories: [{ id: 'c', nom: 'Courses' }], depenses: [{ id: 'd', categorie: 'c', centimes: 500, date: '2027-01-02', note: '' }] }; f(e); return JSON.stringify(e); };
  eq(S.importer(avec(() => {})).depenses.length, 1);
  for (const f of [(e) => { e.depenses[0].categorie = 'x'; }, (e) => { e.depenses[0].date = '2027-02-31'; }, (e) => { e.depenses[0].centimes = 0; },
    (e) => { delete e.depenses[0].note; }, (e) => { e.categories[0].nom = ' '; }, (e) => { delete e.categories; }]) eq(S.importer(avec(f)), null, String(f));
});

test('les charges du site déjà en ligne (version 4) sont reprises', () => {
  const { categories, depenses, ...v4 } = { ...plein(), version: 4, salaire: 200000 };
  eq(S.importer(JSON.stringify(v4)), { ...plein(), salaire: 200000 });
});
