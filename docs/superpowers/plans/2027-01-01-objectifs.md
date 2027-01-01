# Objectifs du jour Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans.

**Goal:** Onglet Objectifs avec un volleyeur qui saute selon l'avancement du jour.

**Architecture:** `goals.js` (règles pures), `goals-ui.js` (écran), `player.js` (SVG animé), stockage et sauvegarde étendus. `app.js` gère les onglets.

**Spec:** `docs/superpowers/specs/2027-01-01-objectifs-design.md`. Contraintes globales du premier plan toujours valables.

`Goal = { id, title, target: number|null, daily: boolean, day, progress: { day, value }, createdAt, updatedAt }`

## Review Focus

1. Base en version 1 déjà remplie : tous les moments conservés (tâche 1).
2. 3 h 59 / 4 h 00 : l'avancement change de jour à 4 h, heure du téléphone (tâche 1).
3. « 10 000 » avec espace insécable, virgule, texte invalide, champ vidé (tâches 1 et 2).
4. Passer d'un champ nombre à l'autre : le second garde le focus (tâche 2).
5. Import ou retour dans l'app pendant que le nuage est masqué : nuage correct ensuite (tâche 2).

### Task 1: Règles, stockage et sauvegarde

- [ ] Tests `tests/goals.test.js`, `tests/store.test.js`, `tests/entries.test.js`, puis échec constaté.
- [ ] `goals.js` : `goalDay(now)`, `parseNumber(text)`, `createGoal(fields, now)`, `updateGoal(goal, fields, now)`, `setProgress(goal, value, now)`, `progressValue(goal, now)`, `goalRatio(goal, now)`, `goalsOfDay(goals, now)`, `overallRatio(goals, now)`, `isGoal(value)`.
- [ ] `store.js` : base version 2, `allGoals()`, `putGoal(goal)`, `removeGoal(id)`, `importAll({ entries, goals })` en une transaction (remplace `importEntries`).
- [ ] `entries.js` : `serializeBackup({ entries, goals }, now)` en version 2, `parseBackup(json): { entries, goals }`, version 1 acceptée.

### Task 2: Écran et volleyeur

- [ ] Tests navigateur `tests/goals-ui.test.js`, puis échec constaté.
- [ ] `player.js` : `setupPlayer(): { show(ratio|null) }` ; `null` = aucun objectif.
- [ ] `goals-ui.js` : `setupGoals({ store, showMessage }): { refresh(), open() }`.
- [ ] Onglets dans `app.js`, styles, `sw.js` (fichiers et `VERSION`), README.
- [ ] Suite complète, capture d'écran, relecture indépendante, essai local avant mise en ligne.
