// Choix du niveau : mondes, étoiles, cadenas, et niveaux personnalisés.

import type { App, Screen } from '../app';
import { MENU_TRACK } from '../audio/music';
import { LEVELS, WORLDS } from '../game/levels';
import { dailyLevel } from '../game/daily';
import { golfPar } from '../game/progress';
import type { Level } from '../game/types';
import { drawBackground } from '../render/draw';
import { h, starsHtml } from '../ui/dom';
import { EditorScreen } from './editor';
import { MenuScreen } from './menu';
import { PlayScreen } from './play';
import { DailyScreen, DailyWelcomeScreen } from './daily';
import { localizeLevel, t, worldText } from '../i18n';

export function playOfficial(app: App, index: number, golf = false): void {
  const lv = LEVELS[index];
  const mode = golf ? 'golf' : 'arcade';
  // in golf, "next" skips levels not yet cleared in arcade
  let n = index + 1;
  if (golf) while (n < LEVELS.length && app.save.stars(LEVELS[n].id) === 0) n++;
  const next = LEVELS[n];
  app.go(
    new PlayScreen(app, lv, {
      golf,
      onExit: () => app.go(new LevelSelectScreen(app, mode)),
      onNext: next ? () => playOfficial(app, n, golf) : () => app.go(new LevelSelectScreen(app, mode)),
    }),
  );
}

/**
 * The daily challenge: today's official run, resumed where it was left; once
 * won, its result page, from which it can be practised.
 */
export function playDaily(app: App): void {
  const lv = dailyLevel(new Date());
  const date = lv.id.slice('daily-'.length);
  const run = app.save.dailyRun(date);
  // left during the flight of the winning shot: it is won all the same
  if (run && !run.won && new Set(run.shots.flatMap((s) => s.hits.map((e) => e.index))).size >= lv.targets.length) app.save.finishDaily(date);
  const page = (): DailyScreen => new DailyScreen(app, lv, () => app.go(new PlayScreen(app, lv, { daily: 'practice', onExit: () => app.go(page()) })));
  if (app.save.dailyRun(date)?.won) app.go(page());
  else app.go(new PlayScreen(app, lv, { daily: 'official', onExit: () => app.go(new MenuScreen(app)) }));
}

/**
 * A shared result's link (#daily). Someone who has never played lands on a
 * short welcome first: the challenge counts from the first shot, so a newcomer
 * can learn on the first level before spending their one try.
 */
export function openDailyLink(app: App): void {
  const today = dailyLevel(new Date()).id.slice('daily-'.length);
  const s = app.save;
  const fresh = s.totalStars() === 0 && s.dailyWins().length === 0 && !s.dailyRun(today)?.shots.length;
  if (!fresh) return playDaily(app);
  const welcome = (): DailyWelcomeScreen =>
    new DailyWelcomeScreen(app, {
      learn: () => app.go(new PlayScreen(app, LEVELS[0], { onExit: () => app.go(welcome()), exitLabel: t('Daily challenge') })),
      play: () => playDaily(app),
    });
  app.go(welcome());
}

export function playCustom(app: App, lv: Level): void {
  app.go(new PlayScreen(app, lv, { onExit: () => app.go(new LevelSelectScreen(app)) }));
}

export class LevelSelectScreen implements Screen {
  constructor(
    private app: App,
    private mode: 'arcade' | 'golf' = 'arcade',
  ) {}

  enter(): void {
    this.app.audio.playTrack(MENU_TRACK);
    const save = this.app.save;
    const worlds = WORLDS.map((wd) => {
      const levels = LEVELS.filter((l) => l.world === wd.id);
      const got = levels.reduce((n, l) => n + save.stars(l.id), 0);
      return h(
        'section',
        { class: 'world' },
        h(
          'div',
          { class: 'world-head' },
          h('span', { class: 'world-num' }, t('World {n}', { n: wd.id })),
          h('h2', null, worldText(wd).name),
          h('span', { class: 'world-sub' }, worldText(wd).subtitle),
          h('span', { class: 'world-stars' }, `★ ${got} / ${levels.length * 3}`),
        ),
        h(
          'div',
          { class: 'tiles' },
          ...levels.map((lv, i) => {
            const idx = LEVELS.indexOf(lv);
            const golf = this.mode === 'golf';
            const stars = save.stars(lv.id);
            const unlocked = golf ? stars > 0 : save.isUnlocked(lv.id);
            const best = save.golfBest(lv.id);
            return h(
              'button',
              {
                class: `tile ${unlocked ? '' : 'locked'} ${stars ? 'done' : ''} ${lv.boss ? 'boss' : ''}`,
                disabled: !unlocked,
                title: unlocked ? localizeLevel(lv).name : golf ? t('Clear it in Arcade first') : t('Finish the previous level to unlock'),
                onclick: () => {
                  this.app.audio.sfx('click');
                  playOfficial(this.app, idx, golf);
                },
              },
              h('span', { class: 'tile-num' }, lv.boss ? 'BOSS' : String(i + 1)),
              h('span', { class: 'tile-name' }, localizeLevel(lv).name),
              lv.concept ? h('span', { class: 'tile-concept' }, t(lv.concept)) : null,
              golf
                ? h(
                    'span',
                    { class: `tile-golf ${best !== undefined && best <= golfPar(lv.solution) ? 'under' : ''}` },
                    unlocked ? `${best ?? '-'} / par ${golfPar(lv.solution)}` : '',
                  )
                : h('span', { class: 'tile-stars', html: unlocked ? starsHtml(stars) : '' }),
              save.hasBullseye(lv.id) ? h('span', { class: 'bull-icon tile-bull', title: t('Bullseye medal') }) : null,
            );
          }),
        ),
      );
    });

    const custom = save.custom;
    const customSection = h(
      'section',
      { class: 'world' },
      h(
        'div',
        { class: 'world-head' },
        h('span', { class: 'world-num' }, t('Workshop')),
        h('h2', null, t('My levels')),
        h('span', { class: 'world-sub' }, t('made in the editor')),
      ),
      custom.length
        ? h(
            'div',
            { class: 'tiles' },
            ...custom.map((lv) =>
              h(
                'button',
                { class: 'tile', onclick: () => playCustom(this.app, lv) },
                h('span', { class: 'tile-num' }, '·'),
                h('span', { class: 'tile-name' }, localizeLevel(lv).name),
              lv.concept ? h('span', { class: 'tile-concept' }, t(lv.concept)) : null,
                h('span', { class: 'tile-stars', html: starsHtml(save.stars(lv.id)) }),
              ),
            ),
          )
        : h(
            'p',
            { class: 'muted' },
            t('No levels yet. '),
            h('a', { href: '#', onclick: (e: Event) => (e.preventDefault(), this.app.go(new EditorScreen(this.app))) }, t('Open the editor')),
          ),
    );

    this.app.ui.append(
      h(
        'div',
        { class: 'screen levels' },
        h(
          'header',
          { class: 'page-head' },
          h('button', { class: 'icon-btn', onclick: () => this.app.go(new MenuScreen(this.app)) }, '←'),
          h('h1', null, this.mode === 'golf' ? t('Golf') : t('Arcade')),
          this.mode === 'golf'
            ? h('p', { class: 'muted golf-sub' }, t('Clear a level with as few characters as possible (spaces are free). Levels open here once cleared in Arcade, and your Arcade formulas count.'))
            : null,
          h('div', { class: 'spacer' }),
          h(
            'div',
            { class: 'chip', title: t('Bullseye medals: levels won with every target hit dead centre') },
            h('span', { class: 'bull-icon' }),
            `${save.totalBulls(LEVELS.map((l) => l.id))} / ${LEVELS.length}`,
          ),
          h('div', { class: 'chip' }, `★ ${save.totalStars()} / ${LEVELS.length * 3}`),
        ),
        h('div', { class: 'levels-scroll' }, ...worlds, customSection),
      ),
    );
  }

  exit(): void {}
  update(): void {}
  render(ctx: CanvasRenderingContext2D): void {
    drawBackground(ctx, this.app.w, this.app.h, this.app.dpr, this.app.time);
  }
}
