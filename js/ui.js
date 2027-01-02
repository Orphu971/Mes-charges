// Affichage et gestes de l'interface v2 : onglets, page Envies, thème sombre.
// Les règles restent dans logique.js, la persistance dans stockage.js.
import * as L from './logique.js';
import { lire, ecrire, exporter, importer, CLE } from './stockage.js';

const $ = (id) => document.getElementById(id);

const TRACES = {
  maison: 'M4 11l8-7 8 7v9h-5v-6H9v6H4z',
  credits: 'M3 9l9-5 9 5zM5 20h14M7 12v5M12 12v5M17 12v5',
  abonnements: 'M20 11a8 8 0 0 0-14-4L4 9M4 4v5h5M4 13a8 8 0 0 0 14 4l2-2M20 20v-5h-5',
  assurances: 'M12 3l8 3v6c0 5-4 8-8 9-4-1-8-4-8-9V6z',
  impots: 'M6 3h12v18l-3-2-3 2-3-2-3 2zM9 8h6M9 12h6',
  transport: 'M5 11l2-5h10l2 5M4 11h16v6H4zM7 17v2M17 17v2',
  sante: 'M9 4h6v5h5v6h-5v5H9v-5H4V9h5z',
  autres: 'M6 12h.01M12 12h.01M18 12h.01',
};
const icone = (id) => '<svg class="trait" viewBox="0 0 24 24" aria-hidden="true"><path d="' + (TRACES[id] || TRACES.autres) + '"/></svg>';
const COCHE = '<svg class="coche" viewBox="0 0 24 24" aria-hidden="true"><path d="M4 13l5 5L20 7"/></svg>';
const COEUR = '<svg class="coeur" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 20S4 15 4 9a4 4 0 0 1 8-1.5a4 4 0 0 1 8 1.5c0 6-8 11-8 11z"/></svg>';
const nomFamille = (id) => L.FAMILLES.find((f) => f.id === id).nom;
const MOTS = { pause: 'en pause', payee: 'payée', verifier: 'à vérifier', venir: 'à venir' };

let stockage;
let etat;
let bloque = false; // vrai tant que des données illisibles sont en place : on n'écrit rien
let edition = false;
let enFiche = null; // identifiant de la charge ouverte, ou null pour une création
let auOui = null;
let filtre = null; // famille affichée seule, ou null pour toutes
let vue = 'charges'; // 'charges' ou 'envies'
let sombre = false;
let natureChoisie = false;
let familleChoisie = false;
let longue = false; // un appui long vient d'avoir lieu : le clic qui suit ne fait rien
const carres = new Map();

const aujourdhui = () => {
  const d = new Date();
  return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
};
const pluriel = (n, mot) => n + ' ' + mot + (n > 1 ? 's' : '');
const enSaisie = (centimes) => String(centimes / 100).includes('.')
  ? (centimes / 100).toFixed(2).replace('.', ',') : String(centimes / 100);

// ---------- État ----------
function message(texte, secours = false) {
  $('message').hidden = !texte;
  $('message').firstElementChild.textContent = texte;
  $('secours').hidden = !secours;
}

function appliquerTheme() {
  document.documentElement.dataset.theme = sombre ? 'sombre' : 'clair';
  $('theme').textContent = sombre ? '☀' : '☾';
  try { if (stockage) stockage.setItem('mes-charges-theme', sombre ? 'sombre' : 'clair'); } catch { /* écriture refusée : le thème ne sera pas mémorisé */ }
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
  $('mois').textContent = new Date().toLocaleDateString('fr-FR', { month: 'long', year: 'numeric' });
  afficher();
}

// ---------- Affichage ----------
function dessiner(ligne, iso) {
  let b = carres.get(ligne.id);
  if (!b) {
    b = document.createElement('button');
    b.type = 'button';
    b.dataset.id = ligne.id;
    b.innerHTML = '<span class="nom"></span><span class="montant"></span><span class="quand"></span><span class="coche-fond">' + COCHE + '</span>';
    carres.set(ligne.id, b);
  }
  const s = L.statut(ligne, iso);
  const le = 'le ' + (ligne.jour === 1 ? '1er' : ligne.jour);
  b.className = 'carre ' + (ligne.pause ? 'petit' : L.taille(ligne.centimes));
  b.dataset.statut = s;
  b.querySelector('.nom').textContent = ligne.nom;
  b.querySelector('.montant').textContent = L.formater(ligne.centimes);
  b.querySelector('.quand').innerHTML = (ligne.famille === 'autres' ? '' : icone(ligne.famille)) + (ligne.envie ? COEUR : '');
  b.querySelector('.quand').append(le);
  b.setAttribute('aria-label', (edition ? 'Modifier ' : (s === 'payee' ? 'Annuler le paiement de ' : 'Payer ')) + ligne.nom + ', ' + nomFamille(ligne.famille) + (ligne.envie ? ', envie' : '') + ', ' + L.formater(ligne.centimes) + ', ' + le + ', ' + MOTS[s]);
  return b;
}

function boutonFamille(id, nom, centimes) {
  const b = document.createElement('button');
  b.type = 'button';
  b.dataset.famille = id;
  b.innerHTML = icone(id) + '<span></span><small></small>';
  b.children[1].textContent = nom;
  b.children[2].textContent = L.formater(centimes);
  b.setAttribute('aria-pressed', (filtre ?? 'tout') === id);
  return b;
}

const element = (balise, classe, texte = '') => {
  const e = document.createElement(balise);
  e.className = classe;
  e.textContent = texte;
  return e;
};

// La case salaire : ce que les charges laissent aux envies et à l'épargne.
function afficherSalaire() {
  const c = $('salaire');
  const { salaire } = etat;
  c.hidden = bloque || (!etat.charges.length && !salaire);
  const tete = element('span', 'tete');
  if (!salaire) {
    tete.append(element('span', '', 'Ajouter mon salaire'), element('span', '', '50/30/20'));
    c.replaceChildren(tete, element('small', 'petit', 'Pour voir la part des envies et de l’épargne.'));
    return;
  }
  const r = L.repartir(salaire, etat.charges);
  tete.append(element('span', '', 'Salaire'), element('span', '', L.formater(salaire)));
  const rayon = element('span', 'rayon');
  const parts = element('span', 'parts');
  [['Besoins', r.besoins, 50, '--besoins'], ['Envies', r.envies, 30, '--envies'], ['Épargne', r.epargne, 20, '--epargne']]
    .forEach(([nom, montant, vise, couleur], i) => {
      const part = element('span', 'part');
      part.style.setProperty('--c', 'var(' + couleur + ')');
      part.append(element('span', '', nom), element('b', '', L.formater(montant)), element('small', '', r.parts[i] + ' %, visé ' + vise + ' %'));
      parts.append(part);
      if (!montant) return;
      const trait = element('i', '');
      trait.style.cssText = '--c:var(' + couleur + ');flex:' + montant + ' 0 0';
      rayon.append(trait);
    });
  c.replaceChildren(tete, rayon, parts);
  if (r.engagees) c.append(element('span', 'petit', 'Envies : ' + L.formater(r.engagees) + ' dans tes carrés, ' + L.formater(r.envies - r.engagees) + ' libres.'));
  if (r.manque) c.append(element('span', 'alerte', 'Tes charges dépassent ton salaire de ' + L.formater(r.manque) + '.'));
}

// Les familles et leur poids ; elles n'apparaissent que s'il y en a plusieurs.
function afficherFamilles(prevu) {
  const fs = L.parFamille(etat.charges);
  if (fs.length < 2 || !fs.some((f) => f.id === filtre)) filtre = null;
  const zone = $('familles');
  const actif = zone.contains(document.activeElement) && document.activeElement.dataset.famille;
  zone.hidden = fs.length < 2;
  zone.replaceChildren(boutonFamille('tout', 'Tout', prevu), ...fs.map((f) => boutonFamille(f.id, nomFamille(f.id), f.centimes)));
  if (actif) zone.querySelector('[data-famille=' + actif + ']')?.focus();
}

// La page Envies : la part 30 % du salaire, engagée, payée, libre.
function afficherEnvies() {
  $('ajouter').hidden = bloque;
  $('modifier').hidden = !etat.charges.length;
  $('modifier').textContent = edition ? 'Terminé' : 'Modifier';
  $('modifier').setAttribute('aria-pressed', String(edition));
  $('consigne').hidden = !edition;
  document.body.classList.toggle('edition', edition);

  const zone = $('envies-contenu');
  const salaire = etat.salaire;
  if (!salaire) {
    zone.replaceChildren(element('p', 'petit', 'Écris ton salaire pour voir ce que la règle 50/30/20 laisse aux envies.'));
    const b = element('button', 'fort', 'Ajouter mon salaire');
    b.addEventListener('click', ouvrirSalaire);
    zone.append(b);
  } else {
    const rep = L.repartir(salaire, etat.charges);
    const engagees = etat.charges.filter((c) => c.envie && !c.pause).reduce((s, c) => s + c.centimes, 0);
    const payees = etat.charges.filter((c) => c.envie && !c.pause && c.payee).reduce((s, c) => s + c.centimes, 0);
    const libre = Math.max(0, rep.envies - engagees);
    const largeur = rep.envies ? Math.min(100, Math.round((engagees / rep.envies) * 100)) : 0;
    const boite = element('div');
    boite.innerHTML =
      '<div class="total-ligne"><p>' + L.formater(rep.envies) + '</p><span class="petit">par mois</span></div>' +
      '<div class="barre-envies" role="progressbar" aria-label="Part du budget envies engagée" aria-valuenow="' + largeur + '" aria-valuemin="0" aria-valuemax="100"><i style="width:' + largeur + '%"></i></div>' +
      '<div class="trois">' +
      '<div><b>' + L.formater(payees) + '</b><small>payées</small></div>' +
      '<div><b>' + L.formater(engagees - payees) + '</b><small>à payer</small></div>' +
      '<div><b>' + L.formater(libre) + '</b><small>libres</small></div>' +
      '</div>';
    zone.replaceChildren(boite);
    if (engagees > rep.envies) zone.append(element('p', 'alerte', 'Tes envies dépassent la part 30 % de ' + L.formater(engagees - rep.envies) + ' : c\'est pris sur l\'épargne.'));
    if (engagees) zone.append(element('p', 'petit', 'Sur un an, tes envies coûtent ' + L.formater(engagees * 12) + '.'));
  }

  const actives = etat.charges.filter((c) => c.envie && !c.pause);
  const enPause = etat.charges.filter((c) => c.envie && c.pause);
  const liste = $('liste-envies');
  liste.replaceChildren(...actives.map((c) => ligneEnvie(c)));
  if (!actives.length) {
    const vide = element('p', 'vide-envies');
    vide.innerHTML = COEUR + '<br>Aucune envie en carré pour l\'instant. Ajoute ce qui te fait plaisir : sortie, streaming, hobby…';
    liste.append(vide);
  }
  if (enPause.length) liste.append(element('p', 'petit centre', pluriel(enPause.length, 'envie') + ' en pause, hors budget.'));
}

// Une ligne de la page Envies.
function ligneEnvie(c) {
  const b = document.createElement('button');
  b.type = 'button';
  b.className = 'ligne-envie' + (c.payee ? ' payee' : '');
  b.dataset.id = c.id;
  b.innerHTML = '<span class="rond">' + COCHE + '</span><span class="texte"><b></b><small></small></span><span class="somme"></span>';
  b.querySelector('b').textContent = c.nom;
  b.querySelector('small').textContent = nomFamille(c.famille) + ' · le ' + (c.jour === 1 ? '1er' : c.jour);
  b.querySelector('.somme').textContent = L.formater(c.centimes);
  b.setAttribute('aria-label', c.nom + ', ' + L.formater(c.centimes) + (c.payee ? ', annuler le paiement' : ', payer'));
  return b;
}

function afficher() {
  const iso = aujourdhui();
  const r = L.resume(etat.charges, iso);
  const enEnvies = vue === 'envies';
  $('vue-charges').hidden = enEnvies;
  $('vue-envies').hidden = !enEnvies;
  $('onglet-charges').setAttribute('aria-selected', String(!enEnvies));
  $('onglet-envies').setAttribute('aria-selected', String(enEnvies));
  $('ajouter').textContent = enEnvies ? '+ Ajouter une envie' : '+ Ajouter';
  if (enEnvies) { afficherEnvies(); return; }

  afficherSalaire();
  afficherFamilles(r.prevu);
  const lignes = L.disposer(L.trier(etat.charges.filter((c) => !filtre || c.famille === filtre)));

  $('bilan').hidden = bloque;
  $('total').textContent = L.formater(r.reste);
  $('prevu').textContent = 'sur ' + L.formater(r.prevu);
  $('avancement').hidden = !r.prevu;
  $('barre').firstElementChild.style.width = (r.prevu ? (r.paye / r.prevu) * 100 : 0) + '%';
  $('paye').textContent = L.formater(r.paye) + ' payé' + (r.paye >= 200 ? 's' : '') + ' sur ' + L.formater(r.prevu);
  let detail = pluriel(r.payees, 'payée') + ' sur ' + r.total;
  if (r.averifier) detail += ' · ' + r.averifier + ' à vérifier';
  if (r.total && r.payees === r.total) detail = 'Tout est payé';
  if (!r.total) detail = r.pause ? 'Rien à payer' : 'Aucune charge';
  if (r.pause) detail += ' · ' + r.pause + ' en pause';
  $('detail').textContent = detail;
  const annonce = 'Reste à payer ' + L.formater(r.reste) + '. ' + detail + '.';
  if ($('annonce').textContent !== annonce) $('annonce').textContent = annonce;

  $('recommencer').hidden = !r.payees;
  if (!lignes.length) edition = false;
  $('accueil').hidden = lignes.length > 0 || bloque;
  $('ajouter').hidden = bloque;
  $('modifier').hidden = !lignes.length;
  $('modifier').textContent = edition ? 'Terminé' : 'Modifier';
  $('modifier').setAttribute('aria-pressed', String(edition));
  $('consigne').hidden = !edition;
  document.body.classList.toggle('edition', edition);

  const boutons = lignes.map((l) => dessiner(l, iso));
  const g = $('grille');
  if (boutons.length !== g.children.length || boutons.some((b, i) => b !== g.children[i])) {
    const actif = document.activeElement;
    g.replaceChildren(...boutons);
    if (boutons.includes(actif)) actif.focus();
  }
}

// ---------- Fiche ----------
const champ = (nom) => $('fiche').querySelector('[name=' + nom + ']');
function erreur(nom, texte) {
  $('e-' + nom).textContent = texte;
  champ(nom).setAttribute('aria-invalid', Boolean(texte));
}

function afficherAnnee() {
  const c = L.lireMontant(champ('montant').value);
  $('annee').textContent = c ? 'Sur un an : ' + L.formater(c * 12) : '';
}

function ouvrirFiche(id, preset) {
  const c = preset ? null : etat.charges.find((x) => x.id === id);
  enFiche = c ? c.id : null;
  $('fiche-titre').textContent = c ? 'Modifier la charge' : (preset === 'envie' ? 'Nouvelle envie' : 'Nouvelle charge');
  champ('nom').value = c ? c.nom : '';
  champ('montant').value = c ? enSaisie(c.centimes) : '';
  champ('jour').value = c ? c.jour : '';
  champ('famille').value = c ? c.famille : (preset === 'envie' ? 'abonnements' : filtre ?? 'autres');
  familleChoisie = Boolean(c);
  natureChoisie = Boolean(c) || preset === 'envie';
  $((c ? c.envie : preset === 'envie') ? 'envie' : 'besoin').checked = true;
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

function ouvrirSalaire() {
  $('s-montant').value = etat.salaire ? enSaisie(etat.salaire) : '';
  $('e-salaire').textContent = '';
  $('s-retirer').hidden = !etat.salaire;
  $('fiche-salaire').showModal();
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
  a.download = 'mes-charges-' + aujourdhui() + '.json';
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
  confirmer('Importer cette sauvegarde ?', 'Elle remplacera les charges présentes sur cet appareil.', 'Importer', () => remplacer(lu));
}

// ---------- Démarrage ----------
export function demarrer(s) {
  stockage = s;
  const clic = (id, f) => $(id).addEventListener('click', f);
  try { sombre = stockage ? stockage.getItem('mes-charges-theme') === 'sombre' : false; } catch { /* thème par défaut */ }
  appliquerTheme();

  // Toucher un carré le paie ; l'appui long ou le clic droit l'ouvre en fiche.
  function brancherZone(id) {
    const z = $(id);
    let minuteur = null;
    z.addEventListener('pointerdown', (e) => {
      const b = e.target.closest('[data-id]');
      if (!b || edition) return;
      minuteur = setTimeout(() => { longue = true; ouvrirFiche(b.dataset.id); }, 550);
    });
    const annuler = () => { clearTimeout(minuteur); minuteur = null; };
    z.addEventListener('pointerup', annuler);
    z.addEventListener('pointerleave', annuler);
    z.addEventListener('click', (e) => {
      const b = e.target.closest('[data-id]');
      if (!b) return;
      if (longue) { longue = false; return; }
      const enPause = etat.charges.find((c) => c.id === b.dataset.id)?.pause;
      if (edition || enPause) ouvrirFiche(b.dataset.id);
      else changer(L.basculer(etat, b.dataset.id));
    });
    z.addEventListener('contextmenu', (e) => {
      const b = e.target.closest('[data-id]');
      if (!b) return;
      e.preventDefault();
      ouvrirFiche(b.dataset.id);
    });
  }
  brancherZone('grille');
  brancherZone('liste-envies');

  clic('onglet-charges', () => { vue = 'charges'; afficher(); });
  clic('onglet-envies', () => { vue = 'envies'; afficher(); });
  clic('theme', () => { sombre = !sombre; appliquerTheme(); });
  clic('recommencer', () => confirmer('Tout remettre à payer ?', 'Tous les carrés redeviennent rouges. Tes charges et leurs montants ne changent pas.', 'Tout remettre', () => changer(L.toutRemettre(etat))));
  clic('ajouter', () => ouvrirFiche(null, vue === 'envies' ? 'envie' : null));
  clic('ajouter-envie', () => ouvrirFiche(null, 'envie'));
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
  clic('salaire', ouvrirSalaire);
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
    confirmer('Supprimer « ' + (champ('nom').value.trim() || 'cette charge') + ' » ?', 'Son carré disparaît et son montant sort du total.', 'Supprimer',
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
