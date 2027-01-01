# Journal positif

Note chaque soir un moment positif, puis revois tes moments dans un nuage aléatoire.
Un onglet Objectifs fait sauter un volleyeur selon l'avancement de la journée.
Trois thèmes au choix dans le menu ⋮ : Carnet, Ciel étoilé, Plage.
Les données restent sur le téléphone : aucun compte, aucun serveur.

## Développement

```bash
npm install
npm start   # http://localhost:5173
npm test    # nécessite Microsoft Edge
```

L'application est faite de fichiers statiques, sans étape de build. À chaque
livraison, change `VERSION` dans `sw.js`, sinon les téléphones gardent les anciens
fichiers. Ajoute aussi tout nouveau fichier à la liste `FILES`.

## Installation sur téléphone

L'application doit être servie en HTTPS.

- **Android (Chrome)** : menu ⋮, puis « Ajouter à l'écran d'accueil ».
- **iPhone (Safari)** : Partager, puis « Sur l'écran d'accueil ». Installe avant de
  noter : l'application installée n'a pas les moments saisis dans Safari.

## Sauvegarde

Menu ⋮ de l'application, puis **Exporter**. Garde une copie du fichier hors du
téléphone. Il n'est pas chiffré.

**Importer** ajoute les moments du fichier à ceux déjà présents, sans doublon. Un
moment supprimé revient si une ancienne sauvegarde le contient.
