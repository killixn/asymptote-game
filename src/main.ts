import '@fontsource/inter/400.css';
import '@fontsource/inter/500.css';
import '@fontsource/inter/600.css';
import '@fontsource/inter/700.css';
import '@fontsource/jetbrains-mono/400.css';
import './styles.css';

import { App } from './app';
import { decodeLevel, LEVEL_HASH, solutionClears } from './game/levelcode';
import { unlockEarned } from './game/achievements';
import { installAchievementPopup } from './ui/achievement-popup';
import { t } from './i18n';
import { openDailyLink, playCustom } from './screens/levelselect';
import { MenuScreen } from './screens/menu';
import { loadTex } from './ui/tex';

const canvas = document.getElementById('game') as HTMLCanvasElement;
const ui = document.getElementById('ui') as HTMLElement;
const app = new App(canvas, ui);
installAchievementPopup(app);
app.go(new MenuScreen(app));
// the menu has no formula: KaTeX comes once it is up
if ('requestIdleCallback' in window) requestIdleCallback(() => void loadTex(), { timeout: 1500 });
else setTimeout(() => void loadTex(), 300);

// Links that players share open their target directly; the hash is then
// cleared, so that reloading the page comes back to the menu.
const link = location.hash.slice(1);
if (link) {
  history.replaceState(null, '', location.pathname + location.search);
  // the daily level takes a moment to build: let the menu show first
  if (link === 'daily') setTimeout(() => openDailyLink(app), 50);
  else if (link.startsWith(LEVEL_HASH)) {
    try {
      const level = decodeLevel(link.slice(LEVEL_HASH.length));
      // the editor shares only cleared levels: a link made by hand must be too
      if (!solutionClears(level)) throw new Error('not cleared');
      // kept in "My levels", unless the player already has it (their own link)
      if (!app.save.custom.some((l) => l.id === level.id)) {
        app.save.saveCustom(level);
        unlockEarned(app.save, ['shared-play']);
      }
      playCustom(app, level);
    } catch {
      setTimeout(() => alert(t('This level link is broken or incomplete.')), 50);
    }
  }
}
