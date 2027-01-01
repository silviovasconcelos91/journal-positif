import {
  createGoal, goalDay, goalRatio, goalsOfDay, overallRatio, parseNumber, progressValue, setProgress, updateGoal,
} from './goals.js';
import { setupPlayer } from './player.js';

const SAVE_ERROR = 'Enregistrement impossible. Réessaie.';

const $ = (id) => document.getElementById(id);
const numberFormat = new Intl.NumberFormat('fr-FR', { maximumFractionDigits: 20 });

function make(tag, className, text = '') {
  const element = document.createElement(tag);
  element.className = className;
  element.textContent = text;
  return element;
}

export function setupGoals({ store, showMessage }) {
  const player = setupPlayer();
  let goals = [];
  let editing = null;
  let saving = false;
  let shownDay = '';
  let pending = Promise.resolve(); // progress being saved

  const current = (id) => goals.find((goal) => goal.id === id);
  const showPlayer = () => player.show(overallRatio(goals, new Date()));

  // Only the changed goal is updated on screen: rebuilding the list would take
  // the focus away from the field the person has just moved to.
  function saveProgress(id, value) {
    const save = pending.then(async () => {
      const goal = setProgress(current(id), value, new Date());
      await store.putGoal(goal);
      goals = goals.map((other) => (other.id === id ? goal : other));
      showPlayer();
    });
    pending = save.catch(() => {});
    return save;
  }

  function tickBox(goal) {
    const box = make('input', 'goal-done');
    box.type = 'checkbox';
    box.checked = goalRatio(goal, new Date()) === 1;
    box.setAttribute('aria-label', `${goal.title} : fait`);
    box.addEventListener('change', async () => {
      showMessage('');
      try {
        await saveProgress(goal.id, box.checked ? 1 : 0);
      } catch {
        box.checked = !box.checked;
        showMessage(SAVE_ERROR);
      }
    });
    const area = make('label', 'goal-check');
    area.append(box);
    return area;
  }

  function progressBar(goal) {
    const bar = make('span', 'goal-bar');
    bar.append(make('span', ''));
    bar.style.setProperty('--ratio', goalRatio(goal, new Date()));
    return bar;
  }

  function numberField(goal, bar) {
    const wrapper = make('span', 'goal-number');
    const field = make('input', 'goal-value');
    const shown = () => numberFormat.format(progressValue(current(goal.id), new Date()));
    field.type = 'text';
    field.inputMode = 'decimal';
    field.autocomplete = 'off';
    field.value = numberFormat.format(progressValue(goal, new Date()));
    field.setAttribute('aria-label', `${goal.title} : où tu en es aujourd'hui`);
    field.addEventListener('focus', () => field.select());
    field.addEventListener('keydown', (event) => { if (event.key === 'Enter') field.blur(); });
    field.addEventListener('change', async () => {
      showMessage('');
      let value;
      try {
        value = parseNumber(field.value) ?? 0;
      } catch (error) {
        field.value = shown();
        showMessage(error.message);
        return;
      }
      try {
        await saveProgress(goal.id, value);
        bar.style.setProperty('--ratio', goalRatio(current(goal.id), new Date()));
      } catch {
        showMessage(SAVE_ERROR);
      }
      field.value = shown();
    });
    wrapper.append(field, `/ ${numberFormat.format(goal.target)}`);
    return wrapper;
  }

  function goalRow(goal) {
    const row = make('li', 'goal');
    const title = make('button', 'goal-title', goal.title);
    title.type = 'button';
    if (!goal.daily) title.append(make('small', '', 'Ponctuel'));
    title.addEventListener('click', () => openDialog(current(goal.id)));
    if (goal.target === null) {
      row.append(title, tickBox(goal));
    } else {
      const bar = progressBar(goal);
      title.append(bar);
      row.append(title, numberField(goal, bar));
    }
    return row;
  }

  async function refresh() {
    goals = await store.allGoals();
    const today = goalsOfDay(goals, new Date());
    shownDay = goalDay(new Date());
    $('goal-list').replaceChildren(...today.map(goalRow));
    $('goals-empty').hidden = today.length > 0;
    showPlayer();
  }

  function openDialog(goal) {
    editing = goal;
    $('goal-title').value = goal?.title ?? '';
    $('goal-target').value = goal?.target ? numberFormat.format(goal.target) : '';
    $('goal-daily').checked = goal?.daily ?? true;
    $('goal-delete').hidden = !goal;
    $('goal-message').textContent = '';
    $('goal-dialog').showModal();
  }

  async function saveGoal(event) {
    event.preventDefault();
    if (saving) return;
    saving = true;
    await pending; // otherwise a number typed just before would be overwritten
    let goal;
    try {
      const fields = {
        title: $('goal-title').value,
        target: parseNumber($('goal-target').value),
        daily: $('goal-daily').checked,
      };
      goal = editing ? updateGoal(current(editing.id), fields, new Date()) : createGoal(fields, new Date());
    } catch (error) {
      $('goal-message').textContent = error.message;
      saving = false;
      return;
    }
    try {
      await store.putGoal(goal);
      $('goal-dialog').close();
      await refresh();
    } catch {
      $('goal-message').textContent = SAVE_ERROR;
    } finally {
      saving = false;
    }
  }

  async function deleteGoal() {
    if (!confirm('Supprimer cet objectif ?')) return;
    try {
      await store.removeGoal(editing.id);
      $('goal-dialog').close();
      await refresh();
    } catch {
      $('goal-message').textContent = 'Suppression impossible. Réessaie.';
    }
  }

  $('goal-add').addEventListener('click', () => openDialog(null));
  $('goal-cancel').addEventListener('click', () => $('goal-dialog').close());
  $('goal-delete').addEventListener('click', deleteGoal);
  $('goal-form').addEventListener('submit', saveGoal);

  return {
    refresh,
    // False while the person is typing: refreshing would lose what they wrote.
    // On a new day, yesterday's numbers have to go anyway.
    isIdle: () => !$('goal-dialog').open
      && (shownDay !== goalDay(new Date()) || !document.activeElement?.matches('.goal-value')),
  };
}
