# Journal positif : design

## Intention

Noter chaque soir, sur téléphone, avant de dormir, quelque chose de positif
arrivé dans la journée. À la consultation, revoir ces moments dans un nuage
aléatoire, chacun avec sa date.

## Demandé par l'utilisateur

- Application simple, utilisée sur téléphone, le soir.
- Saisie quotidienne d'un moment positif.
- Nuage affichant date + moment, de manière aléatoire.
- Export des données dans un fichier local et réimport, pour ne rien perdre.

## Approches

1. **PWA, données sur le téléphone (choisie).** Simple, hors ligne, privée,
   Android et iPhone. Pas de rappel automatique fiable ; sauvegarde manuelle.
2. **App Expo / React Native.** Permet un rappel chaque soir, mais plus lourde
   et pénible à installer sur iPhone.
3. **PWA + serveur.** Sauvegarde automatique et multi-appareil, mais compte,
   maintenance et notes intimes en ligne.

## Comportement (propositions)

### Écran unique

- En haut : champ « Quoi de positif aujourd'hui ? » et bouton Ajouter.
- Dessous : le nuage. Bouton « Mélanger » pour un nouveau tirage.
- Menu : Exporter, Importer.
- Thème sombre, adapté au soir.

### Moments

- Texte de 140 caractères maximum, pour rester lisible dans le nuage.
- Plusieurs moments possibles par jour.
- Date du jour par défaut, modifiable pour rattraper un oubli ; pas de date future.
- Toucher un moment du nuage permet de le modifier ou de le supprimer
  (avec confirmation).

### Nuage

- Phrase entière + date, pas de mots isolés.
- Jusqu'à 12 moments tirés au hasard, moins si l'écran est trop petit.
- Taille, couleur et position aléatoires, sans chevauchement ni débordement.
- Nouveau tirage à chaque ouverture. Un moment ajouté apparaît tout de suite.
- Choix du mois (ajout demandé par l'utilisateur) : « Tous les mois » à chaque ouverture,
  ou seulement les moments d'un mois donné.
- Aucun moment : court message d'invitation.

### Export / import

- Export : fichier JSON daté `journal-positif-AAAA-MM-JJ.json`, via le menu de
  partage du téléphone si disponible, sinon par téléchargement.
- Import : fusion avec l'existant, sans doublon. Si un même moment existe des
  deux côtés, la version modifiée le plus récemment gagne. Rien n'est effacé.
- Fichier invalide : message clair, données existantes intactes.
- Un moment supprimé revient si l'on importe une ancienne sauvegarde.
- Rappel discret dans l'app si des moments ne sont pas exportés depuis 30 jours.
- Le fichier n'est pas chiffré.

## Technique (choix de Claude)

- HTML, CSS et JavaScript sans framework ni étape de build.
- IndexedDB, avec demande de stockage persistant au navigateur.
- Service worker et manifest pour l'installation et le hors ligne.
- Hébergement statique HTTPS gratuit ; service à choisir avec l'utilisateur au moment
  de la mise en ligne. Seul le code est en ligne.
- Tests automatisés : tirage, placement, validation et fusion des imports.

## Hors périmètre

Compte, synchronisation, notifications, statistiques, photos.

## À éviter

- Une saisie longue ou pénible au coucher.
- Perdre ou écraser des souvenirs.
- Culpabiliser pour un jour manqué : pas de série ni de compteur.

## Laissé au constructeur

Palette, typographie, animations légères, algorithme de placement.
