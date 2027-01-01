import { createEntry, updateEntry, localDate } from './entries.js';
import { pickRandom, layoutCloud } from './cloud.js';
import { openStore } from './store.js';
import { setupBackup } from './backup-ui.js';

const MAX_SHOWN = 12;
const MIN_SIZE = 16;
const MAX_SIZE = 28;
const COLORS = ['#f4c177', '#f2a29b', '#a8d5b5', '#a9c7f2', '#d3b5ee', '#f1ecdf'];
const SAVE_ERROR = 'Enregistrement impossible. Réessaie.';

const $ = (id) => document.getElementById(id);
const dateFormat = new Intl.DateTimeFormat('fr-FR', { day: 'numeric', month: 'short', year: 'numeric' });

let store;
let entries = [];
let shown = [];
let editing = null;
let cloudWidth = 0;

const showMessage = (text) => { $('message').textContent = text; };

function formatDate(date) {
  const [year, month, day] = date.split('-').map(Number);
  return dateFormat.format(new Date(year, month - 1, day));
}

function momentElement({ entry, size, color }) {
  const button = document.createElement('button');
  button.type = 'button';
  button.className = 'moment';
  button.style.fontSize = `${size}px`;
  button.style.color = color;
  const time = document.createElement('time');
  time.dateTime = entry.date;
  time.textContent = formatDate(entry.date);
  button.append(entry.text, time);
  button.addEventListener('click', () => openEditor(entry));
  return button;
}

function placeMoments() {
  const cloud = $('cloud');
  cloudWidth = cloud.clientWidth;
  const elements = shown.map(momentElement);
  cloud.replaceChildren(...elements);
  const boxes = elements.map((el, id) => (
    { id, w: el.offsetWidth, h: el.offsetHeight, first: shown[id].first }
  ));
  const spots = new Map(layoutCloud(boxes, cloud.clientWidth, cloud.clientHeight).map((s) => [s.id, s]));
  elements.forEach((el, id) => {
    const spot = spots.get(id);
    if (!spot) return el.remove();
    el.style.left = `${spot.x}px`;
    el.style.top = `${spot.y}px`;
  });
}

// Draws a new cloud. `firstId` is always part of it.
function draw(firstId) {
  const first = entries.find(({ id }) => id === firstId);
  const others = entries.filter((entry) => entry !== first);
  const picked = pickRandom(others, MAX_SHOWN - (first ? 1 : 0));
  shown = [...(first ? [first] : []), ...picked].map((entry) => ({
    entry,
    first: entry === first,
    size: MIN_SIZE + Math.floor(Math.random() * (MAX_SIZE - MIN_SIZE + 1)),
    color: COLORS[Math.floor(Math.random() * COLORS.length)],
  }));
  $('empty').hidden = entries.length > 0;
  $('shuffle').hidden = entries.length === 0;
  placeMoments();
}

async function refresh(firstId) {
  entries = await store.all();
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

function resetDate() {
  const today = localDate(new Date());
  $('entry-date').max = today;
  $('entry-date').value = today;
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

async function start() {
  resetDate();
  try {
    store = await openStore();
    await refresh();
    await setupBackup({ store, onImported: () => refresh(), showMessage });
  } catch {
    showMessage('Impossible de lire tes moments. Ferme puis rouvre l\'application.');
    return;
  }
  $('entry-form').addEventListener('submit', addMoment);
  $('edit-form').addEventListener('submit', saveEdit);
  $('edit-delete').addEventListener('click', deleteMoment);
  $('edit-cancel').addEventListener('click', () => $('edit-dialog').close());
  $('shuffle').addEventListener('click', () => draw());
  // The keyboard only changes the height: keep the cloud still in that case.
  window.addEventListener('resize', () => {
    if ($('cloud').clientWidth !== cloudWidth) placeMoments();
  });
  // An installed app can stay open overnight: move an untouched form to the new day.
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden && !$('entry-text').value) resetDate();
  });
  document.body.dataset.ready = '';
}

// Both are improvements only: the app works the same if the browser refuses.
navigator.serviceWorker?.register('sw.js').catch(() => {});
navigator.storage?.persist?.().catch(() => {});

start();
