<div align="center">

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="brand/readme/logo-dark.png">
  <img src="brand/readme/logo-light.png" alt="Asymptote" width="420">
</picture>

**Close is not a hit.**

A math puzzle shooter on graph paper: write y = f(x) to bend your shot around rocks and walls and through every target.

[![Play in your browser](https://img.shields.io/badge/%E2%96%B6_Play-asymptote--game.pages.dev-d23c3c?style=for-the-badge)](https://asymptote-game.pages.dev)

[![TypeScript](https://img.shields.io/badge/TypeScript-7-3178c6?logo=typescript&logoColor=white)](https://www.typescriptlang.org)
[![Vite](https://img.shields.io/badge/Vite-8-646cff?logo=vite&logoColor=white)](https://vite.dev)
[![Canvas 2D](https://img.shields.io/badge/Canvas-2D-1d1d1f)](https://developer.mozilla.org/docs/Web/API/Canvas_API)
[![KaTeX](https://img.shields.io/badge/KaTeX-0.19-008080)](https://katex.org)
[![Vitest](https://img.shields.io/badge/tested_with-Vitest-6e9f18?logo=vitest&logoColor=white)](#development)
[![Languages](https://img.shields.io/badge/lang-EN_%7C_FR-d23c3c)](#features)
[![License: MIT](https://img.shields.io/badge/license-MIT-555)](LICENSE)

<a href="https://asymptote-game.pages.dev"><img src="brand/readme/level.png" alt="A level of Asymptote: a fading wave threads between rocks to hit four targets" width="860"></a>

</div>

## How it plays

Play it in your browser at **[asymptote-game.pages.dev](https://asymptote-game.pages.dev)**, nothing to install.

Your cannon sits on the y-axis. You type a function, press Enter, and the bullet flies along its graph from left to right. Hit every target and avoid the rocks and walls. The fewer shots you use, the more stars you get.

You don't aim with an angle or a power bar. You aim with the shape of the curve: its slope, its peak, its period, where it starts. Each world teaches one family of functions, and every level is built so that it can only be solved with the idea it teaches.

## Features

- **Arcade**: 40 levels in 6 worlds, each ending with a turn-based boss.

  | World | Functions |
  |---|---|
  | 1. Straight Lines | `y = ax + b`, slope as Δy / Δx, line through two points |
  | 2. Curves | parabolas (roots, vertex), `\|x\|`, `sqrt(x)` |
  | 3. Waves | `sin`, `cos`, amplitude, period, phase shift |
  | 4. Growth | `2^x`, `ln`, half-life, bell curve |
  | 5. Powers & Pieces | `x^3`, `1/x` and its asymptote, `min`, `max` |
  | 6. Combinations | `f + g`, `f × g`, `max(0, f)`, wave packets |

- **Bosses**: they never move while your bullet is in the air. Between shots they move to a position shown in dashed lines, change the arena at each phase, and regrow their weak points unless a single shot hits them all.
- **Aiming dial**: while you type it shows where and how steeply the shot will start; in flight its needle follows the slope under the bullet, with x, f(x) and f'(x); after a miss it reads your curve at the x of the nearest target against the target's height, until you change the formula. It also says what your curve does where the bullet flies: its peak or low point, the period and amplitude of a wave, where it crosses the axis. These describe your formula, never the solution. On a phone it is left out of the levels, where the map says it all, and becomes one line above the formula in Training.
- **Guides and hints**: an interactive guide with sliders for each new idea, and three hints per level that guide your reasoning (which shape, which method, which numbers to read off the grid) before the answer is offered.
- **Golf**: clear a level with as few characters as possible. Your Arcade formulas count too.
- **Daily challenge**: a new generated level every day, the same for everyone, with no hints and no solution. It is where the real challenge is, the Arcade being made to learn: the week gets harder day by day, from a warm-up on Monday with the shapes of the first worlds to an expert challenge on Sunday. Past Monday come growth and decay, cubics, tents, bells, waves on a slope or clipped, then waves that grow, fade or bounce, wave packets and sums of two waves, with more targets, smaller ones, narrow gates across the map and rocks close to the curve. The difficulty shows on the home screen, in the briefing and in the shared result. One try a day, as in the daily word games: every shot counts, even after leaving, and there is no restart. Once cleared, the challenge opens on your result, ready to share as a short text without the formulas (with your streak from the second day in a row), with the time left before the next one, and your statistics: challenges won, current and best streak, and the shots each one took plotted on graph paper like the map, with today's result marked by a target; it can be practised again, but practice runs are not counted or shared. The home screen shows under its button whether today's challenge is to play, in progress or done. Someone who opens a shared result's link without ever having played lands on a short welcome first: they can learn on the first level (it brings them back to the challenge), or play the challenge straight away.
- **Training**: a free graph to try any function.
- **Achievements**: 33 goals for every kind of player, from the first clear to 100 % in Golf mode, with progress bars, a graph-paper badge where a curve hits the target once unlocked, a popup and a jingle when one unlocks, and 5 hidden ones. A level cleared after showing the solution still opens the next one, but earns no achievement, medal or golf score. The second tab is the function collection: a page for every family of functions you've used to hit a target, with your formula.
- **Level editor**: laid out like a level. Place targets, rocks and walls, with undo and redo, duplicate (Ctrl+D) and arrow keys to move them. The solution is drawn on the map and checked as you type, and a button looks for a simpler shape (a constant, a line, a parabola...) that would clear your level too. Test it, then share it with a link or export it to a file: both need a solution that clears the level, so every shared level can be done.
- **Music made of functions**: every voice of the soundtrack is a curve y = f(x). The music keeps playing between screens and speeds up in decisive moments. Your bullet plays notes of the current chord as it flies.
- **Phones and tablets**: one site for every screen. In a level on a phone, the map gets all the room left by the console: it shows the level from the cannon to its last object rather than the whole world, so everything is larger, and its numbers never go below a readable size. The briefing is a card over the map, shown when the level starts and with the i button, which leaves as soon as you type, fire or touch the map; the parameters sit just above the formula. Held upright, the map sits on top of the console; held sideways, it takes the left and the console the right. In Training the panel folds into a bar above the console. A math keypad (digits, x, operators, a page of functions) stands in for the phone's keyboard, and its abc key brings the letters back. Pinch the map to zoom, drag it to move around, double tap to see the whole map again. The menus, pages and level editor fit phones too: in the editor the tools sit in a row above the map, and the panel folds into a bar below it.
- **Keyboard shortcuts**: press ? (or the ? button at the top) in a level, in Training or in the editor to list the shortcuts of that screen.
- **English and French**, chosen on the home screen.

<div align="center">
<img src="brand/readme/boss.png" alt="The Composer, the boss of world 6" width="49%">
<img src="brand/readme/guide.png" alt="An interactive guide with sliders" width="49%">
</div>

## Writing functions

You type `y = ` followed by any expression in `x`. The input shows a live preview of your formula as you type.

| Write | Means |
|---|---|
| `+ - * / ^` | usual operators; `2x`, `3sin(x)` and `(x - 1)(x + 2)` multiply implicitly |
| `sin cos tan cot asin acos atan sinh cosh tanh` | trigonometry, in radians |
| `exp ln log sqrt cbrt abs` | `log(x)` is base 10, `log(x, b)` is base b; `\|x\|` also works |
| `floor ceil round sign frac mod(a, b)` | rounding and remainders |
| `min(a, b, ...) max(a, b, ...)` | pieces of curves |
| `if(cond, a, b)` | `a` where the condition holds, `b` elsewhere; chain it: `if(x < 4, a, x < 8, b, c)` |
| `pi e tau` | constants |

Single letters such as `a`, `h` or `k` become sliders in Arcade: `a(x - h)^2 + k` gives three of them, and you can tune the curve before you fire.

```text
y = 0.5x - 4                      a line: slope 1/2, starts at -4
y = -0.1(x - 8)^2 + 4             a parabola with its vertex at (8 ; 4)
y = 4*2^(-x/4)cos(2pi x/8)        a wave that halves every 4 units
```

## Development

You need Node.js 20.19 or later.

```bash
npm install
npm run dev
```

| Command | What it does |
|---|---|
| `npm run dev` | starts the game at http://localhost:5173 |
| `npm run build` | type-checks and builds a static site into `dist/` |
| `npm test` | runs the tests: parser, shot simulation, every level's solution, music, translations |
| `npm run analyze [-- ids]` | the level design checker (see below) |
| `npm run render-music [-- main\|boss\|boss-final\|calm]` | renders the soundtrack to a WAV file in `audio-preview/` |

The game is a static web app with no backend and no dependencies at runtime besides KaTeX and two fonts. Formulas go through a hand-written parser and compiler, never `eval`. Progress is saved in `localStorage`. A daily level is handed to the game, and cached for the day, without its hidden function: the game never shows it, so it is not one look at the saved data away (anyone can still run the generator, whose code is public, as with the early daily word games). KaTeX is loaded apart, once the menu is up, which halves the code to download before the first screen; a formula written before it arrives shows as plain text and is redrawn.

### Level design checks

`npm run analyze` (and a test that runs with `npm test`) plays every level with families of simpler functions: constants, lines, parabolas, V shapes, square roots and waves, depending on what the player already knows. If a simpler family can clear a level, or a boss shot, the check fails. A world 1 level can never be won with a plain number, and a parabola level can never be won with a line. The daily generator follows the same rule: it places extra rocks where a simpler shape would get through, or draws another level. Past Monday, no simpler family at all may win, and a shape that one of them imitates too well at whole x (a logarithm looks like a root) is left out.

### Project structure

| Folder | Contents |
|---|---|
| `src/math/` | parser, compiler to JS functions, LaTeX output |
| `src/game/` | levels, bosses, shot simulation, shortcut checker, daily generator and statistics, achievements, curve properties, save data |
| `src/render/` | canvas drawing: grid, curves, targets, bosses, particles |
| `src/screens/` | menu, level select, play, training, achievements and function collection, editor, settings |
| `src/audio/` | Web Audio synthesis: music as functions, bullet notes, sound effects |
| `src/i18n/` | French translation of the interface and the levels |
| `scripts/` | level analysis and music rendering |
| `tests/` | Vitest suites |

## Credits

Inspired by [Graphwar](http://www.graphwar.com), the artillery game where you fire along functions. Fonts: [Inter](https://rsms.me/inter/) and [JetBrains Mono](https://www.jetbrains.com/lp/mono/). Math rendering: [KaTeX](https://katex.org).

## License

[MIT](LICENSE)
