// Options, laid out like the other pages: sound, game, language and save.

import type { App, Screen } from '../app';
import { SPEEDS, type Settings, type TraceMode } from '../game/progress';
import { drawBackground } from '../render/draw';
import { h } from '../ui/dom';
import { MenuScreen } from './menu';
import { getLang, setLang, t, type Lang } from '../i18n';

/** A setting: what it is on the left, how to change it on the right. */
const row = (label: string, help: string, control: HTMLElement) =>
  h('div', { class: 'opt-row' }, h('div', { class: 'opt-text' }, h('b', null, label), h('small', null, help)), control);

const section = (title: string, ...rows: HTMLElement[]) =>
  h('section', { class: 'opt-section' }, h('div', { class: 'world-head' }, h('h2', null, title)), h('div', { class: 'opt-card' }, ...rows));

export class SettingsScreen implements Screen {
  constructor(private app: App) {}

  enter(): void {
    const save = this.app.save;
    const set = (s: Partial<Settings>) => save.updateSettings(s);

    const slider = (key: 'music' | 'sfx' | 'tone') => {
      const pct = (v: number) => `${Math.round(v * 100)}%`;
      const out = h('span', { class: 'opt-val' }, pct(save.settings[key]));
      const input = h('input', {
        type: 'range',
        min: '0',
        max: '100',
        value: String(Math.round(save.settings[key] * 100)),
        oninput: (e: Event) => {
          const v = Number((e.target as HTMLInputElement).value) / 100;
          out.textContent = pct(v);
          set({ [key]: v } as Partial<Settings>);
          this.app.audio.setVolumes(save.settings);
        },
        onchange: () => this.app.audio.sfx(key === 'tone' ? 'hint' : 'click'),
      });
      return h('div', { class: 'opt-slider' }, input, out);
    };

    /** A row of choices, the current one dark; picking one saves it at once. */
    const choice = <T,>(options: [T, string][], current: T, pick: (v: T) => void) => {
      const buttons: HTMLButtonElement[] = options.map(([v, label]) =>
        h(
          'button',
          {
            class: v === current ? 'on' : '',
            onclick: (e: Event) => {
              buttons.forEach((b) => b.classList.remove('on'));
              (e.currentTarget as HTMLElement).classList.add('on');
              this.app.audio.sfx('click');
              pick(v);
            },
          },
          label,
        ),
      );
      return h('div', { class: 'seg', role: 'group' }, ...buttons);
    };
    const onOff = (current: boolean, pick: (v: boolean) => void) =>
      choice<boolean>(
        [
          [true, t('On')],
          [false, t('Off')],
        ],
        current,
        pick,
      );

    const status = h('p', { class: 'opt-status muted' });
    const say = (msg: string) => (status.textContent = msg);
    const fileInput = h('input', { type: 'file', accept: '.json,application/json', style: { display: 'none' } });
    fileInput.addEventListener('change', () => {
      const file = fileInput.files?.[0];
      fileInput.value = '';
      if (!file) return;
      file.text().then(
        (txt) => {
          if (!confirm(t('Replace your current progress with this save?'))) return;
          try {
            save.importData(txt);
          } catch {
            return say(t('This file is not an Asymptote save.'));
          }
          setLang(save.settings.lang ?? getLang());
          this.app.audio.setVolumes(save.settings);
          this.app.go(new SettingsScreen(this.app));
        },
        () => say(t('Could not read the file.')),
      );
    });

    const exportSave = () => {
      const blob = new Blob([save.exportData()], { type: 'application/json' });
      const a = h('a', { href: URL.createObjectURL(blob), download: 'asymptote-save.json' });
      a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 1000);
      say(t('Save downloaded: asymptote-save.json'));
    };

    const speedLabel: Record<number, string> = { 1: t('Normal'), 1.6: t('Fast'), 2.5: t('Very fast') };
    const traces: [TraceMode, string][] = [
      ['last1', t('Last one')],
      ['last3', t('Last 3')],
      ['all', t('All')],
      ['none', t('None')],
    ];

    this.app.ui.append(
      h(
        'div',
        { class: 'screen levels settings-page' },
        h(
          'header',
          { class: 'page-head' },
          h('button', { class: 'icon-btn', title: t('Menu'), onclick: () => this.app.go(new MenuScreen(this.app)) }, '←'),
          h('h1', null, t('Settings')),
        ),
        h(
          'div',
          { class: 'levels-scroll' },
          h(
            'div',
            { class: 'opt-column' },
            section(
              t('Sound'),
              row(t('Music'), t('The tracks, also written as functions.'), slider('music')),
              row(t('Function sound'), t('Notes that follow the bullet during a shot.'), slider('tone')),
              row(t('Effects'), t('Explosions, targets, hints...'), slider('sfx')),
            ),
            section(
              t('Game'),
              row(
                t('Language'),
                t('Menus, levels and guides.'),
                choice<Lang>(
                  [
                    ['en', 'English'],
                    ['fr', 'Français'],
                  ],
                  getLang(),
                  (l) => {
                    set({ lang: l });
                    setLang(l);
                    this.app.go(new SettingsScreen(this.app));
                  },
                ),
              ),
              row(
                t('Bullet speed'),
                t('How fast the bullet flies along your curve. Enter during a shot still speeds it up.'),
                choice(
                  SPEEDS.map((s): [number, string] => [s, speedLabel[s]]),
                  save.settings.speed,
                  (v) => set({ speed: v }),
                ),
              ),
              row(t('Ghost traces'), t('Your previous shots, drawn faintly. Also with Alt+T during a level.'), choice(traces, save.settings.traces, (v) => set({ traces: v }))),
              row(t('Guides'), t('Open the guide of a new idea by itself, the first time.'), onOff(save.settings.autoGuides, (v) => set({ autoGuides: v }))),
              row(t('Screen shake'), t('On explosions.'), onOff(save.settings.shake, (v) => set({ shake: v }))),
            ),
            section(
              t('Save data'),
              row(
                t('Back up'),
                t('Your progress is kept in this browser only. Download it, or load it on another computer.'),
                h(
                  'div',
                  { class: 'opt-buttons' },
                  h('button', { class: 'btn small', onclick: exportSave }, t('Export')),
                  h('button', { class: 'btn small', onclick: () => fileInput.click() }, t('Import')),
                  fileInput,
                ),
              ),
              row(
                t('Guides seen'),
                t('Mark every guide as new again.'),
                h(
                  'button',
                  {
                    class: 'btn small',
                    onclick: () => {
                      save.resetGuides();
                      say(t('Every guide is new again.'));
                    },
                  },
                  t('Show them again'),
                ),
              ),
              row(
                t('Reset progress'),
                t('Stars, golf scores, medals and notebook. Your settings and your own levels are kept.'),
                h(
                  'button',
                  {
                    class: 'btn small danger',
                    onclick: () => {
                      if (!confirm(t('Erase your stars, golf scores, medals and notebook? This cannot be undone.'))) return;
                      save.resetProgress();
                      this.app.audio.sfx('lose');
                      say(t('Progress erased.'));
                    },
                  },
                  t('Reset'),
                ),
              ),
            ),
            status,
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
