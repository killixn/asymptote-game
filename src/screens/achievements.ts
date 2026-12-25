// Achievements screen: every goal by category, with the progress made on the
// ones that have steps; hidden ones stay "???" until they are unlocked. The
// second tab is the function collection (the former notebook).

import type { App, Screen } from '../app';
import { CALM_TRACK } from '../audio/music';
import { achName, achText, ACHIEVEMENTS, CATEGORIES, progressOf, unlockEarned, type Achievement } from '../game/achievements';
import { FAMILIES } from '../game/notebook';
import { drawBackground } from '../render/draw';
import { h } from '../ui/dom';
import { getLang, t } from '../i18n';
import { MenuScreen } from './menu';
import { notebookCards } from './notebook';
import { achIcon } from '../ui/ach-icon';

type Tab = 'achievements' | 'collection';

export class AchievementsScreen implements Screen {
  constructor(
    private app: App,
    private tab: Tab = 'achievements',
  ) {}

  enter(): void {
    this.app.audio.playTrack(CALM_TRACK);
    // goals reached before this screen existed (or in an older save) are marked now
    unlockEarned(this.app.save);
    const save = this.app.save;
    const done = ACHIEVEMENTS.filter((a) => save.hasAchievement(a.id)).length;
    const found = FAMILIES.filter((f) => save.notebookEntry(f.id)).length;
    const tabBtn = (id: Tab, label: string) =>
      h('button', { class: this.tab === id ? 'on' : '', onclick: () => id !== this.tab && this.app.go(new AchievementsScreen(this.app, id)) }, label);

    this.app.ui.append(
      h(
        'div',
        { class: 'screen levels achievements' },
        h(
          'header',
          { class: 'page-head' },
          h('button', { class: 'icon-btn', title: t('Menu'), onclick: () => this.app.go(new MenuScreen(this.app)) }, '←'),
          h('h1', null, t('Achievements')),
          h('div', { class: 'seg ach-tabs' }, tabBtn('achievements', t('Achievements')), tabBtn('collection', t('Function collection'))),
          h('div', { class: 'spacer' }),
          h(
            'div',
            { class: 'chip' },
            this.tab === 'achievements' ? t('{n} / {total} unlocked', { n: done, total: ACHIEVEMENTS.length }) : t('{n} / {total} families', { n: found, total: FAMILIES.length }),
          ),
        ),
        h('div', { class: 'levels-scroll' }, ...(this.tab === 'achievements' ? this.achievementList() : this.collection())),
      ),
    );
  }

  private achievementList(): HTMLElement[] {
    const save = this.app.save;
    return [
      h('p', { class: 'muted note-intro' }, t('Levels cleared after showing the solution do not count: replay them on your own.')),
      ...CATEGORIES.map((c) => {
        const list = ACHIEVEMENTS.filter((a) => a.category === c.id);
        const got = list.filter((a) => save.hasAchievement(a.id)).length;
        return h(
          'section',
          { class: 'ach-section' },
          h('div', { class: 'world-head' }, h('h2', null, t(c.name)), h('span', { class: 'world-num' }, `${got} / ${list.length}`)),
          h('div', { class: 'ach-grid' }, ...list.map((a) => this.card(a))),
        );
      }),
    ];
  }

  private card(a: Achievement): HTMLElement {
    const save = this.app.save;
    const p = progressOf(a, save);
    const secret = a.hidden && !p.done;
    const when = save.data.achievements?.[a.id];
    return h(
      'article',
      { class: `ach-card ${p.done ? 'done' : ''} ${secret ? 'secret' : ''}` },
      h('div', { class: 'ach-icon', html: achIcon(a.category, p.done ? 'done' : secret ? 'secret' : 'locked') }),
      h(
        'div',
        { class: 'ach-body' },
        h('h3', null, secret ? '???' : achName(a)),
        h('p', null, secret ? t('Hidden achievement. Keep playing, and try strange ideas.') : achText(a)),
        // the same status line on every card, at the bottom: date, progress or "not yet"
        p.done
          ? h('small', { class: 'ach-status ach-date' }, when ? t('Unlocked on {date}', { date: new Date(when).toLocaleDateString(getLang() === 'fr' ? 'fr-FR' : 'en-GB', { day: 'numeric', month: 'short', year: 'numeric' }) }) : t('Unlocked'))
          : p.goal > 1
            ? h(
                'div',
                { class: 'ach-status ach-progress' },
                h('div', { class: 'ach-bar' }, h('i', { style: `width: ${(100 * p.n) / p.goal}%` })),
                h('span', null, `${p.n} / ${p.goal}`),
              )
            : h('small', { class: 'ach-status' }, secret ? t('Secret') : t('Not yet')),
      ),
    );
  }

  private collection(): HTMLElement[] {
    return [
      h('p', { class: 'muted note-intro' }, t('Every kind of function you use to hit a target is written down here, with your formula.')),
      h('div', { class: 'note-grid' }, ...notebookCards(this.app.save)),
    ];
  }

  exit(): void {}

  update(): void {}

  render(ctx: CanvasRenderingContext2D): void {
    drawBackground(ctx, this.app.w, this.app.h, this.app.dpr, this.app.time);
  }
}
