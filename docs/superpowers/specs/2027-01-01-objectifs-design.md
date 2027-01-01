# Objectifs du jour : design

## Intention

Suivre ses objectifs de la journée et rendre l'avancement amusant : un joueur
de volley saute de plus en plus haut à mesure que les objectifs avancent.

## Demandé par l'utilisateur

- Une section « objectif de la journée », par exemple « marcher 10k pas ».
- Un petit bonhomme, de préférence un volleyeur, qui saute selon l'avancement.
- Les mêmes objectifs chaque matin, plus des objectifs ponctuels.

## Approches pour le bonhomme

1. **Dessin SVG animé en CSS (choisie).** Net sur tout écran, hauteur réglable
   en continu, léger, hors ligne, sans dépendance.
2. **Suite d'images.** Plus riche, mais images à dessiner et hauteurs figées.
3. **Canvas ou bibliothèque d'animation.** Plus de possibilités, mais plus de
   code ou une dépendance pour un seul personnage.

## Comportement (propositions)

### Navigation

- Deux onglets en bas : Moments (à l'ouverture) et Objectifs.

### Objectifs

- Titre de 60 caractères maximum, nombre à atteindre facultatif.
- Case « Chaque jour », cochée par défaut. Décochée : objectif ponctuel, valable
  pour la journée en cours seulement.
- Sans nombre : à cocher. Avec nombre : saisir où l'on en est (le total du jour,
  pas un ajout).
- Modifiables et supprimables, avec confirmation avant suppression.
- L'avancement repart de zéro chaque jour à 4 h du matin, pour pouvoir compléter
  sa journée après minuit. Pas d'historique.

### Volleyeur

- Avancement : moyenne des objectifs du jour, chacun plafonné à 100 %.
- Il saute à l'ouverture de l'onglet, à chaque changement d'avancement et quand
  on le touche. La hauteur suit l'avancement ; à 0 %, petit sautillement.
- Un repère montre la hauteur atteinte, avec le pourcentage.
- À 100 % : smash au-dessus du filet.
- Aucun objectif : il attend au sol, avec une invitation à en ajouter un.
- Si le téléphone demande moins d'animations : pose fixe à la bonne hauteur.

### Données

- Moments existants conservés lors de la mise à jour.
- Export / import : objectifs inclus. Les anciennes sauvegardes restent lisibles.
- Même règle de fusion que les moments : la version la plus récente gagne.
- Le rappel d'export reste basé sur les moments.

## Technique

- Nouveau store IndexedDB `goals`, base en version 2 ; sauvegarde en version 2.
- L'avancement du jour est gardé dans l'objectif, avec sa date.
- Modules séparés : règles des objectifs, écran des objectifs, volleyeur.

## Hors périmètre

Lecture du podomètre (impossible pour une app web), notifications, historique,
statistiques, séries de jours.

## À éviter

- Perdre des moments pendant la mise à jour.
- Reprocher un objectif manqué.

## Thèmes (ajout validé par l'utilisateur)

- Menu ⋮, puis Thème : Carnet (par défaut), Ciel étoilé, Plage, Automatique.
- Automatique : Ciel étoilé de 21 h à 7 h, Carnet le reste du temps.
- Changement immédiat, choix gardé sur le téléphone, hors export.
- Moments présentés en petites cartes, barre de progression pour les objectifs
  avec un nombre, volleyeur redessiné.
- Le volleyeur reste visible : seule la liste des objectifs défile.
