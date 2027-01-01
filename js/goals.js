import { isDate, localDate } from './dates.js';

export const MAX_TITLE = 60;
const MAX_NUMBER = 1_000_000_000;
const DAY_START = 4; // the day changes at 4 am, so that it can be completed after midnight

export function goalDay(now) {
  const shifted = new Date(now);
  shifted.setHours(shifted.getHours() - DAY_START);
  return localDate(shifted);
}

// Returns null for an empty field.
export function parseNumber(text) {
  const compact = text.replace(/\s/g, '').replace(',', '.');
  if (!compact) return null;
  const value = Number(compact);
  if (!/^\d+(\.\d+)?$/.test(compact) || value > MAX_NUMBER) throw new Error('Entre un nombre valide.');
  return value;
}

function checkFields({ title, target, daily }) {
  const trimmed = title.trim();
  if (!trimmed) throw new Error('Donne un nom à ton objectif.');
  if (trimmed.length > MAX_TITLE) throw new Error(`${MAX_TITLE} caractères maximum.`);
  if (target !== null && !(target > 0)) throw new Error('Le nombre à atteindre doit dépasser zéro.');
  return { title: trimmed, target, daily };
}

export function createGoal(fields, now) {
  const day = goalDay(now);
  const time = now.getTime();
  return {
    id: crypto.randomUUID(), ...checkFields(fields), day,
    progress: { day, value: 0 }, createdAt: time, updatedAt: time,
  };
}

export function updateGoal(goal, fields, now) {
  const checked = checkFields(fields);
  const today = goalDay(now);
  const sameKind = (goal.target === null) === (checked.target === null);
  return {
    ...goal,
    ...checked,
    day: goal.daily && !checked.daily ? today : goal.day,
    progress: sameKind ? goal.progress : { day: today, value: 0 },
    updatedAt: now.getTime(),
  };
}

export function setProgress(goal, value, now) {
  return { ...goal, progress: { day: goalDay(now), value }, updatedAt: now.getTime() };
}

export function progressValue(goal, now) {
  return goal.progress.day === goalDay(now) ? goal.progress.value : 0;
}

export function goalRatio(goal, now) {
  return Math.min(1, progressValue(goal, now) / (goal.target ?? 1));
}

export function goalsOfDay(goals, now) {
  const today = goalDay(now);
  return goals
    .filter((goal) => goal.daily || goal.day === today)
    .sort((a, b) => a.createdAt - b.createdAt);
}

// Average progress of the day, or null without any goal.
export function overallRatio(goals, now) {
  const current = goalsOfDay(goals, now);
  if (!current.length) return null;
  return current.reduce((sum, goal) => sum + goalRatio(goal, now), 0) / current.length;
}

const isAmount = (value) => Number.isFinite(value) && value >= 0 && value <= MAX_NUMBER;

export function isGoal(value) {
  return Boolean(value)
    && typeof value.id === 'string' && value.id !== ''
    && typeof value.title === 'string' && value.title.trim() !== '' && value.title.length <= MAX_TITLE
    && (value.target === null || (isAmount(value.target) && value.target > 0))
    && typeof value.daily === 'boolean'
    && isDate(value.day)
    && Boolean(value.progress) && isDate(value.progress.day) && isAmount(value.progress.value)
    && Number.isFinite(value.createdAt)
    && Number.isFinite(value.updatedAt);
}
