import { createEntry, updateEntry, localDate } from './entries.js';
import { pickRandom, layoutCloud } from './cloud.js';
import { openStore } from './store.js';
import { setupBackup } from './backup-ui.js';
import { setupGoals } from './goals-ui.js';
import { setupThemeMenu } from './theme.js';

const MAX_SHOWN = 12;
const MIN_SIZE = 14;
const MAX_SIZE = 19;
const SMALLEST_SIZE = 8;
const LONG_ABSENCE = 60_000;
const TONES = 4; // card styles of each theme, see style.css
const SAVE_ERROR = 'Enregistrement impossible. Réessaie.';

const $ = (id) => document.getElementById(id);
const dateFormat = new Intl.DateTimeFormat('fr-FR', { day: 'numeric', month: 'short', year: 'numeric' });
const monthFormat = new Intl.DateTimeFormat('fr-FR', { month: 'long', year: 'numeric' });

let store;
let goals;
let entries = [];
let shown = [];
let editing = null;
let cloudWidth = 0;
let defaultDate = '';
let hiddenAt = Date.now();
let updateReminder = async () => {};

const showMessage = (text) => { $('message').textContent = text; };

function formatDate(date) {
  const [year, month, day] = date.split('-').map(Number);
  return dateFormat.format(new Date(year, month - 1, day));
}

function momentElement({ entry, size, tone }) {
  const button = document.createElement('button');
  button.type = 'button';
  button.className = 'moment';
  button.style.fontSize = `${size}px`;
  button.dataset.tone = tone;
  const card = document.createElement('span');
  card.className = 'card';
  const time = document.createElement('time');
  time.dateTime = entry.date;
  time.textContent = formatDate(entry.date);
  card.append(entry.text, time);
  button.append(card);
  button.addEventListener('click', () => openEditor(entry));
  return button;
}

// A moment too big for the cloud would be left out: make its text smaller.
function shrinkToFit(element, startSize, height) {
  for (let size = startSize; element.offsetHeight > height && size > SMALLEST_SIZE;) {
    size -= 1;
    element.style.fontSize = `${size}px`;
  }
}

function placeMoments() {
  const cloud = $('cloud');
  cloudWidth = cloud.clientWidth; // 0 while the other tab is open: placed on return
  if (!cloudWidth) return;
  const elements = shown.map(momentElement);
  cloud.replaceChildren(...elements);
  elements.forEach((el, id) => shrinkToFit(el, shown[id].size, cloud.clientHeight));
  // Rounded in the safe direction: sizes are rarely whole pixels.
  const area = cloud.getBoundingClientRect();
  const boxes = elements.map((el, id) => {
    const { width, height } = el.getBoundingClientRect();
    return { id, w: Math.ceil(width), h: Math.ceil(height), first: shown[id].first };
  });
  const spots = new Map(layoutCloud(boxes, Math.floor(area.width), Math.floor(area.height), Math.random, 0).map((s) => [s.id, s]));
  elements.forEach((el, id) => {
    const spot = spots.get(id);
    if (!spot) return el.remove();
    el.style.left = `${spot.x}px`;
    el.style.top = `${spot.y}px`;
  });
}

const monthOf = (entry) => entry.date.slice(0, 7);

// Lists the months that have moments. Falls back to all months if `selected` has none.
function fillMonths(selected) {
  const months = [...new Set(entries.map(monthOf))].sort().reverse();
  const options = months.map((month) => {
    const [year, number] = month.split('-').map(Number);
    return new Option(monthFormat.format(new Date(year, number - 1, 1)), month);
  });
  $('month').replaceChildren(new Option('Tous les mois', ''), ...options);
  $('month').value = months.includes(selected) ? selected : '';
}

// Draws a new cloud from the chosen month. `firstId` is always part of it.
function draw(firstId) {
  const month = $('month').value;
  const first = entries.find(({ id }) => id === firstId);
  const others = entries.filter((entry) => entry !== first && (!month || monthOf(entry) === month));
  const picked = pickRandom(others, MAX_SHOWN - (first ? 1 : 0));
  shown = [...(first ? [first] : []), ...picked].map((entry) => ({
    entry,
    first: entry === first,
    size: MIN_SIZE + Math.floor(Math.random() * (MAX_SIZE - MIN_SIZE + 1)),
    tone: 1 + Math.floor(Math.random() * TONES),
  }));
  $('empty').hidden = entries.length > 0;
  $('cloud-controls').hidden = entries.length === 0;
  placeMoments();
}

async function refresh(firstId) {
  entries = await store.all();
  const first = entries.find(({ id }) => id === firstId);
  const month = $('month').value;
  fillMonths(first && monthOf(first) !== month ? '' : month);
  draw(firstId);
}

// Builds then saves an entry. Returns it, or null after reporting the problem.
async function save(build, report) {
  let entry;
  try {
    entry = build();
  } catch (error) {
    report(error.message);
    return null;
  }
  try {
    await store.put(entry);
    return entry;
  } catch {
    report(SAVE_ERROR);
    return null;
  }
}

// Places the moments again only if the width changed: the keyboard changes the height.
function keepCloudPlaced() {
  if ($('cloud').clientWidth !== cloudWidth) placeMoments();
}

async function openTab(name) {
  for (const tab of ['moments', 'goals']) {
    $(`${tab}-view`).hidden = tab !== name;
    if (tab === name) $(`tab-${tab}`).setAttribute('aria-current', 'page');
    else $(`tab-${tab}`).removeAttribute('aria-current');
  }
  showMessage('');
  scrollTo(0, 0);
  if (name === 'moments') return keepCloudPlaced();
  try {
    await goals.refresh();
  } catch {
    showMessage('Impossible de lire tes objectifs. Réessaie.');
  }
}

function resetDate() {
  const today = localDate(new Date());
  $('entry-date').max = today;
  $('entry-date').value = today;
  defaultDate = today;
}

// An installed app can stay open for days: coming back counts as opening it again.
async function comeBack() {
  if (!goals) return;
  // Keep a date the person chose, and the date of a draft started before midnight.
  if ($('entry-date').value === defaultDate && !$('entry-text').value) resetDate();
  else $('entry-date').max = localDate(new Date());
  if (Date.now() - hiddenAt < LONG_ABSENCE || $('edit-dialog').open || !goals.isIdle()) return;
  showMessage('');
  $('month').value = '';
  try {
    await updateReminder();
    await refresh();
    await goals.refresh();
  } catch {
    // The current cloud stays on screen.
  }
}

async function addMoment(event) {
  event.preventDefault();
  if ($('add').disabled) return;
  $('add').disabled = true;
  try {
    const entry = await save(
      () => createEntry($('entry-text').value, $('entry-date').value, new Date()),
      showMessage,
    );
    if (!entry) return;
    $('entry-text').value = '';
    $('entry-text').blur();
    resetDate();
    showMessage('');
    await refresh(entry.id);
  } finally {
    $('add').disabled = false;
  }
}

function openEditor(entry) {
  editing = entry;
  $('edit-text').value = entry.text;
  $('edit-date').value = entry.date;
  $('edit-date').max = localDate(new Date());
  $('edit-message').textContent = '';
  $('edit-dialog').showModal();
}

async function saveEdit(event) {
  event.preventDefault();
  const entry = await save(
    () => updateEntry(editing, $('edit-text').value, $('edit-date').value, new Date()),
    (text) => { $('edit-message').textContent = text; },
  );
  if (!entry) return;
  $('edit-dialog').close();
  await refresh(entry.id);
}

async function deleteMoment() {
  if (!confirm('Supprimer ce moment ?')) return;
  try {
    await store.remove(editing.id);
  } catch {
    $('edit-message').textContent = 'Suppression impossible. Réessaie.';
    return;
  }
  $('edit-dialog').close();
  await refresh();
}

function listen() {
  $('entry-form').addEventListener('submit', addMoment);
  $('entry-text').addEventListener('keydown', (event) => {
    if (event.key !== 'Enter' || event.isComposing) return;
    event.preventDefault();
    $('entry-form').requestSubmit();
  });
  $('edit-form').addEventListener('submit', saveEdit);
  $('edit-delete').addEventListener('click', deleteMoment);
  $('edit-cancel').addEventListener('click', () => $('edit-dialog').close());
  $('shuffle').addEventListener('click', () => draw());
  $('month').addEventListener('change', () => draw());
  $('tab-moments').addEventListener('click', () => openTab('moments'));
  $('tab-goals').addEventListener('click', () => openTab('goals'));
  window.addEventListener('resize', keepCloudPlaced);
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) hiddenAt = Date.now();
    else comeBack();
  });
}

async function start() {
  resetDate();
  setupThemeMenu();
  listen(); // before reading anything, so that typed text is never lost
  try {
    store = await openStore(undefined, () => {
      showMessage('Ferme les autres fenêtres du journal pour continuer. Tes moments sont toujours là.');
    });
    showMessage('');
    goals = setupGoals({ store, showMessage });
    updateReminder = await setupBackup({
      store,
      showMessage,
      onImported: async () => {
        await refresh();
        await goals.refresh();
      },
    });
    await refresh();
  } catch {
    showMessage('Impossible de lire tes moments. Ferme puis rouvre l\'application.');
    return;
  }
  document.body.dataset.ready = '';
}

// Offline use and updates. The app works the same if the browser refuses.
async function setupUpdates() {
  const workers = navigator.serviceWorker;
  if (!workers) return;
  // Only fires when a new version replaces the one this page was opened with.
  workers.addEventListener('controllerchange', () => { $('update').hidden = false; });
  $('update-apply').addEventListener('click', () => location.reload());
  const registration = await workers.register('sw.js');
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden) registration.update().catch(() => {});
  });
}

start();
setupUpdates().catch(() => {});
navigator.storage?.persist?.().catch(() => {});
