# Mes charges

Tes charges fixes en carrés. Touche un carré quand la charge est payée : il devient vert et le reste à payer diminue.

## Installer sur le téléphone

1. Ouvre https://orphu971.github.io/Mes-charges/ dans **Chrome** (Android) ou **Safari** (iPhone).
2. Android : menu **⋮**, puis **Installer l'application**. iPhone : **Partager**, puis **Sur l'écran d'accueil**.
3. Ouvre-la depuis son icône. Après une première ouverture, elle marche sans connexion.

## Utiliser

- **Ajouter** : un nom, un montant, un jour de paiement. La taille du carré dépend du montant.
- **Rouge** : à payer. **Rouge avec un « ? » et un bord pointillé** : la date est passée, vérifie ton compte. **Vert avec une coche** : payée.
- Touche de nouveau un carré vert pour annuler.
- **Modifier**, puis un carré : change, met en pause ou supprime la charge. La fiche montre aussi son coût sur un an.
- **Gris** : en pause, hors du total. Touche le carré pour reprendre la charge.
- **Salaire** : touche la case en haut pour l'écrire. Sur les deux pages, elle montre ce qui reste des besoins, du confort et de l'épargne (règle 50/30/20). Plein : ce qui reste. Pâle : ce qui est payé ou dépensé.
- **Page Confort** : crée des catégories (courses, sorties…), puis touche-en une pour noter une dépense. Touche une dépense pour la corriger. **Repartir à zéro** efface les dépenses, par exemple quand le salaire arrive.
- Dans la fiche d'un carré, choisis **besoin** ou **confort** (marqué d'un cœur) : un carré « confort » est pris sur le budget de cette page.
- **Familles** : touche une famille pour ne voir que ses carrés ; son poids total est affiché.
- **Tout remettre à payer** : tous les carrés redeviennent rouges, par exemple au début du mois.

## Données

Elles restent sur ton appareil et ne sont jamais envoyées sur GitHub. **Sauvegarde** enregistre un fichier pour les retrouver sur un autre téléphone. Ne dépose pas ce fichier dans ce dépôt : il est public.

## Mettre à jour

Remplace les fichiers **et augmente le numéro de `CACHE` dans `sw.js`**, sinon les téléphones gardent l'ancienne version. Ferme puis rouvre l'application. Les charges enregistrées ne changent pas.

Tests : `npm test` et `python3 tests/parcours.py`. Police Bricolage Grotesque, licence OFL (`polices/LICENSE.txt`).
