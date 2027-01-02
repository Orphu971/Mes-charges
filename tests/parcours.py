"""Parcours dans un vrai navigateur. Lancer : python3 tests/parcours.py [dossier_captures]
Toutes les charges sont inventées."""
import functools, http.server, json, pathlib, re, sys, tempfile, threading, time
from datetime import datetime
from playwright.sync_api import sync_playwright, expect

RACINE = pathlib.Path(__file__).resolve().parent.parent
CAPTURES = pathlib.Path(sys.argv[1]) if len(sys.argv) > 1 else None
CLE = 'mes-charges-v1'


class Serveur(http.server.SimpleHTTPRequestHandler):
    """Sert l'application sous /Mes-charges/, comme GitHub Pages."""
    def translate_path(self, path):
        if not path.startswith('/Mes-charges/'):
            return str(RACINE / 'inexistant')
        return super().translate_path(path[len('/Mes-charges'):])
    def do_GET(self):
        if getattr(srv, 'lent', False): time.sleep(6)
        if getattr(srv, 'arret', False): self.close_connection = True; return
        super().do_GET()
    def log_message(self, *a): pass


srv = http.server.ThreadingHTTPServer(('127.0.0.1', 0), functools.partial(Serveur, directory=str(RACINE)))
threading.Thread(target=srv.serve_forever, daemon=True).start()
URL = f'http://127.0.0.1:{srv.server_port}/Mes-charges/'

JEU = [('Logement', '600', 5), ('Internet', '40', 12), ('Musique', '10', 20)]
TESTS = []
def parcours(f): TESTS.append(f); return f


def ouvrir(nav, date=(2027, 1, 12), etat=None, largeur=390, **opt):
    ctx = nav.new_context(viewport={'width': largeur, 'height': 844}, locale='fr-FR', has_touch=True, accept_downloads=True, **opt)
    p = ctx.new_page(); p.set_default_timeout(4000)
    p.erreurs = []
    p.on('pageerror', lambda e: p.erreurs.append(str(e)))
    p.on('console', lambda m: p.erreurs.append(m.text) if m.type == 'error' else None)
    p.clock.set_fixed_time(datetime(*date, 9))
    if etat is not None:
        p.goto(URL + 'README.md') if (RACINE / 'README.md').exists() else p.goto(URL + 'package.json')
        p.evaluate('([k,v]) => localStorage.setItem(k,v)', [CLE, etat if isinstance(etat, str) else json.dumps(etat)])
    p.goto(URL)
    return p


def creer(p, nom, montant, jour):
    p.click('#ajouter')
    p.fill('[name=nom]', nom); p.fill('[name=montant]', montant); p.fill('[name=jour]', str(jour))
    p.click('#enregistrer')


def jeu(p):
    for c in JEU: creer(p, *c)


def carre(p, nom): return p.locator('button.carre', has_text=nom)
def total(p, t): expect(p.locator('#total')).to_have_text(t.replace(' ', '\u00a0'))
def statuts(p): return p.locator('.carre').evaluate_all('e => e.map(x => x.dataset.statut)')
def revenir(p, *date):
    p.clock.set_fixed_time(datetime(*date, 9))
    p.evaluate("document.dispatchEvent(new Event('visibilitychange'))")
def photo(p, nom):
    if CAPTURES:
        p.wait_for_timeout(450)
        p.screenshot(path=str(CAPTURES / f'{nom}.png'))


@parcours
def demarrage_vide(nav):
    p = ouvrir(nav)
    expect(p.locator('#accueil')).to_be_visible()
    total(p, '0 €'); photo(p, 'vide')
    return p


@parcours
def creer_toucher_annuler(nav):
    p = ouvrir(nav); jeu(p)
    expect(p.locator('#accueil')).to_be_hidden()
    total(p, '650 €')
    expect(p.locator('#detail')).to_have_text('0 payée sur 3 · 2 à vérifier')
    assert statuts(p) == ['verifier', 'verifier', 'venir'], statuts(p)
    c = carre(p, 'Logement'); fond = 'e => getComputedStyle(e).backgroundColor'
    avant = c.evaluate(fond); photo(p, 'trois')
    c.click(); total(p, '50 €')
    expect(c).to_have_attribute('data-statut', 'payee')
    expect(c.locator('.coche')).to_be_visible()
    p.wait_for_timeout(350)
    assert c.evaluate(fond) != avant
    expect(p.locator('#detail')).to_have_text('1 payée sur 3 · 1 à vérifier')
    c.click(); total(p, '650 €')
    c.click(); total(p, '50 €')
    p.reload(); total(p, '50 €'); assert statuts(p) == ['payee', 'verifier', 'venir']
    carre(p, 'Internet').click(); carre(p, 'Musique').click()
    total(p, '0 €'); expect(p.locator('#detail')).to_have_text('Tout est payé'); photo(p, 'tout-paye')
    return p


@parcours
def modifier_et_supprimer(nav):
    p = ouvrir(nav); jeu(p)
    p.click('#modifier'); carre(p, 'Internet').click()
    expect(p.locator('[name=montant]')).to_have_value('40'); photo(p, 'fiche')
    p.fill('[name=montant]', '45,50'); p.click('#enregistrer'); total(p, '655,50 €')
    carre(p, 'Internet').click(); p.click('#supprimer'); photo(p, 'supprimer'); p.click('#confirmer'); total(p, '610 €')
    assert p.locator('.carre').count() == 2
    p.click('#modifier'); carre(p, 'Musique').click(); total(p, '600 €')
    return p


@parcours
def saisies_refusees(nav):
    p = ouvrir(nav)
    p.click('#ajouter'); p.fill('[name=nom]', '  '); p.fill('[name=montant]', 'abc'); p.fill('[name=jour]', '32')
    p.click('#enregistrer')
    assert p.locator('#fiche .erreur:not(:empty)').count() == 3
    expect(p.locator('#fiche')).to_be_visible(); photo(p, 'erreurs')
    p.click('#annuler'); assert p.locator('.carre').count() == 0
    return p


@parcours
def nom_long_et_balises(nav):
    p = ouvrir(nav, largeur=320)
    nom = '<b>Assurance habitation très longue</b>'
    for m in ('700', '45', '9,99'): creer(p, nom, m, 3)
    assert p.locator('.carre b').count() == 0 and p.locator('.carre').count() == 3
    for i in range(3):
        c = p.locator('.carre').nth(i)
        assert nom in c.inner_text()
        assert c.evaluate('e => e.scrollWidth <= e.clientWidth && e.scrollHeight <= e.clientHeight'), i
    assert p.evaluate('document.documentElement.scrollWidth') <= 320
    photo(p, 'noms-longs')
    return p


@parcours
def tout_remettre(nav):
    p = ouvrir(nav, date=(2027, 1, 31)); jeu(p); expect(p.locator('#recommencer')).to_be_hidden()
    for n, *_ in JEU: carre(p, n).click()
    total(p, '0 €')
    revenir(p, 2027, 2, 1); total(p, '0 €')
    p.click('#recommencer'); p.click('#renoncer'); total(p, '0 €')
    p.click('#recommencer'); p.click('#confirmer'); total(p, '650 €'); assert statuts(p) == ['venir'] * 3
    revenir(p, 2027, 2, 12); assert statuts(p) == ['verifier', 'verifier', 'venir']
    return p


@parcours
def reprise_de_la_premiere_version(nav):
    c = dict(id='a', nom='Internet', centimes=4000, jour=12); d = dict(id='b', nom='Musique', centimes=1000, jour=20)
    p = ouvrir(nav, etat=dict(version=1, charges=[c, d], mois={'2027-01': [dict(c, payee=True), dict(d, payee=False)]}))
    total(p, '10 €'); assert statuts(p) == ['payee', 'venir']
    carre(p, 'Musique').click(); total(p, '0 €'); p.reload(); total(p, '0 €')
    return p


@parcours
def sauvegarde(nav):
    p = ouvrir(nav); jeu(p); carre(p, 'Logement').click(); total(p, '50 €')
    p.click('#sauvegarde'); photo(p, 'sauvegarde')
    with p.expect_download() as d: p.click('#exporter')
    f = pathlib.Path(tempfile.mkdtemp()) / d.value.suggested_filename
    d.value.save_as(f); assert f.name == 'mes-charges-2027-01-12.json', f.name
    q = ouvrir(nav); creer(q, 'Autre', '99', 1)
    faux = f.parent / 'faux.json'; faux.write_text('{"a":1}')
    q.click('#sauvegarde'); q.set_input_files('#fichier', str(faux))
    expect(q.locator('#message')).to_contain_text("n'est pas une sauvegarde"); total(q, '99 €')
    q.click('#sauvegarde'); q.set_input_files('#fichier', str(f)); q.click('#confirmer')
    total(q, '50 €'); assert statuts(q) == ['payee', 'verifier', 'venir']
    p.erreurs += q.erreurs
    return p


@parcours
def donnees_illisibles(nav):
    p = ouvrir(nav, etat='{abc')
    expect(p.locator('#message')).to_contain_text('illisibles'); photo(p, 'illisible')
    expect(p.locator('#ajouter')).to_be_hidden(); expect(p.locator('#total')).to_be_hidden()
    revenir(p, 2027, 2, 1)
    assert p.evaluate('k => localStorage.getItem(k)', CLE) == '{abc'
    p.click('#zero'); p.click('#confirmer'); creer(p, 'Musique', '10', 20); total(p, '10 €')
    p.reload(); total(p, '10 €')
    return p


@parcours
def enregistrement_impossible(nav):
    p = ouvrir(nav)
    p.evaluate("() => { Storage.prototype.setItem = () => { throw new Error('plein') } }")
    creer(p, 'Musique', '10', 20)
    expect(p.locator('#message')).to_contain_text("n'est pas enregistré")
    return p


@parcours
def message_visible_en_bas_de_page(nav):
    p = ouvrir(nav, etat=etat_17()); p.set_viewport_size({'width': 390, 'height': 600})
    p.evaluate("() => { Storage.prototype.setItem = () => { throw new Error('plein') } }")
    p.evaluate('scrollTo(0, 9999)'); carre(p, 'Séries').click()
    expect(p.locator('#message')).to_be_in_viewport(ratio=.9)
    return p


@parcours
def stockage_bloque(nav):
    p = ouvrir(nav)
    p.add_init_script("Object.defineProperty(window, 'localStorage', { get() { throw new DOMException('non', 'SecurityError') } })")
    p.goto(URL); expect(p.locator('#message')).to_contain_text('bloque'); expect(p.locator('#zero')).to_be_hidden()
    return p


@parcours
def couleurs_comprises_partout(nav):
    assert 'light-dark(' not in (RACINE / 'css/app.css').read_text()
    return ouvrir(nav)


@parcours
def barre_de_progression(nav):
    p = ouvrir(nav); expect(p.locator('#avancement')).to_be_hidden(); jeu(p)
    expect(p.locator('#paye')).to_have_text('0 € payé sur 650 €'.replace(' €', '\u00a0€'))
    carre(p, 'Logement').click()
    expect(p.locator('#paye')).to_have_text('600 € payés sur 650 €'.replace(' €', '\u00a0€'))
    p.wait_for_timeout(450)
    r = p.evaluate("document.querySelector('#barre i').getBoundingClientRect().width / document.querySelector('#barre').clientWidth")
    assert abs(r - 600 / 650) < .02, r
    return p


@parcours
def familles(nav):
    p = ouvrir(nav); jeu(p)
    b = p.locator('#familles button'); assert b.count() == 3, b.all_inner_texts()
    expect(b.nth(1)).to_contain_text('Maison'); expect(b.nth(2)).to_contain_text('Abonnements'); expect(b.nth(2)).to_contain_text('50')
    b.nth(2).click(); assert p.locator('.carre').count() == 2; total(p, '650 €'); photo(p, 'famille')
    carre(p, 'Internet').click(); total(p, '610 €')
    creer(p, 'Loyer garage', '70', 3); assert p.locator('.carre').count() == 4
    p.click('#ajouter'); p.fill('[name=nom]', 'Netflix'); expect(p.locator('[name=famille]')).to_have_value('abonnements')
    p.select_option('[name=famille]', 'sante'); p.fill('[name=nom]', 'Netflix 2'); expect(p.locator('[name=famille]')).to_have_value('sante')
    p.fill('[name=montant]', '20'); p.fill('[name=jour]', '4'); p.click('#enregistrer')
    expect(p.locator('#familles')).to_contain_text('Santé')
    return p


@parcours
def pause_et_reprise(nav):
    p = ouvrir(nav); jeu(p); p.click('#modifier'); carre(p, 'Internet').click()
    p.click('#pause'); p.click('#modifier'); total(p, '610 €')
    c = carre(p, 'Internet'); expect(c).to_have_attribute('data-statut', 'pause')
    expect(p.locator('#detail')).to_have_text('0 payée sur 2 · 1 à vérifier · 1 en pause'); photo(p, 'pause')
    carre(p, 'Logement').click(); carre(p, 'Musique').click(); expect(p.locator('#detail')).to_have_text('Tout est payé · 1 en pause')
    p.reload(); c.click(); expect(p.locator('#pause')).to_have_text('Reprendre cette charge'); p.click('#pause'); total(p, '40 €')
    return p


@parcours
def cout_sur_un_an(nav):
    p = ouvrir(nav); p.click('#ajouter'); expect(p.locator('#annee')).to_be_empty()
    p.fill('[name=montant]', '17,99'); expect(p.locator('#annee')).to_have_text('Sur un an : 215,88\u00a0€')
    p.fill('[name=montant]', 'abc'); expect(p.locator('#annee')).to_be_empty()
    return p


def e(x): return x.replace(' €', '\u00a0€')
def restes(p, *v): expect(p.locator('#salaire .part b')).to_have_text([e(x) for x in v])
def depense(p, montant, categorie=None, date=None, note=None):
    p.click('#ajouter'); p.fill('#d-montant', montant)
    if categorie: p.select_option('#d-categorie', label=categorie)
    if date: p.fill('#d-date', date)
    if note: p.fill('#d-note', note)
    p.click('#d-enregistrer')


@parcours
def salaire_50_30_20(nav):
    p = ouvrir(nav); jeu(p)
    p.click('#salaire'); p.fill('#s-montant', 'abc'); p.click('#s-enregistrer'); expect(p.locator('#e-salaire')).not_to_be_empty()
    p.fill('#s-montant', '2 000'); p.click('#s-enregistrer')
    c = p.locator('#salaire'); expect(c).to_contain_text('2\u202f000\u00a0€')
    restes(p, '640 €', '806 €', '544 €')
    p.click('#modifier'); carre(p, 'Musique').click(); expect(p.locator('#envie')).to_be_checked(); photo(p, 'fiche-envie')
    p.check('#besoin'); p.click('#enregistrer'); p.click('#modifier'); restes(p, '650 €', '810 €', '540 €')
    carre(p, 'Logement').click(); restes(p, '50 €', '810 €', '540 €'); p.reload(); restes(p, '50 €', '810 €', '540 €')
    creer(p, 'Travaux', '1500', 2); expect(c).to_contain_text('dépasses ton salaire de 150'); photo(p, 'salaire-depasse')
    c.click(); p.click('#s-retirer'); expect(p.locator('#salaire .part')).to_have_count(0)
    p.click('#ajouter'); p.fill('[name=nom]', 'Spotify'); expect(p.locator('#envie')).to_be_checked()
    p.fill('[name=nom]', 'Loyer'); expect(p.locator('#besoin')).to_be_checked()
    p.check('#envie'); p.fill('[name=nom]', 'Loyer 2'); expect(p.locator('#envie')).to_be_checked()
    return p


@parcours
def page_confort(nav):
    p = ouvrir(nav); jeu(p); p.click('#salaire'); p.fill('#s-montant', '2000'); p.click('#s-enregistrer')
    p.click('#onglet-confort'); expect(p.locator('#grille')).to_be_hidden(); expect(p.locator('#salaire')).to_be_visible()
    expect(p.locator('#c-accueil')).to_be_visible(); photo(p, 'confort-vide')
    T = p.locator('#c-total'); expect(T).to_have_text(e('806 €'))
    p.click('#ajouter'); p.fill('#cat-nom', '  '); p.click('#cat-enregistrer'); expect(p.locator('#e-cat')).not_to_be_empty()
    p.fill('#cat-nom', 'Courses'); p.click('#cat-enregistrer')
    p.click('#nouvelle-categorie'); p.fill('#cat-nom', 'Sorties'); p.click('#cat-enregistrer')
    p.locator('.categorie', has_text='Courses').click(); p.click('#d-enregistrer'); expect(p.locator('#e-montant-d')).not_to_be_empty()
    expect(p.locator('#d-date')).to_have_value('2027-01-12'); p.fill('#d-montant', '46,50'); photo(p, 'fiche-depense'); p.click('#d-enregistrer')
    expect(T).to_have_text(e('759,50 €')); restes(p, '640 €', '760 €', '544 €')
    expect(p.locator('#c-jour')).to_have_text(e('37 €') + " par jour jusqu'au 31 janvier")
    depense(p, '20', 'Sorties', '2027-01-11', 'Cinéma'); expect(T).to_have_text(e('739,50 €'))
    expect(p.locator('#c-detail')).to_contain_text("Aujourd'hui : " + e('46,50 €'))
    expect(p.locator('#depenses h3')).to_contain_text(["Aujourd'hui", 'Hier']); photo(p, 'confort')
    p.click('#onglet-charges'); restes(p, '640 €', '740 €', '544 €'); total(p, '650 €'); carre(p, 'Logement').click(); restes(p, '40 €', '740 €', '544 €')
    p.click('#onglet-confort'); p.reload(); p.click('#onglet-confort'); expect(T).to_have_text(e('739,50 €'))
    p.locator('.depense', has_text='Cinéma').click(); p.fill('#d-montant', '30'); p.click('#d-enregistrer'); expect(T).to_have_text(e('729,50 €'))
    p.locator('.depense', has_text='Cinéma').click(); p.click('#d-supprimer'); expect(T).to_have_text(e('759,50 €'))
    depense(p, '800', 'Sorties'); expect(T).to_have_text(e('-40,50 €')); expect(p.locator('#salaire')).to_contain_text("sur l'épargne"); restes(p, '40 €', '-40 €', '504 €'); photo(p, 'confort-depasse')
    p.click('#modifier'); p.locator('.categorie', has_text='Sorties').click(); p.fill('#cat-nom', 'Loisirs'); p.click('#cat-enregistrer')
    p.locator('.categorie', has_text='Loisirs').click(); p.click('#cat-supprimer'); expect(p.locator('#c-texte')).to_contain_text('1 dépense'); p.click('#confirmer')
    p.click('#modifier'); expect(T).to_have_text(e('759,50 €'))
    p.click('#vider'); p.click('#confirmer'); expect(T).to_have_text(e('806 €')); assert p.locator('.categorie').count() == 1
    p.click('#onglet-charges'); expect(carre(p, 'Logement')).to_have_attribute('data-statut', 'payee')
    return p


@parcours
def confort_sans_salaire(nav):
    p = ouvrir(nav); p.click('#onglet-confort'); p.locator('#c-accueil button', has_text='Courses').click()
    depense(p, '12'); expect(p.locator('#c-total')).to_have_text(e('12 €')); expect(p.locator('#c-libelle')).to_have_text('Dépensé')
    expect(p.locator('#salaire')).to_contain_text('Ajouter mon salaire')
    return p


@parcours
def confort_nom_long(nav):
    nom = '<b>Courses quotidiennes interminables</b>'
    p = ouvrir(nav, largeur=320, etat=dict(version=5, salaire=1234567, charges=[], categories=[dict(id='c', nom=nom)], depenses=[dict(id='d', categorie='c', centimes=123456, date='2027-01-02', note=nom)]))
    p.click('#onglet-confort'); assert p.locator('main b').count() == 0
    assert p.evaluate('document.documentElement.scrollWidth') <= 320
    k = p.locator('.categorie'); assert k.evaluate('e => e.scrollWidth <= e.clientWidth && e.scrollHeight <= e.clientHeight')
    assert p.locator('#salaire').evaluate('e => e.scrollWidth <= e.clientWidth'); photo(p, 'confort-320')
    return p


DIX_SEPT = [('Logement', 72000, 5), ('Véhicule', 50500, 5), ('Impôts', 51000, 15), ('Prêt', 15000, 5), ('Électricité', 9000, 8),
    ('Internet', 4200, 6), ('Téléphone', 3100, 8), ('Entretien', 3300, 10), ('Sauvegarde', 3050, 22), ('Eau', 2500, 10), ('Outil', 2000, 11),
    ('Musique', 1100, 18), ('Films', 1299, 3), ('Syndic', 1000, 20), ('Livres', 500, 16), ('Photos', 299, 24), ('Séries', 899, 27)]

FAM = ['maison', 'transport', 'impots', 'credits', 'maison', 'abonnements', 'abonnements'] + ['autres'] * 10

def etat_17():
    ch = [dict(id=str(i), nom=n, centimes=c, jour=j) for i, (n, c, j) in enumerate(DIX_SEPT)]
    e = dict(version=3, salaire=400000, charges=[dict(c, payee=c['jour'] < 9, pause=False, famille=f) for c, f in zip(ch, FAM)])
    return e


@parcours
def dix_sept_charges(nav):
    e = etat_17()
    for l, theme in ((390, 'light'), (390, 'dark'), (320, 'light'), (900, 'light')):
        p = ouvrir(nav, etat=e, largeur=l, color_scheme=theme)
        assert p.locator('.carre').count() == 17
        assert p.evaluate('document.documentElement.scrollWidth') <= l
        for c in p.locator('.carre').all():
            assert c.evaluate('e => e.scrollWidth <= e.clientWidth && e.scrollHeight <= e.clientHeight'), (l, c.inner_text())
        assert p.locator('#salaire').evaluate('e => e.scrollWidth <= e.clientWidth'), l
        tailles = p.locator('.carre').evaluate_all("e => e.map(c => ['nom','montant'].map(k => { const s = getComputedStyle(c.querySelector('.' + k)); return [parseFloat(s.fontSize), s.color]; }))")
        assert all(n[0] > m[0] and n[1] != m[1] for n, m in tailles), tailles
        photo(p, f'dix-sept-{l}-{theme}')
        if CAPTURES: p.set_viewport_size({'width': l, 'height': 1150}); photo(p, f'long-{l}-{theme}')
    return p


@parcours
def installation_et_hors_connexion(nav):
    p = ouvrir(nav)
    p.evaluate("caches.open('budget-v1').then(c => c.put('x', new Response('y')))")
    sw = (RACINE / 'sw.js').read_text()
    liste = re.search(r'FICHIERS = \[(.*?)\]', sw, re.S).group(1)
    fichiers = re.findall(r"'([^']+)'", liste)
    man = json.loads((RACINE / 'manifest.webmanifest').read_text())
    for f in fichiers + [i['src'] for i in man['icons']]:
        assert p.request.get(URL + f).status == 200, f
    servis = {str(f.relative_to(RACINE)) for d in ('js', 'css', 'polices', 'icons') for f in (RACINE / d).iterdir() if f.suffix != '.txt'}
    assert servis <= set(fichiers), servis - set(fichiers)
    p.reload()
    p.evaluate('navigator.serviceWorker.ready.then(r => r.active.state)')
    p.wait_for_function('navigator.serviceWorker.controller !== null')
    creer(p, 'Musique', '10', 20)
    p.context.set_offline(True); srv.arret = True
    p.reload(); total(p, '10 €')
    assert p.evaluate("document.fonts.load('16px Bricolage').then(f => f.length)") == 1
    srv.arret = False; srv.lent = True; p.context.set_offline(False)
    p.reload(wait_until='commit'); total(p, '10 €'); srv.lent = False
    p.context.set_offline(False)
    cles = p.evaluate('caches.keys()')
    assert 'budget-v1' in cles and any(c.startswith('mes-charges-') for c in cles), cles
    return p


with sync_playwright() as pw:
    nav = pw.chromium.launch(); rates = 0
    for t in TESTS:
        try:
            p = t(nav); assert not p.erreurs, p.erreurs
            print('ok   ', t.__name__)
        except Exception as x:
            rates += 1; print('ÉCHEC', t.__name__, '—', str(x)[:600])
    nav.close()
print(f'{len(TESTS) - rates}/{len(TESTS)} parcours réussis')
sys.exit(bool(rates))
