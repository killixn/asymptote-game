// Daily challenge, once won: the result of the official run, ready to share,
// the time left before the next one, and a practice run that counts for nothing.

import type { App, Screen } from '../app';
import { CALM_TRACK } from '../audio/music';
import { dailyId, difficultyName, formatWait, msToNextDaily } from '../game/daily';
import { dailyStats, SHOT_COLUMNS, type DailyStats } from '../game/daily-stats';
import { dailyNumber, dailyShareText } from '../game/share';
import type { Level } from '../game/types';
import { drawBackground } from '../render/draw';
import { dailyChart } from '../ui/daily-chart';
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
    const stats = dailyStats(this.app.save.dailyRecord(), date);
    const level = this.level.difficulty ? difficultyName(this.level.difficulty) : undefined;
    const text = dailyShareText({ date, par: this.level.par, targetXs: this.level.targets.map((tg) => tg.x), shots, streak: stats.streak, difficulty: level });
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
            h('div', { class: 'result-kicker' }, level ? `${day} · ${level}` : day),
            h('h2', null, t(shots.length > 1 ? 'Cleared in {n} shots' : 'Cleared in {n} shot', { n: shots.length })),
            h('pre', { class: 'share-preview' }, text),
            h('div', { class: 'row' }, shareBtn, h('button', { class: 'btn', onclick: () => this.practice() }, t('Practice again'))),
            statsView(stats, shots.length),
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

/** Challenges won and runs of days, read like the dial, then the shot chart. */
function statsView(s: DailyStats, today: number): HTMLElement {
  const read = (label: string, n: number) => h('span', { class: 'daily-read' }, h('span', null, label), h('b', null, String(n)));
  return h(
    'div',
    { class: 'daily-stats' },
    h('div', { class: 'daily-reads' }, read(t('won'), s.won), read(t('streak'), s.streak), read(t('best streak'), s.best)),
    h('div', { class: 'daily-chart-title' }, t('Shots per challenge')),
    h('div', { html: dailyChart(s.shots, Math.min(today, SHOT_COLUMNS), t('shots')) }),
  );
}

/**
 * The first screen of someone who opens a shared daily result without having
 * ever played: the challenge counts from the first shot, so they may learn on
 * the first level first (a minute), or go straight for it.
 */
export class DailyWelcomeScreen implements Screen {
  constructor(
    private app: App,
    private go: { learn: () => void; play: () => void },
  ) {}

  enter(): void {
    this.app.audio.playTrack(CALM_TRACK);
    // back from the first level, cleared: the challenge comes first
    const ready = this.app.save.totalStars() > 0;
    const learn = h('button', { class: `btn ${ready ? '' : 'primary'}`, onclick: () => this.go.learn() }, ready ? t('Play the first level again') : t('Learn first'));
    const play = h('button', { class: `btn ${ready ? 'primary' : ''}`, onclick: () => this.go.play() }, t('Play the challenge'));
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
          h('div', { class: 'chip' }, `#${dailyNumber(dailyId(new Date()).slice('daily-'.length))}`),
        ),
        h(
          'div',
          { class: 'levels-scroll' },
          h(
            'section',
            { class: 'daily-card' },
            h('div', { class: 'result-kicker' }, t('Welcome to Asymptote')),
            h('h2', null, t('Type a function, the bullet follows its curve.')),
            h('p', { class: 'daily-lead' }, ready ? t('You know how to aim now. The challenge is the same for everyone today.') : t('The daily challenge counts from the first shot, and there is one try a day.')),
            ready ? null : h('p', { class: 'muted' }, t('New here? The first level takes a minute and shows you how to aim.')),
            h('div', { class: 'daily-actions' }, ready ? play : learn, ready ? learn : play),
          ),
        ),
      ),
    );
  }

  exit(): void {}

  update(): void {}

  render(ctx: CanvasRenderingContext2D): void {
    drawBackground(ctx, this.app.w, this.app.h, this.app.dpr, this.app.time);
  }
}
