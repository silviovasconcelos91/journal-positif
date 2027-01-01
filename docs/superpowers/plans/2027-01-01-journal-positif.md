# Journal positif Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Une PWA pour noter chaque soir un moment positif et revoir ses moments dans un nuage aléatoire daté.

**Architecture:** Logique pure (`entries.js`, `cloud.js`) séparée du stockage (`store.js`) et de l'interface (`app.js`). Fichiers statiques servis tels quels ; service worker pour le hors ligne.

**Tech Stack:** HTML, CSS, modules ES, IndexedDB, `node --test`. Dépendances de développement seulement : `fake-indexeddb`, `playwright-core` (avec Edge installé, `channel: 'msedge'`).

**Spec:** `docs/superpowers/specs/2027-01-01-journal-positif-design.md`

## Global Constraints

- Aucun framework, aucune étape de build, aucune dépendance à l'exécution, aucune requête vers un tiers.
- Interface en français, thème sombre, utilisable dès 320 px de large.
- Chemins relatifs partout (hébergement possible dans un sous-dossier).
- Texte : 1 à 140 caractères après `trim()`. Nuage : 12 moments maximum.
- Pas de série, de compteur ni de notification.
- Commits terminés par `Co-Authored-By: Claude Opus 5.6 <noreply@anthropic.com>`.

## Review Focus

1. Saisie à 00 h 30 : la date proposée est celle du téléphone, pas la date UTC (tâche 1).
2. Import partiellement corrompu : refus complet, aucune donnée modifiée (tâches 1 et 4).
3. Mot de 140 caractères sans espace : reste dans l'écran (tâches 2 et 3).
4. Texte contenant du HTML : affiché tel quel, jamais interprété (tâche 3).
5. Double appui sur Ajouter : un seul moment créé (tâche 3).

## Type partagé

`Entry = { id: string, text: string, date: 'AAAA-MM-JJ', createdAt: number, updatedAt: number }` (horodatages en ms).

---

### Task 1: Moments, sauvegarde et stockage

**Files:**
- Create: `package.json`, `.gitignore`, `js/entries.js`, `js/store.js`
- Test: `tests/entries.test.js`, `tests/store.test.js`

**Interfaces — Produces:**
- `entries.js` : `localDate(d: Date): string`, `createEntry(text, date, now: Date): Entry`, `updateEntry(entry, text, date, now: Date): Entry`, `mergeEntries(current: Entry[], incoming: Entry[]): Entry[]`, `serializeBackup(entries, now: Date): string`, `parseBackup(json: string): Entry[]`, `backupFilename(now: Date): string`, `exportDue(entries, lastExportAt: number|null, now: Date): boolean`
- `store.js` : `openStore(name = 'journal-positif'): Promise<Store>` ; `Store` expose `all()`, `put(entry)`, `remove(id)`, `importEntries(incoming): Promise<Entry[]>`, `getLastExport(): Promise<number|null>`, `setLastExport(ms)`

- [ ] **Step 1:** `git init`, créer `package.json` (`"type": "module"`, `"private": true`, script `test` = `node --test tests/*.test.js`), ignorer `node_modules`, installer les deux dépendances de développement.
- [ ] **Step 2: Écrire les tests**, un par ligne :

```js
// entries.test.js ; now = new Date(2027, 0, 1, 0, 30)
assert.equal(localDate(now), '2027-01-01');
assert.equal(createEntry('  Café  ', '2027-01-01', now).text, 'Café');
assert.throws(() => createEntry('   ', '2027-01-01', now));
assert.throws(() => createEntry('a'.repeat(141), '2027-01-01', now));
assert.throws(() => createEntry('x', '2027-01-02', now)); // futur
assert.throws(() => createEntry('x', '2026-02-30', now)); // inexistante
// updateEntry conserve id et createdAt, change updatedAt
// mergeEntries : ids distincts conservés ; même id => plus grand updatedAt ; égalité => current
assert.deepEqual(parseBackup(serializeBackup([entry], now)), [entry]);
for (const bad of ['', '{}', '[]', 'null', oneValidOneInvalid]) assert.throws(() => parseBackup(bad));
assert.equal(backupFilename(now), 'journal-positif-2027-01-01.json');
// exportDue : false si vide ; false à 29 jours ; true à 30 jours sans export ;
// false si lastExportAt >= updatedAt de tous les moments

// store.test.js, avec fake-indexeddb/auto
// put puis réouverture => moment présent ; remove => absent
// importEntries fusionne, ne supprime rien, deux imports identiques => aucun doublon
// getLastExport vaut null, puis la valeur enregistrée
```

- [ ] **Step 3:** `npm test`. Attendu : échec, modules introuvables.
- [ ] **Step 4: Implémenter.** Format : `{ "app": "journal-positif", "version": 1, "exportedAt": ISO, "entries": [...] }`. `parseBackup` valide l'enveloppe et chaque champ, et accepte les dates quel que soit le jour courant. `exportDue` est vrai si un moment a `updatedAt > (lastExportAt ?? 0)` et au moins 30 jours. Stores IndexedDB : `entries` (clé `id`) et `meta`. `importEntries` lit, fusionne et écrit dans une seule transaction.
- [ ] **Step 5:** `npm test`. Attendu : tout passe.
- [ ] **Step 6:** Commit `feat: add entries, backup format and storage`.

### Task 2: Nuage

**Files:** Create `js/cloud.js` ; Test `tests/cloud.test.js`

**Interfaces — Produces:**
- `pickRandom<T>(items: T[], max: number, rng = Math.random): T[]` : sans doublon, sans modifier `items`
- `layoutCloud(boxes: {id, w, h}[], width, height, rng = Math.random, gap = 8): {id, x, y}[]` : coin supérieur gauche ; une boîte sans place est omise

- [ ] **Step 1: Écrire les tests** avec un générateur à graine, sur 200 graines : `pickRandom` renvoie 12 éléments distincts sur 50 et tous les éléments sur 3 ; deux graines donnent des tirages différents ; aucune paire placée ne se chevauche ; toutes les boîtes restent dans la zone ; une boîte plus large que la zone est omise sans erreur ; une boîte unique qui tient est toujours placée.
- [ ] **Step 2:** `npm test`. Attendu : échec, `cloud.js` introuvable.
- [ ] **Step 3: Implémenter.** Fisher-Yates partiel. Placement : grandes boîtes d'abord, 200 positions aléatoires, puis balayage de la zone par pas de 8 px, sinon omission.
- [ ] **Step 4:** `npm test`. Attendu : tout passe.
- [ ] **Step 5:** Commit `feat: add random cloud layout`.

### Task 3: Écran principal

**Files:** Create `index.html`, `style.css`, `js/app.js`, `scripts/serve.mjs` ; Test `tests/app.test.js`

**Interfaces:**
- Consumes: tâches 1 et 2.
- Produces: `scripts/serve.mjs` exporte `startServer(port = 0): Promise<{url, close}>` et sert sur 5173 en exécution directe (script `start`). Éléments : `#entry-text`, `#entry-date`, `#add`, `#cloud`, `.moment`, `#shuffle`, `#empty`, `#edit-dialog`, `#menu`, `#message`.

- [ ] **Step 1: Écrire les tests** Playwright en 360 × 740 : ajout visible aussitôt et après rechargement ; champ vidé après ajout ; double clic sur Ajouter => 1 moment ; `<img src=x onerror=alert(1)>` affiché en texte ; 140 « a » => `.moment` entièrement dans `#cloud` ; 20 moments => entre 1 et 12 affichés ; modification enregistrée ; suppression seulement après confirmation ; `#empty` visible sans moment ; aucun défilement horizontal à 320 px.
- [ ] **Step 2:** `npm test`. Attendu : échec, page absente.
- [ ] **Step 3: Implémenter.** Afficher avec `textContent`. Chaque `.moment` est un bouton avec phrase et date française (`1 janv. 2027`), taille de 16 à 28 px, largeur maximale de 70 % du nuage, `overflow-wrap: anywhere`. Mesurer les boîtes puis appeler `layoutCloud`. Le moment ajouté fait toujours partie du tirage suivant : le placer en premier. Recalculer les positions seulement si la largeur change, pour ignorer l'ouverture du clavier. Invitation : « Note ton premier moment positif. » En cas d'échec d'enregistrement, garder le texte saisi et afficher une erreur.
- [ ] **Step 4:** `npm test`. Attendu : tout passe. Contrôler une capture d'écran.
- [ ] **Step 5:** Commit `feat: add entry form and moment cloud`.

### Task 4: Export et import

**Files:** Create `js/backup-ui.js` ; Modify `index.html`, `style.css`, `js/app.js` ; Test `tests/backup.test.js`

**Interfaces:**
- Consumes: tâche 1, `#menu` et `#message`.
- Produces: `setupBackup({ store, onImported: () => Promise<void>, showMessage: (text) => void })` ; éléments `#export`, `#import-file`, `#backup-reminder`.

- [ ] **Step 1: Écrire les tests** : exporter, ouvrir un contexte navigateur vierge, importer => mêmes moments ; réimporter => aucun doublon ; fichier corrompu => « Fichier invalide. Tes moments n'ont pas changé. » et données intactes ; partage annulé (`AbortError` simulée) => `getLastExport()` inchangé ; moment de 30 jours non exporté => rappel visible, puis masqué après export.
- [ ] **Step 2:** `npm test`. Attendu : échec, `#export` absent.
- [ ] **Step 3: Implémenter.** Partager si `navigator.canShare?.({ files: [file] })`, sinon télécharger par lien `download` ; en cas d'erreur de partage autre que `AbortError`, télécharger aussi. Enregistrer la date d'export après succès ou lancement du téléchargement. Vider `#import-file` après usage pour permettre de reprendre le même fichier. Rappel : « Pense à exporter tes moments. »
- [ ] **Step 4:** `npm test`. Attendu : tout passe.
- [ ] **Step 5:** Commit `feat: add backup export and import`.

### Task 5: Installation et hors ligne

**Files:** Create `manifest.webmanifest`, `sw.js`, `icons/icon-192.png`, `icons/icon-512.png`, `icons/apple-touch-icon.png`, `README.md` ; Modify `index.html`, `js/app.js` ; Test `tests/pwa.test.js`

- [ ] **Step 1: Écrire les tests** : manifest avec `display: 'standalone'`, `start_url: './'` et icônes existantes ; chaque fichier de `js/`, `index.html` et `style.css` présent dans la liste de cache de `sw.js` ; après activation puis coupure réseau, la page recharge, affiche les moments existants et permet un ajout.
- [ ] **Step 2:** `npm test`. Attendu : échec, manifest absent.
- [ ] **Step 3: Implémenter.** Cache versionné préchargé à l'installation, anciens caches `journal-positif-*` supprimés à l'activation, réponse depuis le cache d'abord. Appeler `navigator.storage?.persist?.()` au démarrage sans bloquer en cas de refus. README : lancement, tests, installation sur téléphone, sauvegarde, et incrémentation de la version du cache à chaque livraison.
- [ ] **Step 4:** `npm test`. Attendu : tout passe.
- [ ] **Step 5:** Commit `feat: make app installable and offline`.

## Après le plan

Choisir l'hébergement avec l'utilisateur, puis vérifier sur son téléphone : installation, mode avion, export et import. Ne rien publier sans son accord.
