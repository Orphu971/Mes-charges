"""Dessine les icônes : python3 outils/icones.py"""
import pathlib
from PIL import Image, ImageDraw

D = pathlib.Path(__file__).resolve().parent.parent / 'icons'
FOND, ROUGE, VERT, BLANC = '#fbf3df', '#c8322b', '#1f7d4c', '#ffffff'


def icone(nom, taille, part):
    """part : place occupée par le dessin (marge de sécurité pour les icônes rognées)."""
    n = taille * 4
    im = Image.new('RGB', (n, n), FOND)
    d = ImageDraw.Draw(im)
    u = n * part / 5                      # grille de 5 : un grand 3×3, un moyen 2×2, deux petits
    o = (n - 5 * u) / 2
    j = u * .09
    def carre(x, y, c, coul):
        d.rounded_rectangle([o + x * u + j, o + y * u + j, o + (x + c) * u - j, o + (y + c) * u - j], radius=u * .2 + c * u * .06, fill=coul)
    carre(0, 0, 3, VERT); carre(3, 0, 2, ROUGE); carre(0, 3, 2, ROUGE)
    carre(3, 2, 1, ROUGE); carre(4, 2, 1, VERT); carre(2, 3, 1, ROUGE); carre(2, 4, 1, ROUGE); carre(3, 3, 2, VERT)
    p = [(o + x * u, o + y * u) for x, y in ((.8, 1.55), (1.3, 2.05), (2.25, 1))]
    d.line(p, fill=BLANC, width=round(u * .34), joint='curve')
    im.resize((taille, taille), Image.LANCZOS).save(D / nom, optimize=True)


icone('icon-192.png', 192, .8)
icone('icon-512.png', 512, .8)
icone('icon-maskable-512.png', 512, .56)
icone('apple-touch-icon.png', 180, .76)
