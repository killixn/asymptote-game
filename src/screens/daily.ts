// Daily challenge, once won: the result of the official run, ready to share,
// the time left before the next one, and a practice run that counts for nothing.

import type { App, Screen } from '../app';
import { CALM_TRACK } from '../audio/music';
import { formatWait, msToNextDaily } from '../game/daily';
import { dailyNumber, dailyShareText } from '../game/share';
import type { Level } from '../game/types';
import { drawBackground } from '../render/draw';
import { h } from '../ui/dom';
import { getLang, t } from '../i18n';
import { MenuScreen } from './menu';

export class DailyScreen implements Screen {
  private waitEl!: HTMLElement;
  private lastWait = '';

  constructor(
    private app: App,
    private level: Level,
    private practice: () => void,
  ) {}

  enter(): void {
    this.app.audio.playTrack(CALM_TRACK);
    const date = this.level.id.slice('daily-'.length);
    const run = this.app.save.dailyRun(date);
    const shots = run?.shots ?? [];
    const text = dailyShareText({ date, par: this.level.par, targetXs: this.level.targets.map((tg) => tg.x), shots });
    const [y, m, d] = date.split('-').map(Number);
    const day = new Date(y, m - 1, d).toLocaleDateString(getLang() === 'fr' ? 'fr-FR' : 'en-GB', { weekday: 'long', day: 'numeric', month: 'long' });
    const shareBtn = h('button', { class: 'btn primary' }, t('Share result'));
    shareBtn.onclick = () =>
      void navigator.clipboard?.writeText(text).then(
        () => (shareBtn.textContent = t('Copied!')),
        () => (shareBtn.textContent = t('Copy failed')),
      );
    this.waitEl = h('p', { class: 'daily-wait' });
    this.tick();
    this.app.ui.append(
      h(
        'div',
        { class: 'screen levels daily-page' },
        h(
          'header',
          { class: 'page-head' },
          h('button', { class: 'icon-btn', title: t('Menu'), onclick: () => this.app.go(new MenuScreen(this.app)) }, '←'),
          h('h1', null, t('Daily challenge')),
          h('div', { class: 'spacer' }),
          h('div', { class: 'chip' }, `#${dailyNumber(date)}`),
        ),
        h(
          'div',
          { class: 'levels-scroll' },
          h(
            'section',
            { class: 'daily-card' },
            h('div', { class: 'result-kicker' }, day),
            h('h2', null, t(shots.length > 1 ? 'Cleared in {n} shots' : 'Cleared in {n} shot', { n: shots.length })),
            h('pre', { class: 'share-preview' }, text),
            h('div', { class: 'row' }, shareBtn, h('button', { class: 'btn', onclick: () => this.practice() }, t('Practice again'))),
            h('p', { class: 'muted daily-note' }, t('Your result is the run you played first. Practice runs are not counted.')),
            this.waitEl,
          ),
        ),
      ),
    );
  }

  /** The countdown, rewritten only when the minute changes. */
  private tick(): void {
    const left = msToNextDaily(new Date());
    // a new day while the page is open: the new challenge is ready
    const txt = left > 86_390_000 ? t('A new challenge is ready.') : t('Next challenge in {time}', { time: formatWait(left) });
    if (txt !== this.lastWait) this.waitEl.textContent = this.lastWait = txt;
  }

  exit(): void {}

  update(): void {
    this.tick();
  }

  render(ctx: CanvasRenderingContext2D): void {
    drawBackground(ctx, this.app.w, this.app.h, this.app.dpr, this.app.time);
  }
}
