import { Injectable, signal } from '@angular/core';

import { IconName } from './icon.component';

export interface MenuItem {
  label: string;
  icon?: IconName;
  /** Muted text on the right (a shortcut, a date). */
  hint?: string;
  /** Colour dot instead of an icon (profiles). */
  color?: string;
  danger?: boolean;
  disabled?: boolean;
  /** Ticked item (current choice). */
  checked?: boolean;
  /** Asks for a second click, the label switching to this text. */
  confirm?: string;
  action?: () => void;
  children?: MenuItem[];
}

/** A separator between groups of items. */
export const SEPARATOR: MenuItem = { label: '—' };

export interface MenuState {
  x: number;
  y: number;
  items: MenuItem[];
  key: number;
}

/**
 * The app's right-click menu. Components call open() from their
 * (contextmenu) handler; the app shell shows it and, everywhere else, replaces
 * the webview's own menu (Reload, Inspect…) with a short general one.
 */
@Injectable({ providedIn: 'root' })
export class ContextMenu {
  readonly state = signal<MenuState | null>(null);

  open(event: MouseEvent, items: MenuItem[]): void {
    event.preventDefault();
    event.stopPropagation();
    const clean = trimSeparators(items);
    if (clean.length === 0) {
      this.close();
      return;
    }
    this.state.set({ x: event.clientX, y: event.clientY, items: clean, key: Date.now() });
  }

  close(): void {
    this.state.set(null);
  }
}

export function isSeparator(item: MenuItem): boolean {
  return item === SEPARATOR;
}

/** Drops leading, trailing and doubled separators left by conditional items. */
function trimSeparators(items: MenuItem[]): MenuItem[] {
  const out: MenuItem[] = [];
  for (const item of items) {
    if (isSeparator(item) && (out.length === 0 || isSeparator(out[out.length - 1]))) {
      continue;
    }
    out.push(item);
  }
  while (out.length > 0 && isSeparator(out[out.length - 1])) {
    out.pop();
  }
  return out;
}
