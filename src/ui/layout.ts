// Layout of the screens with a map and a firing console (levels, Training).
//
// One page for every screen size:
// - wide (computers, tablets): map, panel on the right, console at the bottom;
// - portrait (phones held upright): map on top, then the panel folded into a
//   bar, then the console with the full math keypad;
// - landscape (phones on their side): map on the left, panel and console in
//   a column on the right.
// The CSS places everything (classes on the screen); this file picks the mode
// and measures where the map ended up.

import type { FormulaInput } from './formula-input';
import type { Keypad } from './keypad';

export const TOP_H = 64;
export const BOTTOM_H = 150;
export const sideWidth = (w: number) => (w < 1150 ? 250 : 310);

export type LayoutMode = 'wide' | 'portrait' | 'landscape';

export function layoutMode(w: number, h: number): LayoutMode {
  if (w >= 900 && h >= 520) return 'wide';
  return h > w ? 'portrait' : 'landscape';
}

export interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

/** Height of the folded panel (its title bar) above the console, in portrait. */
const BAR_H = 46;

/**
 * Applies the layout for a w × h window to a play-like screen and returns the
 * area left for the map. On phones the keypad becomes a full math keyboard and
 * replaces the phone's own keyboard in the formula fields.
 */
export function layoutPlay(root: HTMLElement, w: number, h: number, keypad: Keypad, inputs: FormulaInput[]): { mode: LayoutMode; map: Rect } {
  const mode = layoutMode(w, h);
  const was = root.dataset.layout;
  root.dataset.layout = mode;
  root.classList.toggle('compact', mode !== 'wide');
  root.classList.toggle('portrait', mode === 'portrait');
  root.classList.toggle('landscape', mode === 'landscape');
  if (was !== mode) for (const input of inputs) input.useOwnKeyboard(mode !== 'wide');
  keypad.setFull(mode !== 'wide');
  const side = root.querySelector<HTMLElement>('.side-col');
  if (side) {
    if (mode === 'wide') Object.assign(side.style, { top: `${TOP_H}px`, bottom: `${BOTTOM_H}px`, width: `${sideWidth(w)}px` });
    else side.style.removeProperty('top'), side.style.removeProperty('bottom'), side.style.removeProperty('width');
  }
  if (mode === 'wide') return { mode, map: { x: 0, y: TOP_H, w: w - sideWidth(w), h: h - TOP_H - BOTTOM_H } };
  const top = root.querySelector('.hud-top')?.getBoundingClientRect().bottom ?? 0;
  const con = root.querySelector('.console')?.getBoundingClientRect();
  // the level screen has no panel bar on phones: its briefing is a card over the map
  const card = root.classList.contains('play-level');
  if (mode === 'portrait') return { mode, map: { x: 0, y: top, w, h: Math.max(80, (con?.top ?? h) - (card ? 0 : BAR_H) - top) } };
  // the column on the right (elsewhere, the console is hidden while the panel is open)
  const col = (card ? con?.left : side?.getBoundingClientRect().left) || w;
  return { mode, map: { x: 0, y: top, w: Math.max(80, col), h: h - top } };
}

/** On phones the panel folds into its title bar; this opens or folds it. */
export function setPanelOpen(root: HTMLElement, open: boolean): void {
  root.querySelector('.side-col')?.classList.toggle('open', open);
}

export function isCompact(root: HTMLElement | undefined): boolean {
  return !!root?.classList.contains('compact');
}

const CHEVRON =
  '<svg viewBox="0 0 16 16" width="16" height="16" aria-hidden="true"><path d="M4 10l4-4 4 4" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></svg>';

/** The arrow of the panel's title bar on phones (hidden on wide screens). */
export function panelChevron(): HTMLElement {
  const s = document.createElement('span');
  s.className = 'panel-chevron';
  s.innerHTML = CHEVRON;
  return s;
}
