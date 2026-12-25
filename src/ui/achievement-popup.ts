// Popup shown when an achievement is unlocked: a card that slides in at the
// top right (at the very top on a phone) with a short jingle, then leaves on its own. It lives outside the
// screens' UI root, so it stays when the screen changes.

import type { App } from '../app';
import { achName, achText, onUnlock, type Achievement } from '../game/achievements';
import { t } from '../i18n';
import { h } from './dom';
import { achIcon } from './ach-icon';

const SHOW_MS = 4000;
const GAP_MS = 450;

export function installAchievementPopup(app: App): void {
  const box = h('div', { class: 'ach-popups', 'aria-live': 'polite' });
  document.body.append(box);
  const queue: Achievement[] = [];
  let busyUntil = 0;

  const showNext = () => {
    const a = queue.shift();
    if (!a) return;
    const card = h(
      'div',
      { class: 'ach-popup' },
      h('div', { class: 'ach-icon', html: achIcon(a.category, 'done') }),
      h('div', null, h('small', null, a.hidden ? t('Hidden achievement unlocked') : t('Achievement unlocked')), h('b', null, achName(a)), h('span', null, achText(a))),
    );
    box.append(card);
    app.audio.sfx('achievement');
    requestAnimationFrame(() => card.classList.add('show'));
    window.setTimeout(() => {
      card.classList.remove('show');
      window.setTimeout(() => card.remove(), 300);
    }, SHOW_MS);
  };

  onUnlock((fresh) => {
    for (const a of fresh) {
      queue.push(a);
      // the first waits a little, so it does not cover the win jingle; then they
      // cascade, except on a phone, where two cards would hide the end of the level
      const at = Math.max(performance.now() + 900, busyUntil);
      busyUntil = at + (window.innerWidth <= 600 ? SHOW_MS + 300 + GAP_MS : GAP_MS + 1200);
      window.setTimeout(showNext, at - performance.now());
    }
  });
}
