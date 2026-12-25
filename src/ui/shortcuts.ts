// Keyboard shortcuts: the "?" key, or the small "?" button of a screen, opens
// a card listing the shortcuts of that screen. They stay out of the way the
// rest of the time: most players use the mouse.

import { t } from '../i18n';
import { h } from './dom';

/** A key (or keys) and what it does. */
export type Shortcut = [keys: string, what: string];
export interface ShortcutGroup {
  title: string;
  keys: Shortcut[];
}

let open: HTMLElement | null = null;

export function shortcutsOpen(): boolean {
  return !!open;
}

export function closeShortcuts(): void {
  open?.remove();
  open = null;
}

export function toggleShortcuts(groups: ShortcutGroup[]): void {
  if (open) return closeShortcuts();
  if (!groups.length) return;
  const card = h(
    'div',
    { class: 'card keys-card', role: 'dialog', 'aria-label': t('Keyboard shortcuts') },
    h('div', { class: 'keys-head' }, h('h2', null, t('Keyboard shortcuts')), h('button', { class: 'icon-btn', title: t('Close (Esc)'), onclick: closeShortcuts }, '×')),
    ...groups.map((g) =>
      h(
        'section',
        null,
        h('div', { class: 'briefing-title' }, g.title),
        h('dl', { class: 'keys-list' }, ...g.keys.flatMap(([k, d]) => [h('dt', null, ...k.split(' / ').flatMap((part, i) => [i ? ' / ' : '', h('kbd', null, part)])), h('dd', null, d)])),
      ),
    ),
    h('p', { class: 'muted keys-foot' }, t('Press ? to open or close this list.')),
  );
  open = h('div', { class: 'keys-overlay', onclick: (e: Event) => e.target === open && closeShortcuts() }, card);
  document.body.append(open);
}

/** The small "?" button that screens put in their top bar. */
export function shortcutsButton(groups: () => ShortcutGroup[]): HTMLButtonElement {
  return h('button', { class: 'icon-btn keys-btn', title: t('Keyboard shortcuts (?)'), onclick: () => toggleShortcuts(groups()) }, '?');
}
