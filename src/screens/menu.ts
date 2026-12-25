// Main menu: below the buttons, the music draws itself live in a small graph
// (one curve per voice), with the melody's formula underneath.

import type { App, Screen } from '../app';
import { compileTrack, MENU_TRACK, SECTION_SPAN, trackPosition, type CompiledTrack, type VoiceKind } from '../audio/music';
import { AUTHOR_URL, GAME_TITLE, REPO_URL, VERSION } from '../config';
import { drawBackground } from '../render/draw';
import { h } from '../ui/dom';
import { EditorScreen } from './editor';
import { LevelSelectScreen, playDaily } from './levelselect';
import { AchievementsScreen } from './achievements';
import { dailyDifficulty, dailyId, dailyLevel, difficultyName, formatWait, msToNextDaily } from '../game/daily';
import { SandboxScreen } from './sandbox';
import { SettingsScreen } from './settings';
import { getLang, setLang, t, type Lang } from '../i18n';

const FORMULA_H = 64;
/** Curve colours per voice; the noise voice (drums) is too high to fit the graph. */
const VOICE_COLORS: Partial<Record<VoiceKind, string>> = {
  kick: '#b8b5ac',
  bass: '#2563d9',
  pad: '#9bb38a',
  arp: '#e08a00',
  lead: '#d23c3c',
};

export class MenuScreen implements Screen {
  private track: CompiledTrack = compileTrack(MENU_TRACK);
  private localBeat = 0;
  private shownSection = -1;
  private formulaEl!: HTMLDivElement;
  private dailyEl!: HTMLElement;
  private dailyText = '';

  constructor(private app: App) {}

  enter(): void {
    this.app.audio.playTrack(MENU_TRACK);
    const go = (s: Screen) => () => {
      this.app.audio.sfx('click');
      this.app.go(s);
    };
    const stars = this.app.save.totalStars();
    this.dailyEl = h('span', { class: 'btn-sub' });
    this.dailyText = '';
    this.refreshDaily();
    // the daily challenge takes a moment to build: do it while the menu is idle
    const warm = () => dailyLevel(new Date());
    if ('requestIdleCallback' in window) requestIdleCallback(warm, { timeout: 3000 });
    else setTimeout(warm, 500);
    this.formulaEl = h('div', { class: 'music-formulas', style: { height: `${FORMULA_H}px` } });
    this.shownSection = -1;
    this.app.ui.append(
      h(
        'div',
        { class: 'screen menu' },
        h(
          'div',
          { class: 'menu-center' },
          h('h1', { class: 'title' }, GAME_TITLE.toUpperCase()),
          h('p', { class: 'tagline' }, t('Close is not a hit.')),
          h(
            'div',
            { class: 'menu-buttons' },
            h(
              'button',
              { class: 'btn primary big', onclick: go(new LevelSelectScreen(this.app)) },
              t('Arcade'),
              stars ? h('span', { class: 'btn-badge' }, `★ ${stars}`) : null,
            ),
            h(
              'div',
              { class: 'menu-row' },
              h(
                'button',
                { class: 'btn', title: t('A new generated level every day'), onclick: () => (this.app.audio.sfx('click'), playDaily(this.app)) },
                h('span', null, t('Daily')),
                this.dailyEl,
              ),
              h('button', { class: 'btn', title: t('Fewest characters wins'), onclick: go(new LevelSelectScreen(this.app, 'golf')) }, t('Golf')),
            ),
            h(
              'div',
              { class: 'menu-row' },
              h('button', { class: 'btn', onclick: go(new SandboxScreen(this.app)) }, t('Training')),
              h('button', { class: 'btn', onclick: go(new AchievementsScreen(this.app)) }, t('Achievements')),
              h('button', { class: 'btn', onclick: go(new EditorScreen(this.app)) }, t('Editor')),
            ),
            h('button', { class: 'btn settings-btn', onclick: go(new SettingsScreen(this.app)) }, t('Settings')),
          ),
        ),
        this.formulaEl,
        this.langSwitch(),
        this.footer(),
      ),
    );
  }

  /** Credits, source code and bug reports, bottom right of the home screen. */
  private footer(): HTMLElement {
    const link = (href: string, text: string) => h('a', { href, target: '_blank', rel: 'noopener' }, text);
    return h(
      'footer',
      { class: 'menu-footer' },
      link(AUTHOR_URL, t('by killixn, 2026')),
      link(REPO_URL, 'GitHub'),
      link(`${REPO_URL}/issues/new`, t('Report a bug')),
      h('span', {}, `v${VERSION}`),
    );
  }

  /** EN / FR, top right of the home screen; also in the settings. */
  private langSwitch(): HTMLElement {
    const pick = (l: Lang) => () => {
      if (l === getLang()) return;
      this.app.audio.sfx('click');
      this.app.save.updateSettings({ lang: l });
      setLang(l);
      this.app.go(new MenuScreen(this.app));
    };
    return h(
      'div',
      { class: 'lang-switch', role: 'group', title: t('Language') },
      ...(['en', 'fr'] as Lang[]).map((l) =>
        h('button', { class: getLang() === l ? 'on' : '', onclick: pick(l) }, l.toUpperCase()),
      ),
    );
  }

  exit(): void {}

  update(dt: number): void {
    this.localBeat += (dt * MENU_TRACK.bpm) / 60;
    this.refreshDaily();
  }

  /** Under "Daily": to play, in progress, or done with the time left before the next one. */
  private refreshDaily(): void {
    const now = new Date();
    const run = this.app.save.dailyRun(dailyId(now).slice('daily-'.length));
    const txt = run?.won
      ? t('done, next in {time}', { time: formatWait(msToNextDaily(now)) })
      : run?.shots.length
        ? t(run.shots.length > 1 ? 'in progress, {n} shots' : 'in progress, {n} shot', { n: run.shots.length })
        : t('to play today');
    // the difficulty of the day, so that Sunday's expert challenge is no surprise
    const d = dailyDifficulty(now);
    const sub = !run?.won && d ? `${txt} · ${difficultyName(d)}` : txt;
    if (sub === this.dailyText) return;
    this.dailyText = sub;
    // the time stays in one piece when a narrow button wraps the line
    const time = run?.won ? formatWait(msToNextDaily(now)) : '';
    const i = time ? txt.lastIndexOf(time) : -1;
    if (i < 0) this.dailyEl.textContent = sub;
    else this.dailyEl.replaceChildren(txt.slice(0, i), h('span', { class: 'nowrap' }, time), txt.slice(i + time.length));
    this.dailyEl.classList.toggle('done', !!run?.won);
  }

  private showFormula(index: number): void {
    this.shownSection = index;
    const s = this.track.sections[index].section;
    const n = this.track.sections.length;
    this.formulaEl.replaceChildren(
      h(
        'div',
        { class: 'music-title' },
        t('This music is made of functions - phase {i}/{n}: {name}', { i: index + 1, n, name: t(s.name) }),
      ),
      h('div', { class: 'music-line main' }, `${s.voices[0].kind}: y = ${s.voices[0].expr}`),
    );
  }

  render(ctx: CanvasRenderingContext2D): void {
    const { w, h: hh, dpr } = this.app;
    drawBackground(ctx, w, hh, dpr, this.app.time);
    const beat = this.app.audio.musicBeat() ?? this.localBeat;
    const pos = trackPosition(this.track, Math.max(0, beat));
    if (pos.index !== this.shownSection) this.showFormula(pos.index);
    const { section, fns } = this.track.sections[pos.index];

    // The whole menu is a sheet of graph paper; the music draws itself on it,
    // full width, from x = -8 (left edge) to x = 8 (right edge).
    const half = SECTION_SPAN / 2;
    const sx = (x: number) => ((x + half) / SECTION_SPAN) * w;
    const top = Math.max(hh * 0.6, 440);
    // on a phone the credits line sits under the music formulas
    const bottom = hh - FORMULA_H - 8 - (w <= 600 ? 18 : 0);
    const unitY = Math.max(2, (bottom - top) / 50);
    const zeroY = bottom - 16 * unitY;
    const sy = (v: number) => zeroY - v * unitY;

    ctx.save();
    const cell = w / SECTION_SPAN / 2;
    ctx.lineWidth = 1;
    ctx.beginPath();
    for (let x = 0; x <= w; x += cell) {
      ctx.moveTo(Math.round(x) + 0.5, 0);
      ctx.lineTo(Math.round(x) + 0.5, hh);
    }
    for (let y = zeroY % cell; y <= hh; y += cell) {
      ctx.moveTo(0, Math.round(y) + 0.5);
      ctx.lineTo(w, Math.round(y) + 0.5);
    }
    ctx.strokeStyle = '#e8e6df';
    ctx.stroke();
    ctx.beginPath();
    for (let x = -half + 1; x < half; x++) {
      if (x === 0) continue;
      ctx.moveTo(Math.round(sx(x)) + 0.5, zeroY - 4);
      ctx.lineTo(Math.round(sx(x)) + 0.5, zeroY + 4);
    }
    ctx.moveTo(0, Math.round(zeroY) + 0.5);
    ctx.lineTo(w, Math.round(zeroY) + 0.5);
    ctx.strokeStyle = '#8a877f';
    ctx.stroke();

    const cur = pos.x;
    // play head
    ctx.strokeStyle = 'rgba(29,29,31,0.18)';
    ctx.beginPath();
    ctx.moveTo(Math.round(sx(cur)) + 0.5, top - 20);
    ctx.lineTo(Math.round(sx(cur)) + 0.5, bottom);
    ctx.stroke();

    // Fixed sampling grid (two points per pixel): the samples do not move from one frame
    // to the next, so steep parts like the kick drops stay still instead of shimmering.
    const N = Math.max(400, Math.floor(w * 2));
    const steps = Math.floor(((cur + half) / SECTION_SPAN) * N);
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';
    ctx.lineWidth = 2;
    section.voices.forEach((voice, vi) => {
      const color = VOICE_COLORS[voice.kind];
      if (!color) return;
      const fn = fns[vi];
      ctx.beginPath();
      let pen = false;
      let last = 0;
      for (let i = 0; i <= steps + 1; i++) {
        const x = i > steps ? cur : -half + (i / N) * SECTION_SPAN;
        const val = fn(x);
        if (!Number.isFinite(val)) {
          pen = false;
          continue;
        }
        const y = sy(val);
        if (pen && Math.abs(y - last) > 6 * unitY) pen = false;
        if (pen) ctx.lineTo(sx(x), y);
        else ctx.moveTo(sx(x), y);
        pen = true;
        last = y;
      }
      ctx.strokeStyle = color;
      ctx.globalAlpha = voice.kind === 'kick' ? 0.6 : 0.85;
      ctx.stroke();
      ctx.globalAlpha = 1;
      const val = fn(cur);
      if (Number.isFinite(val)) {
        ctx.fillStyle = color;
        ctx.beginPath();
        ctx.arc(sx(cur), sy(val), 4, 0, Math.PI * 2);
        ctx.fill();
      }
    });
    ctx.restore();
  }
}
