// Page Confort : des catégories où l'on note ses dépenses quotidiennes.
import * as L from './logique.js';
import { $, aujourdhui, element, enSaisie, motLePlusLong, pluriel } from './outils.js';

const IDEES = ['Courses', 'Restaurants', 'Carburant', 'Sorties', 'Achats'];
let app; // { etat(), changer(etat), confirmer(...), edition() }
let depenseOuverte = null;
let categorieOuverte = null;

const enDate = (iso) => { const [a, m, j] = iso.split('-').map(Number); return new Date(a, m - 1, j); };
function nomJour(iso) {
  const ecart = Math.round((enDate(aujourdhui()) - enDate(iso)) / 86400000);
  if (ecart === 0) return "Aujourd'hui";
  if (ecart === 1) return 'Hier';
  const t = enDate(iso).toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' });
  return t[0].toUpperCase() + t.slice(1);
}

// ---------- Affichage ----------
function carreCategorie(c, depenses) {
  const b = element('button', 'carre moyen categorie');
  b.type = 'button';
  b.dataset.id = c.id;
  b.style.setProperty('--mot', motLePlusLong(c.nom));
  const siennes = depenses.filter((d) => d.categorie === c.id);
  b.append(element('span', 'nom', c.nom), element('span', 'montant', L.formater(L.totalDepenses(siennes))),
    element('span', 'quand', siennes.length ? pluriel(siennes.length, 'dépense') : 'Aucune'));
  b.setAttribute('aria-label', `${app.edition() ? 'Modifier' : 'Ajouter une dépense dans'} ${c.nom}, ${b.children[1].textContent}`);
  return b;
}

function journal(etat) {
  return L.parDate(etat.depenses).map((g) => {
    const bloc = element('section', 'journee');
    const titre = element('h3', '');
    titre.append(element('span', '', nomJour(g.date)), element('span', '', L.formater(g.centimes)));
    bloc.append(titre, ...g.depenses.map((d) => {
      const b = element('button', 'depense');
      b.type = 'button';
      b.dataset.id = d.id;
      const nom = element('span', 'quoi', etat.categories.find((c) => c.id === d.categorie).nom);
      if (d.note) nom.append(element('small', '', d.note));
      b.append(nom, element('span', '', L.formater(d.centimes)));
      return b;
    }));
    return bloc;
  });
}

export function afficherConfort() {
  const etat = app.etat();
  const iso = aujourdhui();
  const depense = L.totalDepenses(etat.depenses);
  const r = etat.salaire ? L.repartir(etat.salaire, etat.charges, depense) : null;

  const total = L.formater(r ? r.reste : depense);
  $('c-libelle').textContent = r ? 'Reste pour le confort' : 'Dépensé';
  $('c-total').textContent = total;
  $('c-total').style.setProperty('--n', total.length);

  const j = L.parJour(r?.reste ?? 0, iso);
  const mois = enDate(iso).toLocaleDateString('fr-FR', { month: 'long' });
  const parJour = L.formater(j.centimes >= 100 ? Math.floor(j.centimes / 100) * 100 : j.centimes);
  $('c-jour').textContent = !r || r.reste <= 0 ? '' : j.jours === 1 ? "Pour aujourd'hui, dernier jour du mois" : `${parJour} par jour jusqu'au ${j.dernier} ${mois}`;
  const duJour = L.totalDepenses(etat.depenses.filter((d) => d.date === iso));
  $('c-detail').textContent = `Aujourd'hui : ${L.formater(duJour)} dépensé${duJour >= 200 ? 's' : ''}${r?.engagees ? ` · ${L.formater(r.engagees)} déjà pris par tes carrés confort` : ''}`;

  $('vider').hidden = !etat.depenses.length;
  $('c-accueil').hidden = etat.categories.length > 0;
  const plus = element('button', 'carre moyen plus', 'Nouvelle catégorie');
  plus.id = 'nouvelle-categorie';
  plus.type = 'button';
  $('categories').replaceChildren(...etat.categories.map((c) => carreCategorie(c, etat.depenses)), ...(etat.categories.length ? [plus] : []));
  $('depenses').replaceChildren(...journal(etat));
  return `${$('c-libelle').textContent} ${total}. ${$('c-jour').textContent}`;
}

// ---------- Fiches ----------
function erreur(champ, zone, texte) {
  $(zone).textContent = texte;
  $(champ).setAttribute('aria-invalid', Boolean(texte));
}

function ouvrirCategorie(id) {
  const c = app.etat().categories.find((x) => x.id === id);
  categorieOuverte = c ? id : null;
  $('cat-titre').textContent = c ? 'Modifier la catégorie' : 'Nouvelle catégorie';
  $('cat-nom').value = c ? c.nom : '';
  $('cat-supprimer').hidden = !c;
  erreur('cat-nom', 'e-cat', '');
  $('fiche-categorie').showModal();
}

function ouvrirDepense(id, categorie) {
  const { categories, depenses } = app.etat();
  const d = depenses.find((x) => x.id === id);
  depenseOuverte = d ? id : null;
  $('d-titre').textContent = d ? 'Modifier la dépense' : 'Nouvelle dépense';
  $('d-montant').value = d ? enSaisie(d.centimes) : '';
  $('d-categorie').replaceChildren(...categories.map((c) => new Option(c.nom, c.id)));
  // À défaut, la catégorie de la dernière dépense.
  $('d-categorie').value = d?.categorie ?? categorie ?? depenses.at(-1)?.categorie ?? categories[0].id;
  $('d-date').value = d ? d.date : aujourdhui();
  $('d-note').value = d ? d.note : '';
  $('d-supprimer').hidden = !d;
  erreur('d-montant', 'e-montant-d', '');
  erreur('d-date', 'e-date-d', '');
  $('fiche-depense').showModal();
}

export function ajouterConfort() {
  if (app.etat().categories.length) ouvrirDepense(null);
  else ouvrirCategorie(null);
}

export function demarrerConfort(liens) {
  app = liens;
  const clic = (id, f) => $(id).addEventListener('click', f);
  const creer = (nom) => app.changer(L.ajouterCategorie(app.etat(), nom, crypto.randomUUID()));

  $('idees').append(...IDEES.map((nom) => { const b = element('button', '', nom); b.type = 'button'; return b; }));
  $('idees').addEventListener('click', (e) => { if (e.target.closest('button')) creer(e.target.textContent); });
  $('categories').addEventListener('click', (e) => {
    const b = e.target.closest('button');
    if (!b) return;
    if (!b.dataset.id) ouvrirCategorie(null);
    else if (app.edition()) ouvrirCategorie(b.dataset.id);
    else ouvrirDepense(null, b.dataset.id);
  });
  $('depenses').addEventListener('click', (e) => { const b = e.target.closest('button'); if (b) ouvrirDepense(b.dataset.id); });
  clic('vider', () => app.confirmer('Repartir à zéro ?', 'Toutes les dépenses notées seront effacées. Tes catégories et tes charges ne changent pas.', 'Effacer', () => app.changer(L.viderDepenses(app.etat()))));

  $('cat-nom').addEventListener('input', () => erreur('cat-nom', 'e-cat', ''));
  $('fiche-categorie').querySelector('form').addEventListener('submit', (e) => {
    e.preventDefault();
    const nom = $('cat-nom').value.trim();
    if (!nom) { erreur('cat-nom', 'e-cat', 'Donne un nom à la catégorie.'); $('cat-nom').focus(); return; }
    $('fiche-categorie').close();
    if (categorieOuverte) app.changer(L.renommerCategorie(app.etat(), categorieOuverte, nom));
    else creer(nom);
  });
  clic('cat-annuler', () => $('fiche-categorie').close());
  clic('cat-supprimer', () => {
    const id = categorieOuverte;
    const n = app.etat().depenses.filter((d) => d.categorie === id).length;
    const finir = () => { $('fiche-categorie').close(); app.changer(L.supprimerCategorie(app.etat(), id)); };
    app.confirmer('Supprimer cette catégorie ?', n ? `Elle contient ${pluriel(n, 'dépense')}, qui ser${n > 1 ? 'ont effacées' : 'a effacée'} aussi.` : 'Elle ne contient aucune dépense.', 'Supprimer', finir);
  });

  $('d-montant').addEventListener('input', () => erreur('d-montant', 'e-montant-d', ''));
  $('d-date').addEventListener('input', () => erreur('d-date', 'e-date-d', ''));
  $('fiche-depense').querySelector('form').addEventListener('submit', (e) => {
    e.preventDefault();
    const centimes = L.lireMontant($('d-montant').value);
    const date = $('d-date').value;
    erreur('d-montant', 'e-montant-d', centimes ? '' : 'Écris un montant, par exemple 12,50.');
    erreur('d-date', 'e-date-d', date ? '' : 'Choisis une date.');
    if (!centimes || !date) { $(centimes ? 'd-date' : 'd-montant').focus(); return; }
    const valeurs = { categorie: $('d-categorie').value, centimes, date, note: $('d-note').value.trim() };
    $('fiche-depense').close();
    app.changer(depenseOuverte ? L.modifierDepense(app.etat(), depenseOuverte, valeurs) : L.ajouterDepense(app.etat(), valeurs, crypto.randomUUID()));
  });
  clic('d-annuler', () => $('fiche-depense').close());
  clic('d-supprimer', () => { $('fiche-depense').close(); app.changer(L.supprimerDepense(app.etat(), depenseOuverte)); });
}
