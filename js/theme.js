const KEY = 'journal-positif-theme';
const THEMES = ['carnet', 'ciel', 'plage'];
const NIGHT_START = 21;
const NIGHT_END = 7;

const query = (selector) => document.querySelector(selector);

export function resolveTheme(choice, now) {
  if (choice === 'auto') {
    const hour = now.getHours();
    return hour >= NIGHT_START || hour < NIGHT_END ? 'ciel' : 'carnet';
  }
  return THEMES.includes(choice) ? choice : 'carnet';
}

function readChoice() {
  try {
    return localStorage.getItem(KEY);
  } catch {
    return null;
  }
}

export function applyTheme(choice = readChoice()) {
  const root = document.documentElement;
  const theme = resolveTheme(choice, new Date());
  if (root.dataset.theme === theme) return;
  root.dataset.theme = theme;
  query('meta[name="theme-color"]').content = getComputedStyle(root).getPropertyValue('--bg').trim();
}

export function setupThemeMenu() {
  const select = query('#theme');
  select.value = readChoice() ?? 'carnet';
  if (!select.value) select.value = 'carnet';
  select.addEventListener('change', () => {
    try {
      localStorage.setItem(KEY, select.value);
    } catch {
      // The theme still applies until the app is closed.
    }
    applyTheme(select.value);
  });
  // Follows the time of day when the choice is automatic.
  const followTime = () => applyTheme(select.value);
  setInterval(followTime, 60_000);
  document.addEventListener('visibilitychange', followTime);
}
