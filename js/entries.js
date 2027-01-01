import { isDate, localDate } from './dates.js';
import { isGoal } from './goals.js';

export { localDate };
export const MAX_TEXT = 140;

const APP = 'journal-positif';
const VERSION = 2; // version 1 had no goals
const EXPORT_DELAY = 30 * 86_400_000;

function checkInput(text, date, now) {
  const trimmed = text.trim();
  if (!trimmed) throw new Error('Écris quelques mots.');
  if (trimmed.length > MAX_TEXT) throw new Error(`${MAX_TEXT} caractères maximum.`);
  if (!isDate(date)) throw new Error('Choisis une date valide.');
  if (date > localDate(now)) throw new Error('La date ne peut pas être dans le futur.');
  return trimmed;
}

export function createEntry(text, date, now) {
  const trimmed = checkInput(text, date, now);
  const time = now.getTime();
  return { id: crypto.randomUUID(), text: trimmed, date, createdAt: time, updatedAt: time };
}

export function updateEntry(entry, text, date, now) {
  return { ...entry, text: checkInput(text, date, now), date, updatedAt: now.getTime() };
}

export function mergeEntries(current, incoming) {
  const byId = new Map(current.map((entry) => [entry.id, entry]));
  for (const entry of incoming) {
    const existing = byId.get(entry.id);
    if (!existing || entry.updatedAt > existing.updatedAt) byId.set(entry.id, entry);
  }
  return [...byId.values()];
}

export function serializeBackup({ entries, goals }, now) {
  return JSON.stringify(
    { app: APP, version: VERSION, exportedAt: now.toISOString(), entries, goals },
    null,
    2,
  );
}

function isEntry(value) {
  return Boolean(value)
    && typeof value.id === 'string' && value.id !== ''
    && typeof value.text === 'string' && value.text.trim() !== '' && value.text.length <= MAX_TEXT
    && isDate(value.date)
    && Number.isFinite(value.createdAt)
    && Number.isFinite(value.updatedAt);
}

export function parseBackup(json) {
  const data = JSON.parse(json);
  const goals = data?.version === 1 ? [] : data?.goals;
  const valid = data?.app === APP && [1, VERSION].includes(data.version)
    && Array.isArray(data.entries) && data.entries.every(isEntry)
    && Array.isArray(goals) && goals.every(isGoal);
  if (!valid) throw new Error('Invalid backup');
  return {
    entries: data.entries.map(({ id, text, date, createdAt, updatedAt }) => (
      { id, text, date, createdAt, updatedAt }
    )),
    goals: goals.map(({ id, title, target, daily, day, progress, createdAt, updatedAt }) => ({
      id, title, target, daily, day,
      progress: { day: progress.day, value: progress.value },
      createdAt, updatedAt,
    })),
  };
}

export function backupFilename(now) {
  return `${APP}-${localDate(now)}.json`;
}

export function exportDue(entries, lastExportAt, now) {
  return entries.some(({ updatedAt }) => (
    updatedAt > (lastExportAt ?? 0) && now.getTime() - updatedAt >= EXPORT_DELAY
  ));
}
