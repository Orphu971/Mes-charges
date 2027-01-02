// Affichage et gestes. Les règles sont dans logique.js.
import * as L from './logique.js';
import { lire, ecrire, exporter, importer, CLE } from './stockage.js';
import { $, aujourdhui, element, enSaisie, motLePlusLong, pluriel } from './outils.js';
import { afficherConfort, ajouterConfort, demarrerConfort } from './confort.js';

const COCHE = '<svg class="coche" viewBox="0 0 24 24" aria-hidden="true"><path d="M4 13l5 5L20 7"/></svg>';
const QUESTION = '<svg class="question" viewBox="0 0 24 24" aria-hidden="true"><path d="M7 8a5 5 0 1 1 7 4.5c-1.5.8-2 1.3-2 3M12 20.5v.1"/></svg>';
const BARRES = '<svg class="barres" viewBox="0 0 24 24" aria-hidden="true"><path d="M8 5v14M16 5v14"/></svg>';
const TRACES = {
  maison: 'M4 11l8-7 8 7v9h-5v-6H9v6H4z',
  credits: 'M3 9l9-5 9 5zM5 20h14M7 12v5M12 12v5M17 12v5',
  abonnements: 'M20 11a8 8 0 0 0-14-4L4 9M4 4v5h5M4 13a8 8 0 0 0 14 4l2-2M20 20v-5h-5',
  assurances: 'M12 3l8 3v6c0 5-4 8-8 9-4-1-8-4-8-9V6z',
  impots: 'M6 3h12v18l-3-2-3 2-3-2-3 2zM9 8h6M9 12h6',
  transport: 'M5 11l2-5h10l2 5M4 11h16v6H4zM7 17v2M17 17v2',
  sante: 'M9 4h6v5h5v6h-5v5H9v-5H4V9h5z',
  autres: 'M6 12h.01M12 12h.01M18 12h.01',
  envie: 'M12 20S4 15 4 9a4 4 0 0 1 8-1.5a4 4 0 0 1 8 1.5c0 6-8 11-8 11z',
  tout: 'M4 4h7v7H4zM13 4h7v7h-7zM4 13h7v7H4zM13 13h7v7h-7z',
};
const icone = (id) => `<svg class="trait" viewBox="0 0 24 24" aria-hidden="true"><path d="${TRACES[id]}"/></svg>`;
const nomFamille = (id) => L.FAMILLES.find((f) => f.id === id).nom;
const MOTS = { pause: 'en pause', payee: 'payée', verifier: 'à vérifier', venir: 'à venir' };

let stockage;
let etat;
let bloque = false; // vrai tant que des données illisibles sont en place : on n'écrit rien
let edition = false;
let page = 'charges'; // ou 'confort'
let enFiche = null; // identifiant de la charge ouverte, ou null pour une création
let auOui = null;
let filtre = null; // famille affichée seule, ou null pour toutes
let natureChoisie = false; // idem pour besoin ou envie
let familleChoisie = false; // vrai si l'utilisateur a choisi lui-même la famille de la nouvelle charge
const carres = new Map();

// ---------- État ----------
function message(texte, secours = false) {
  $('message').hidden = !texte;
  $('message').firstElementChild.textContent = texte;
  $('secours').hidden = !secours;
}

function changer(nouveau) {
  etat = nouveau;
  if (!bloque) {
    message(ecrire(stockage, etat) ? '' : "Le dernier changement n'est pas enregistré : ton navigateur refuse l'écriture. Libère de la place ou quitte la navigation privée, puis recommence.");
  }
  afficher();
}

function charger() {
  const r = lire(stockage);
  etat = r.etat;
  bloque = r.erreur !== null;
  edition = false;
  message({
    illisible: 'Tes charges sont illisibles sur cet appareil. Rien n’a été effacé. Importe une sauvegarde pour les retrouver.',
    inaccessible: 'Ton navigateur bloque l’enregistrement sur cet appareil. Autorise les données de ce site dans ses réglages, puis rouvre l’application.',
  }[r.erreur] ?? '', r.erreur === 'illisible');
  $('sauvegarde').hidden = r.erreur === 'inaccessible';
  afficher();
}

// ---------- Affichage ----------
let montre = null;
let image = 0;
function afficherTotal(cible) {
  const ecrireTotal = (c) => {
    const t = L.formater(c);
    $('total').textContent = t;
    $('total').style.setProperty('--n', t.length);
  };
  cancelAnimationFrame(image);
  const depart = montre;
  montre = cible;
  const calme = matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (depart === null || depart === cible || calme || document.hidden) { ecrireTotal(cible); return; }
  let t0;
  const pas = (t) => {
    t0 ??= t;
    const k = Math.min(1, (t - t0) / 300);
    if (k === 1) { ecrireTotal(cible); return; }
    ecrireTotal(Math.round((depart + (cible - depart) * (1 - (1 - k) ** 3)) / 100) * 100);
    image = requestAnimationFrame(pas);
  };
  image = requestAnimationFrame(pas);
}

function dessiner(ligne, iso) {
  let b = carres.get(ligne.id);
  if (!b) {
    b = document.createElement('button');
    b.type = 'button';
    b.dataset.id = ligne.id;
    b.innerHTML = `<span class="nom"></span><span class="montant"></span><span class="quand"></span>${COCHE}${QUESTION}${BARRES}`;
    carres.set(ligne.id, b);
  }
  const s = L.statut(ligne, iso);
  const le = `le ${ligne.jour === 1 ? '1er' : ligne.jour}`;
  b.className = `carre ${ligne.pause ? 'petit' : L.taille(ligne.centimes)}`;
  b.dataset.statut = s;
  b.querySelector('.nom').textContent = ligne.nom;
  b.style.setProperty('--mot', motLePlusLong(ligne.nom));
  b.querySelector('.montant').textContent = L.formater(ligne.centimes);
  b.querySelector('.quand').innerHTML = (ligne.famille === 'autres' || (ligne.envie && b.classList.contains('petit')) ? '' : icone(ligne.famille))
    + (ligne.envie ? icone('envie') : '');
  b.querySelector('.quand').append(le);
  b.setAttribute('aria-label', `${edition ? 'Modifier ' : ''}${ligne.nom}, ${nomFamille(ligne.famille)}, ${ligne.envie ? 'confort, ' : ''}${L.formater(ligne.centimes)}, ${le}, ${MOTS[s]}`);
  return b;
}

function boutonFamille(id, nom, centimes) {
  const b = document.createElement('button');
  b.type = 'button';
  b.dataset.famille = id;
  b.innerHTML = `${icone(id)}<span></span><small></small>`;
  b.children[1].textContent = nom;
  b.children[2].textContent = L.formater(centimes);
  b.setAttribute('aria-pressed', (filtre ?? 'tout') === id);
  return b;
}

const enEuros = (centimes) => L.formater(Math.round(centimes / 100) * 100);

// Le budget, visible sur les deux pages : ce qui reste des besoins, du confort et de l'épargne.
function afficherBudget() {
  const c = $('salaire');
  const { salaire } = etat;
  c.hidden = bloque;
  document.body.classList.toggle('avec-salaire', Boolean(salaire) && !bloque);
  const tete = element('span', 'tete');
  if (!salaire) {
    tete.append(element('span', '', 'Ajouter mon salaire'), element('span', '', '50/30/20'));
    c.replaceChildren(tete, element('small', '', 'Pour voir ce qui reste de ton budget.'));
    return;
  }
  const r = L.repartir(salaire, etat.charges, L.totalDepenses(etat.depenses));
  const aPayer = L.resume(etat.charges.filter((x) => !x.envie), aujourdhui()).reste;
  tete.append(element('span', '', 'Ce qui reste'), element('span', '', `Salaire ${L.formater(salaire)}`));
  const rayon = element('span', 'rayon');
  const parts = element('span', 'parts');
  [['Besoins', aPayer, r.besoins, '--besoins', `sur ${enEuros(r.besoins)}, ${r.parts[0]}\u00a0%`],
    ['Confort', r.reste, r.envies, '--envies', `sur ${enEuros(r.part)}, ${r.parts[1]}\u00a0%`],
    ['Épargne', r.epargne, r.epargne, '--epargne', `${r.parts[2]}\u00a0%, visé 20\u00a0%`]]
    .forEach(([nom, reste, taille, couleur, note]) => {
      const part = element('span', 'part');
      part.style.setProperty('--c', `var(${couleur})`);
      part.append(element('span', '', nom), element('b', reste < 0 ? 'negatif' : '', enEuros(reste)), element('small', '', note));
      parts.append(part);
      if (!taille) return;
      const trait = element('i', '');
      trait.style.cssText = `--c:var(${couleur});flex:${taille} 0 0`;
      const plein = element('b', '');
      plein.style.width = `${(Math.max(0, reste) / taille) * 100}%`;
      trait.append(plein);
      rayon.append(trait);
    });
  c.replaceChildren(tete, rayon, parts);
  if (r.manque) c.append(element('span', 'alerte', `Tu dépasses ton salaire de ${L.formater(r.manque)}.`));
  else if (r.reste < 0) c.append(element('span', 'alerte', `Confort dépassé de ${L.formater(-r.reste)}, pris sur l'épargne.`));
}

// Les familles et leur poids ; elles n'apparaissent que s'il y en a plusieurs.
function afficherFamilles(prevu) {
  const fs = L.parFamille(etat.charges);
  if (fs.length < 2 || !fs.some((f) => f.id === filtre)) filtre = null;
  const zone = $('familles');
  const actif = zone.contains(document.activeElement) && document.activeElement.dataset.famille;
  zone.hidden = fs.length < 2;
  zone.replaceChildren(boutonFamille('tout', 'Tout', prevu), ...fs.map((f) => boutonFamille(f.id, nomFamille(f.id), f.centimes)));
  if (actif) zone.querySelector(`[data-famille=${actif}]`)?.focus();
}

function afficher() {
  const charges = page === 'charges';
  const rempli = (charges ? etat.charges : etat.categories).length > 0;
  if (!rempli || bloque) edition = false;
  afficherBudget();
  $('page-charges').hidden = !charges;
  $('page-confort').hidden = charges || bloque;
  for (const p of ['charges', 'confort']) {
    if (p === page) $(`onglet-${p}`).setAttribute('aria-current', 'page');
    else $(`onglet-${p}`).removeAttribute('aria-current');
  }
  $('ajouter').hidden = bloque;
  $('modifier').hidden = !rempli;
  $('modifier').textContent = edition ? 'Terminé' : 'Modifier';
  $('modifier').setAttribute('aria-pressed', edition);
  $('consigne').hidden = !edition;
  $('c-consigne').hidden = !edition;
  document.body.classList.toggle('edition', edition);
  document.body.style.setProperty('--haut-page', `${document.querySelector('header').offsetHeight}px`);

  const annonce = charges ? afficherCharges() : afficherConfort();
  if ($('annonce').textContent !== annonce) $('annonce').textContent = annonce;
}

function afficherCharges() {
  const iso = aujourdhui();
  const r = L.resume(etat.charges, iso);
  afficherFamilles(r.prevu);
  const lignes = L.disposer(L.trier(etat.charges.filter((c) => !filtre || c.famille === filtre)));

  $('bilan').hidden = bloque;
  afficherTotal(r.reste);
  $('avancement').hidden = !r.prevu;
  $('barre').firstElementChild.style.width = `${r.prevu ? (r.paye / r.prevu) * 100 : 0}%`;
  $('paye').textContent = `${L.formater(r.paye)} payé${r.paye >= 200 ? 's' : ''} sur ${L.formater(r.prevu)}`;
  let detail = `${pluriel(r.payees, 'payée')} sur ${r.total}`;
  if (r.averifier) detail += ` · ${r.averifier} à vérifier`;
  if (r.total && r.payees === r.total) detail = 'Tout est payé';
  if (!r.total) detail = r.pause ? 'Rien à payer' : 'Aucune charge';
  if (r.pause) detail += ` · ${r.pause} en pause`;
  $('detail').textContent = detail;

  $('recommencer').hidden = !r.payees;
  $('accueil').hidden = lignes.length > 0 || bloque;

  const boutons = lignes.map((l) => dessiner(l, iso));
  const g = $('grille');
  if (boutons.length !== g.children.length || boutons.some((b, i) => b !== g.children[i])) {
    const actif = document.activeElement;
    g.replaceChildren(...boutons);
    if (boutons.includes(actif)) actif.focus();
  }
  return `Reste à payer ${L.formater(r.reste)}. ${detail}.`;
}

// ---------- Fiche ----------
const champ = (nom) => $('fiche').querySelector(`[name=${nom}]`);
function erreur(nom, texte) {
  $(`e-${nom}`).textContent = texte;
  champ(nom).setAttribute('aria-invalid', Boolean(texte));
}

function afficherAnnee() {
  const c = L.lireMontant(champ('montant').value);
  $('annee').textContent = c ? `Sur un an : ${L.formater(c * 12)}` : '';
}

function ouvrirFiche(id) {
  const c = etat.charges.find((x) => x.id === id);
  enFiche = id;
  $('fiche-titre').textContent = c ? 'Modifier la charge' : 'Nouvelle charge';
  champ('nom').value = c ? c.nom : '';
  champ('montant').value = c ? enSaisie(c.centimes) : '';
  champ('jour').value = c ? c.jour : '';
  champ('famille').value = c ? c.famille : filtre ?? 'autres';
  familleChoisie = Boolean(c);
  natureChoisie = Boolean(c);
  $(c?.envie ? 'envie' : 'besoin').checked = true;
  afficherAnnee();
  $('pause').hidden = !c;
  $('pause').textContent = c?.pause ? 'Reprendre cette charge' : 'Mettre en pause';
  $('supprimer').hidden = !c;
  for (const n of ['nom', 'montant', 'jour']) erreur(n, '');
  $('fiche').showModal();
}

function enregistrerFiche() {
  const nom = champ('nom').value.trim();
  const centimes = L.lireMontant(champ('montant').value);
  const jourTexte = champ('jour').value.trim();
  const jour = /^\d{1,2}$/.test(jourTexte) ? Number(jourTexte) : 0;
  const fautes = {
    nom: nom ? '' : 'Donne un nom à la charge.',
    montant: centimes ? '' : 'Écris un montant, par exemple 34,50.',
    jour: jour >= 1 && jour <= 31 ? '' : 'De 1 à 31.',
  };
  for (const [n, t] of Object.entries(fautes)) erreur(n, t);
  const premiere = Object.keys(fautes).find((n) => fautes[n]);
  if (premiere) { champ(premiere).focus(); return; }

  const valeurs = { nom, centimes, jour, famille: champ('famille').value, envie: $('envie').checked };
  if (valeurs.famille !== filtre) filtre = null;
  $('fiche').close();
  changer(enFiche ? L.modifier(etat, enFiche, valeurs) : L.ajouter(etat, valeurs, crypto.randomUUID()));
}

// ---------- Confirmation et sauvegarde ----------
function confirmer(titre, texte, bouton, action) {
  $('c-titre').textContent = titre;
  $('c-texte').textContent = texte;
  $('confirmer').textContent = bouton;
  auOui = action;
  $('confirmation').showModal();
}

function remplacer(nouveau) {
  bloque = false;
  edition = false;
  changer(nouveau);
}

function telecharger() {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([exporter(etat)], { type: 'application/json' }));
  a.download = `mes-charges-${aujourdhui()}.json`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 10000);
  $('menu').close();
}

async function choisirFichier() {
  const f = $('fichier').files[0];
  $('fichier').value = '';
  if (!f) return;
  const lu = importer(await f.text().catch(() => ''));
  $('menu').close();
  if (!lu) { message("Ce fichier n'est pas une sauvegarde de Mes charges. Rien n'a changé.", bloque); return; }
  confirmer('Importer cette sauvegarde ?', 'Elle remplacera les charges et les dépenses présentes sur cet appareil.', 'Importer', () => remplacer(lu));
}

// ---------- Démarrage ----------
export function demarrer(s) {
  stockage = s;
  const clic = (id, f) => $(id).addEventListener('click', f);

  $('grille').addEventListener('click', (e) => {
    const b = e.target.closest('.carre');
    if (!b) return;
    const enPause = etat.charges.find((c) => c.id === b.dataset.id).pause;
    if (edition || enPause) ouvrirFiche(b.dataset.id);
    else changer(L.basculer(etat, b.dataset.id));
  });
  clic('recommencer', () => confirmer('Tout remettre à payer ?', 'Tous les carrés redeviennent rouges. Tes montants et tes dépenses de confort ne changent pas.', 'Tout remettre', () => changer(L.toutRemettre(etat))));
  clic('ajouter', () => (page === 'charges' ? ouvrirFiche(null) : ajouterConfort()));
  for (const p of ['charges', 'confort']) {
    clic(`onglet-${p}`, () => {
      if (p === page) return;
      page = p;
      edition = false;
      afficher();
      window.scrollTo(0, 0);
    });
  }
  demarrerConfort({ etat: () => etat, changer, confirmer, edition: () => edition });
  clic('modifier', () => { edition = !edition; afficher(); });
  clic('sauvegarde', () => { $('exporter').hidden = bloque; $('menu').showModal(); });
  clic('fermer', () => $('menu').close());
  clic('exporter', telecharger);
  clic('importer', () => $('fichier').click());
  clic('secours-importer', () => $('fichier').click());
  clic('zero', () => confirmer('Repartir de zéro ?', 'Les données illisibles seront effacées de cet appareil.', 'Effacer', () => remplacer(L.etatVide())));
  $('fichier').addEventListener('change', choisirFichier);

  $('fiche').querySelector('form').addEventListener('submit', (e) => { e.preventDefault(); enregistrerFiche(); });
  champ('famille').append(...L.FAMILLES.map((f) => new Option(f.nom, f.id)));
  $('fiche').addEventListener('input', (e) => {
    const { name, value } = e.target;
    if (name === 'famille') { familleChoisie = true; return; }
    if (name === 'nature') { natureChoisie = true; return; }
    erreur(name, '');
    if (name === 'nom' && !natureChoisie) $(L.devinerEnvie(value) ? 'envie' : 'besoin').checked = true;
    if (name === 'nom' && !familleChoisie) {
      const f = L.devinerFamille(value);
      champ('famille').value = f === 'autres' && filtre ? filtre : f;
    }
    if (name === 'montant') afficherAnnee();
  });
  $('familles').addEventListener('click', (e) => {
    const f = e.target.closest('button')?.dataset.famille;
    if (!f) return;
    filtre = f === 'tout' || f === filtre ? null : f;
    afficher();
  });
  clic('salaire', () => {
    $('s-montant').value = etat.salaire ? enSaisie(etat.salaire) : '';
    $('e-salaire').textContent = '';
    $('s-retirer').hidden = !etat.salaire;
    $('fiche-salaire').showModal();
  });
  $('s-montant').addEventListener('input', () => { $('e-salaire').textContent = ''; });
  $('fiche-salaire').querySelector('form').addEventListener('submit', (e) => {
    e.preventDefault();
    const c = L.lireMontant($('s-montant').value);
    if (!c) { $('e-salaire').textContent = 'Écris un montant, par exemple 2 000.'; $('s-montant').focus(); return; }
    $('fiche-salaire').close();
    changer(L.changerSalaire(etat, c));
  });
  clic('s-annuler', () => $('fiche-salaire').close());
  clic('s-retirer', () => { $('fiche-salaire').close(); changer(L.changerSalaire(etat, null)); });
  clic('pause', () => { $('fiche').close(); changer(L.pauser(etat, enFiche)); });
  clic('annuler', () => $('fiche').close());
  clic('supprimer', () => {
    const id = enFiche;
    confirmer(`Supprimer « ${champ('nom').value.trim() || 'cette charge'} » ?`, 'Son carré disparaît et son montant sort du total.', 'Supprimer',
      () => { $('fiche').close(); changer(L.supprimer(etat, id)); });
  });
  clic('renoncer', () => $('confirmation').close());
  clic('confirmer', () => { $('confirmation').close(); auOui(); });

  document.addEventListener('visibilitychange', () => { if (!document.hidden) afficher(); });
  window.addEventListener('focus', afficher);
  // Une autre fenêtre de l'application a changé les données.
  window.addEventListener('storage', (e) => { if (e.key === CLE || e.key === null) charger(); });

  charger();
}
