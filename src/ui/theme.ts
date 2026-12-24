import type { Settings } from '../core/schema';

const KEY = 'theme';

export function applyTheme(theme: Settings['theme']): void {
  document.documentElement.dataset.theme = theme;
  localStorage.setItem(KEY, theme);
}

/** Extension storage is asynchronous, so the last theme is kept where it can be read before the first paint. */
export function applyRememberedTheme(): void {
  document.documentElement.dataset.theme = localStorage.getItem(KEY) ?? 'system';
}
