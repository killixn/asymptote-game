// Options : volumes, tremblement de l'écran, remise à zéro.

import type { App, Screen } from '../app';
import type { Settings } from '../game/progress';
import { drawBackground } from '../render/draw';
import { h } from '../ui/dom';
import { MenuScreen } from './menu';
import { getLang, setLang, t, type Lang } from '../i18n';

export class SettingsScreen implements Screen {
  constructor(private app: App) {}

  enter(): void {
    const save = this.app.save;
    const slider = (key: 'music' | 'sfx' | 'tone', label: string, help: string) => {
      const out = h('span', { class: 'slider-val' }, `${Math.round(save.settings[key] * 100)}%`);
      const input = h('input', {
        type: 'range',
        min: '0',
        max: '100',
        value: String(Math.round(save.settings[key] * 100)),
        oninput: (e: Event) => {
          const v = Number((e.target as HTMLInputElement).value) / 100;
          out.textContent = `${Math.round(v * 100)}%`;
          save.updateSettings({ [key]: v } as Partial<Settings>);
          this.app.audio.setVolumes(save.settings);
        },
        onchange: () => this.app.audio.sfx(key === 'tone' ? 'hint' : 'click'),
      });
      return h('label', { class: 'setting' }, h('div', null, h('b', null, label), h('small', null, help)), input, out);
    };
    const shake = h('input', {
      type: 'checkbox',
      checked: save.settings.shake,
      onchange: (e: Event) => save.updateSettings({ shake: (e.target as HTMLInputElement).checked }),
    });
    this.app.ui.append(
      h(
        'div',
        { class: 'screen settings' },
        h(
          'div',
          { class: 'card settings-card' },
          h(
            'header',
            { class: 'page-head' },
            h('button', { class: 'icon-btn', onclick: () => this.app.go(new MenuScreen(this.app)) }, '←'),
            h('h1', null, t('Settings')),
          ),
          slider('music', t('Music'), t('The tracks, also written as functions.')),
          slider('tone', t('Function sound'), t('The pitch follows y during a shot.')),
          slider('sfx', t('Effects'), t('Explosions, targets, hints...')),
          h(
            'label',
            { class: 'setting' },
            h('div', null, h('b', null, t('Screen shake')), h('small', null, t('On explosions.'))),
            shake,
          ),
          h(
            'label',
            { class: 'setting' },
            h('div', null, h('b', null, t('Language')), h('small', null, t('Menus, levels and guides.'))),
            h(
              'select',
              {
                onchange: (e: Event) => {
                  const l = (e.target as HTMLSelectElement).value as Lang;
                  save.updateSettings({ lang: l });
                  setLang(l);
                  this.app.go(new SettingsScreen(this.app));
                },
              },
              h('option', { value: 'en', selected: getLang() === 'en' }, 'English'),
              h('option', { value: 'fr', selected: getLang() === 'fr' }, 'Français'),
            ),
          ),
          h(
            'div',
            { class: 'row' },
            h(
              'button',
              {
                class: 'btn danger',
                onclick: () => {
                  if (confirm(t('Erase all your stars? Your own levels are kept.'))) {
                    save.resetProgress();
                    this.app.audio.sfx('lose');
                  }
                },
              },
              t('Reset progress'),
            ),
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
