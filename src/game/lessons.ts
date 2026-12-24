// Short interactive tutorials. Each step shows a formula with one or two
// parameters ({a}, {h}…) that the player moves with sliders, on a small graph.
// They pop up the first time a level needs a new kind of function, and stay
// available from the level's side panel and from the Training screen.

export interface LessonParam {
  name: string;
  label: string;
  min: number;
  max: number;
  step: number;
  value: number;
}

export interface LessonStep {
  /** Explanation; `code` is shown in monospace. */
  text: string;
  /** Formula with {name} placeholders replaced by the slider values. */
  template: string;
  /** Method steps: a rule to reuse on any level, shown highlighted above the text. */
  method?: string;
  params: LessonParam[];
  /** A reference curve drawn dashed, to compare (e.g. |x| before shifting it). */
  base?: string;
  /** Points to mark, computed from the parameter values. */
  points?: (p: Record<string, number>) => [number, number, string][];
  /** Dashed measuring segments (x1, y1, x2, y2, label): what to read on the grid. */
  marks?: (p: Record<string, number>) => [number, number, number, number, string][];
  view?: { xMin: number; xMax: number; yMin: number; yMax: number };
}

export interface Lesson {
  id: string;
  title: string;
  steps: LessonStep[];
}

const P = (name: string, label: string, min: number, max: number, step: number, value: number): LessonParam => ({
  name,
  label,
  min,
  max,
  step,
  value,
});

export const LESSONS: Lesson[] = [
  {
    id: 'slope',
    title: 'Lines and slope',
    steps: [
      {
        text: 'The number in front of `x` is the slope: for every step of 1 to the right, the line goes up by `a`.',
        template: '{a}x',
        params: [P('a', 'slope a', -2, 2, 0.05, 0.5)],
        points: (p) => [[1, p.a, '(1, a)']],
      },
      {
        text: 'A negative slope goes down. Small numbers give gentle slopes: `x/3` is the same as `0.333x`.',
        template: '{a}x',
        params: [P('a', 'slope a', -2, 2, 0.05, -0.3)],
      },
      {
        method: 'slope = rise / run',
        text: 'To reach a point from the cannon, read on the grid how far it is to the right (the run) and how far up or down (the rise). The slope is rise / run. Type it as a fraction: the game does the division.',
        template: '({b}/{a})x',
        params: [P('b', 'rise', -5, 5, 0.5, 4), P('a', 'run', 1, 16, 1, 8)],
        points: (p) => [[p.a, p.b, 'target']],
        marks: (p) => [
          [0, 0, p.a, 0, 'run'],
          [p.a, 0, p.a, p.b, 'rise'],
        ],
      },
    ],
  },
  {
    id: 'start',
    title: 'Starting height f(0)',
    steps: [
      {
        text: '`f(0)` is where the curve crosses the vertical axis. If it is not 0, the cannon first slides up or down to it, then fires. A plain number is a flat line.',
        template: '{b}',
        params: [P('b', 'height b', -5, 5, 0.25, 2)],
        points: (p) => [[0, p.b, 'f(0)']],
      },
      {
        text: 'Both together: in `y = a*x + b`, `b` is the start `f(0)` and `a` the slope.',
        template: '{a}x + {b}',
        params: [P('a', 'slope a', -1, 1, 0.05, 0.25), P('b', 'start b', -5, 5, 0.25, 2)],
        points: (p) => [[0, p.b, 'f(0) = b']],
      },
      {
        method: 'y = (rise / run) x + start',
        text: 'Starting somewhere else? Measure rise and run from the START point, not from 0. With two targets, measure from one to the other, then walk back to x = 0 to find the start.',
        template: '({r}/{a})x + {b}',
        params: [P('r', 'rise', -5, 5, 0.5, -2), P('a', 'run', 1, 16, 1, 10), P('b', 'start', -4, 4, 0.5, 2)],
        points: (p) => [[p.a, p.b + p.r, 'target']],
        marks: (p) => [
          [0, p.b, p.a, p.b, 'run'],
          [p.a, p.b, p.a, p.b + p.r, 'rise'],
        ],
      },
    ],
  },
  {
    id: 'bump',
    title: 'Parabolas',
    steps: [
      {
        text: '`x^2` makes a U: flat at the bottom, steeper and steeper. A small number in front widens it, a minus sign turns it into a hill.',
        template: '{a}x^2',
        params: [P('a', 'a', -0.5, 0.5, 0.01, 0.1)],
      },
      {
        text: 'A hill that starts at 0 and lands at `w`: `y = -a*x(x - w)`. It is 0 at both ends and its top is halfway, at `x = w/2`.',
        template: '-{a}x(x - {w})',
        params: [P('w', 'landing w', 2, 20, 0.5, 10), P('a', 'height a', 0.02, 0.4, 0.01, 0.1)],
        points: (p) => [
          [0, 0, '0'],
          [p.w, 0, 'w'],
        ],
      },
      {
        text: 'To put the top exactly at the point (h, k): `y = -a(x - h)^2 + k`.',
        template: '-{a}(x - {h})^2 + {k}',
        params: [P('h', 'top x = h', 0, 16, 0.5, 8), P('k', 'top y = k', -4, 5, 0.25, 3), P('a', 'a', 0.02, 0.5, 0.01, 0.1)],
        points: (p) => [[p.h, p.k, '(h, k)']],
      },
      {
        method: 'a = drop / distance^2',
        text: 'How steep? From the top, go a distance `d` to the side: the curve has moved by `a*d*d`. So read the distance and the drop on the grid: a = drop / distance^2.',
        template: '-({f}/{d}^2)(x - {h})^2 + {k}',
        params: [P('f', 'drop', 0.5, 8, 0.5, 2), P('d', 'distance', 1, 10, 1, 4), P('h', 'top x', 0, 12, 1, 6), P('k', 'top y', -2, 5, 0.5, 4)],
        points: (p) => [
          [p.h, p.k, 'top'],
          [p.h + p.d, p.k - p.f, 'target'],
        ],
        marks: (p) => [
          [p.h, p.k, p.h + p.d, p.k, 'distance'],
          [p.h + p.d, p.k, p.h + p.d, p.k - p.f, 'drop'],
        ],
      },
    ],
  },
  {
    id: 'abs',
    title: 'Absolute value: a V',
    steps: [
      {
        text: '`|x|` (or `abs(x)`) makes a V with its tip at 0: it is x on the right and -x on the left.',
        template: '|x - {h}|',
        params: [P('h', 'tip h', 0, 14, 0.5, 6)],
        points: (p) => [[p.h, 0, 'tip']],
      },
      {
        method: 'each arm is a line: a = rise / run from the tip',
        text: 'In `a|x - h| + k`, the tip is at (h, k) and both arms are straight lines of slope `a`. Read the slope from the tip to a target, as in World 1.',
        template: '({r}/{d})|x - {h}| + {k}',
        params: [P('r', 'rise', -5, 6, 0.5, 3), P('d', 'run', 1, 10, 1, 6), P('h', 'tip x', 2, 14, 1, 8), P('k', 'tip y', -4, 3, 0.5, -2)],
        points: (p) => [
          [p.h, p.k, 'tip'],
          [p.h + p.d, p.k + p.r, 'target'],
        ],
        marks: (p) => [
          [p.h, p.k, p.h + p.d, p.k, 'run'],
          [p.h + p.d, p.k, p.h + p.d, p.k + p.r, 'rise'],
        ],
      },
    ],
  },
  {
    id: 'shift',
    title: 'Moving a curve',
    steps: [
      {
        text: 'Write `(x - h)` instead of `x` to move any curve `h` units to the RIGHT. `(x + h)` moves it to the left.',
        template: '|x - {h}|',
        base: '|x|',
        params: [P('h', 'right by h', -3, 14, 0.5, 6)],
        points: (p) => [[p.h, 0, 'h']],
      },
      {
        text: 'Add a number at the end to move the curve UP, subtract to move it down.',
        template: '|x - {h}| + {k}',
        base: '|x|',
        params: [P('h', 'right by h', -3, 14, 0.5, 6), P('k', 'up by k', -5, 5, 0.25, -1)],
        points: (p) => [[p.h, p.k, '(h, k)']],
      },
      {
        text: 'It works with every function. A wave moved to the right: `sin(2pi (x - h)/8)`.',
        template: '2sin(2pi (x - {h})/8)',
        base: '2sin(2pi x/8)',
        params: [P('h', 'right by h', 0, 8, 0.5, 2)],
      },
    ],
  },
  {
    id: 'sqrt',
    title: 'Square root',
    steps: [
      {
        text: '`sqrt(x)` starts at 0, rises fast, then slower and slower. Multiply it to go higher. Good landmarks: sqrt(4) = 2, sqrt(9) = 3, sqrt(16) = 4.',
        template: '{a}sqrt(x)',
        params: [P('a', 'a', 0.2, 3, 0.05, 1.5)],
        points: (p) => [[16, 4 * p.a, 'x = 16']],
      },
      {
        text: '`sqrt(x - h)` only starts at `x = h`. Before that it is undefined, and a bullet there would explode.',
        template: 'sqrt(x - {h})',
        params: [P('h', 'start h', -2, 10, 0.5, 3)],
        points: (p) => [[p.h, 0, 'h']],
      },
    ],
  },
  {
    id: 'waves',
    title: 'Waves: sin and cos',
    steps: [
      {
        text: '`sin(2pi x/T)` makes one full wave every `T` units: up to 1, down to -1, back to 0. `T` is the period.',
        template: 'sin(2pi x/{T})',
        params: [P('T', 'period T', 2, 20, 1, 8)],
        marks: (p) => [[p.T / 4, 1, (5 * p.T) / 4, 1, 'T']],
      },
      {
        text: '`A*sin(2pi x/T)` waves between `-A` and `A`. `A` is the amplitude: the height of a top.',
        template: '{A}sin(2pi x/8)',
        params: [P('A', 'amplitude A', 0.5, 5, 0.5, 3)],
      },
      {
        text: '`cos` is the same wave, shifted: it starts at its top, `cos(0) = 1`. Use `-cos` to start at the bottom.',
        template: '{A}cos(2pi x/8)',
        base: '{A}sin(2pi x/8)',
        params: [P('A', 'amplitude A', -4, 4, 0.5, 2.5)],
      },
      {
        method: 'y = A sin(2pi x / T)',
        text: 'Read two things on the grid: the height of a top (`A`) and the distance from a top to the next (`T`). From a top to the next bottom is half a period.',
        template: '{A}sin(2pi x/{T})',
        params: [P('A', 'height A', 0.5, 5, 0.5, 3), P('T', 'period T', 3, 14, 1, 8)],
        marks: (p) => [
          [p.T / 4, p.A, (5 * p.T) / 4, p.A, 'T'],
          [p.T / 4, 0, p.T / 4, p.A, 'A'],
        ],
      },
    ],
  },
  {
    id: 'pieces',
    title: 'Pieces: min, max, if',
    steps: [
      {
        text: '`max(0, a(x - c))` stays at 0 while the line is negative, then follows it: flat, then rising from `x = c`.',
        template: 'max(0, {a}(x - {c}))',
        params: [P('c', 'change at c', 0, 16, 0.5, 6), P('a', 'slope a', 0.1, 1.5, 0.05, 0.5)],
        points: (p) => [[p.c, 0, 'c']],
      },
      {
        text: '`min(a*x, c)` climbs, then stays at `c`: `min` keeps the lower of the two, `max` the higher. `if(x < c, A, B)` also switches curves, but if A and B do not meet at c, the curve jumps and the bullet explodes.',
        template: 'min(0.5x, {c})',
        params: [P('c', 'ceiling c', -2, 6, 0.25, 3)],
      },
      {
        method: 'min of two lines = a roof, its top is where they cross',
        text: 'Build each side of the shape as a line, with rise / run, then join them: `min` keeps the lower one (a roof), `max` the higher one (a valley).',
        template: 'min({a}x, {b} - {c}(x - 10))',
        base: '{a}x',
        params: [P('a', 'left slope', 0.1, 1, 0.05, 0.4), P('b', 'right line at x = 10', -2, 6, 0.5, 3), P('c', 'right slope down', 0.1, 1.5, 0.05, 0.6)],
        points: (p) => {
          const x = (p.b + 10 * p.c) / (p.a + p.c);
          return [[x, p.a * x, 'corner']];
        },
        marks: (p) => {
          const x = (p.b + 10 * p.c) / (p.a + p.c);
          return [[x, 0, x, p.a * x, 'lines cross']];
        },
      },
    ],
  },
  {
    id: 'exp',
    title: 'Exponential growth',
    steps: [
      {
        method: '2^(x/d) doubles every d',
        text: '`2^(x/d)` starts at 1 and doubles every `d` units: 1, 2, 4, 8... Slow at first, then faster and faster. Subtract a number to move it down.',
        template: '2^(x/{d}) - {k}',
        params: [P('d', 'doubles every d', 1, 8, 0.5, 4), P('k', 'down by k', 0, 4, 0.5, 1)],
        points: (p) => [
          [p.d, 2 - p.k, '2'],
          [2 * p.d, 4 - p.k, '4'],
        ],
        marks: (p) => [
          [0, 1 - p.k, p.d, 1 - p.k, 'd'],
          [p.d, 2 - p.k, 2 * p.d, 2 - p.k, 'd'],
        ],
      },
      {
        text: '`exp(x)` is the same idea with the number e = 2.72 instead of 2: it is multiplied by e at each step of 1. It is THE exponential of mathematics.',
        template: 'exp(x/{s})',
        base: '2^(x/{s})',
        params: [P('s', 'slowness s', 1, 8, 0.5, 4)],
      },
      {
        method: 'exp(x - h) is 1 at x = h, and e = 2.72 one step later',
        text: 'Use a landmark: `exp(x - h)` is tiny before h, exactly 1 at `x = h`, 2.72 at `h + 1`. Put h where the climb must start.',
        template: 'exp(x - {h})',
        params: [P('h', 'h', 2, 16, 0.5, 10)],
        points: (p) => [
          [p.h, 1, '1'],
          [p.h + 1, Math.E, 'e'],
        ],
        marks: (p) => [[0, 1, p.h, 1, 'h']],
      },
    ],
  },
  {
    id: 'log',
    title: 'Logarithm',
    steps: [
      {
        text: 'The logarithm `ln` undoes the exponential: it climbs fast at first, then flattens out. `ln(x + 1)` starts at 0. Landmarks: ln(10) = 2.3, ln(20) = 3.',
        template: '{a}ln(x + 1)',
        params: [P('a', 'height a', 0.25, 3, 0.05, 1)],
        base: 'sqrt(x)',
        points: (p) => [[19, p.a * Math.log(20), 'x = 19']],
      },
      {
        text: '`ln(x)` is not defined at 0 or below, so shift it: `ln(x + c)`. A small `c` makes a sharper start.',
        template: 'ln(x + {c})',
        params: [P('c', 'shift c', 0.2, 6, 0.1, 1)],
      },
    ],
  },
  {
    id: 'decay',
    title: 'Decay and half-life',
    steps: [
      {
        method: 'A*2^(-x/d) loses half every d',
        text: 'A negative power turns growth into decay: `A*2^(-x/d)` starts at A and halves every `d` units. It never reaches 0. That `d` is the half-life.',
        template: '{A}*2^(-x/{d})',
        params: [P('A', 'start A', 1, 6, 0.5, 6), P('d', 'half-life d', 0.5, 8, 0.5, 3)],
        points: (p) => [
          [0, p.A, 'A'],
          [p.d, p.A / 2, 'A/2'],
          [2 * p.d, p.A / 4, 'A/4'],
        ],
        marks: (p) => [
          [0, p.A / 2, p.d, p.A / 2, 'd'],
          [p.d, p.A / 4, 2 * p.d, p.A / 4, 'd'],
        ],
      },
      {
        text: 'With e: `A*exp(-x/s)` fades the same way. Add a number to fade toward another height: `+ c` settles on `y = c` instead of 0.',
        template: '{A}exp(-x/{s}) + {c}',
        base: '{c}',
        params: [P('A', 'start A', -4, 6, 0.25, 4), P('s', 'slowness s', 0.5, 8, 0.25, 2), P('c', 'settles at c', -3, 3, 0.25, -1)],
      },
    ],
  },
  {
    id: 'bell',
    title: 'Bell curve',
    steps: [
      {
        text: '`exp(-x^2)` is a bump of height 1 at x = 0, with flat sides: unlike a parabola it lands back on 0 and stays there.',
        template: '{A}exp(-x^2)',
        base: '{A} - x^2',
        params: [P('A', 'height A', 0.5, 5, 0.25, 3)],
        view: { xMin: -6, xMax: 6, yMin: -3, yMax: 6 },
      },
      {
        text: 'Move the top to x = h with `(x - h)`, and widen it by dividing: `A*exp(-((x - h)/w)^2)`. It is almost flat again beyond 2w on each side.',
        template: '{A}exp(-((x - {h})/{w})^2)',
        params: [P('A', 'height A', 0.5, 5, 0.25, 4), P('h', 'top at h', 2, 18, 0.5, 10), P('w', 'width w', 0.5, 6, 0.25, 4)],
        points: (p) => [[p.h, p.A, 'top']],
      },
    ],
  },
  {
    id: 'cubic',
    title: 'Cubic',
    steps: [
      {
        text: '`x^3` keeps its sign: negative on the left, positive on the right. It climbs, goes flat for a moment at 0, then climbs again: an S. That flat point is an inflection point.',
        template: '{a}x^3',
        params: [P('a', 'steepness a', -0.2, 0.2, 0.005, 0.05)],
        view: { xMin: -6, xMax: 6, yMin: -6, yMax: 6 },
      },
      {
        method: 'a = rise / distance^3, from the flat point',
        text: 'Like the parabola top, `a(x - h)^3 + k` puts the flat point at (h, k). From there, go a distance `d` to the side: the curve has moved by `a*d*d*d`.',
        template: '({r}/{d}^3)(x - {h})^3 + {k}',
        params: [P('r', 'rise', -5, 5, 0.5, 4), P('d', 'distance', 2, 10, 1, 8), P('h', 'flat x', 4, 12, 1, 8), P('k', 'flat y', -3, 3, 0.5, 1)],
        points: (p) => [
          [p.h, p.k, 'flat point'],
          [p.h + p.d, p.k + p.r, 'target'],
        ],
        marks: (p) => [
          [p.h, p.k, p.h + p.d, p.k, 'distance'],
          [p.h + p.d, p.k, p.h + p.d, p.k + p.r, 'rise'],
        ],
      },
    ],
  },
  {
    id: 'hyper',
    title: 'Inverse function and asymptote',
    steps: [
      {
        text: '`1/x` is huge near 0 and fades toward 0 far away without reaching it. Never let the bullet cross the point where you divide by 0: shift it, `1/(x + c)`.',
        template: '{k}/(x + {c})',
        params: [P('k', 'top k', 0.5, 6, 0.25, 3), P('c', 'shift c', 0.2, 4, 0.1, 1)],
        points: (p) => [[0, p.k / p.c, 'k / c']],
      },
      {
        text: 'Flip it and lift it: `d - k/(x + c)` climbs toward `y = d` and never touches it. That line is a horizontal asymptote. At x = 0 the curve starts at `d - k/c`.',
        template: '{d} - {k}/(x + {c})',
        base: '{d}',
        params: [P('d', 'ceiling d', -2, 5, 0.25, 3), P('k', 'size k', 0.5, 8, 0.25, 4), P('c', 'shift c', 0.2, 4, 0.1, 1)],
        points: (p) => [[0, p.d - p.k / p.c, 'start']],
      },
    ],
  },
  {
    id: 'sum',
    title: 'Adding two functions',
    steps: [
      {
        text: 'Adding two functions adds their heights at every x. `ax + A*sin(2pi x/8)` is a wave that rides along the line `ax`: the line, dashed, is its middle.',
        template: '{a}x + {A}sin(2pi x/8)',
        base: '{a}x',
        params: [P('a', 'slope a', -0.5, 0.5, 0.05, 0.25), P('A', 'amplitude A', 0, 3, 0.25, 1.5)],
      },
      {
        method: 'Find the middle curve first, half-way between the tops and the bottoms, then add the wave around it',
        text: 'Any curve can be the middle: here a wave goes around a parabola. Its tops are A above the middle curve, its bottoms A below.',
        template: '0.05(x - 9)^2 - 3 + {A}sin(2pi x/{T})',
        base: '0.05(x - 9)^2 - 3',
        params: [P('A', 'amplitude A', 0, 2.5, 0.25, 1.5), P('T', 'period T', 3, 12, 1, 6)],
        marks: (p) => {
          const x = p.T / 4;
          const mid = 0.05 * (x - 9) ** 2 - 3;
          return [
            [x, mid, x, mid + p.A, 'amplitude A'],
            [x, mid + p.A + 0.6, x + p.T, mid + p.A + 0.6, 'period T'],
          ];
        },
      },
    ],
  },
  {
    id: 'product',
    title: 'Multiplying two functions',
    steps: [
      {
        text: 'Multiplying a wave by a positive function sets its height: at every top the wave reaches that function, the envelope (dashed). `A*2^(-x/d)*cos(2pi x/8)` is a wave that fades away.',
        template: '{A}*2^(-x/{d})cos(2pi x/8)',
        base: '{A}*2^(-x/{d})',
        params: [P('d', 'half-life d', 1, 10, 0.5, 4), P('A', 'start A', 1, 5, 0.5, 4)],
      },
      {
        method: 'Draw the envelope through the tops first, then read the period T from one top to the next',
        text: 'Any bump can be the envelope: a bell times a wave makes a wave packet, strong in the middle and silent on both sides.',
        template: '{A}exp(-((x - 10)/{w})^2)cos(2pi (x - 10)/{T})',
        base: '{A}exp(-((x - 10)/{w})^2)',
        params: [P('w', 'width w', 1, 6, 0.5, 4), P('T', 'period T', 2, 8, 0.5, 4), P('A', 'amplitude A', 1, 5, 0.5, 4)],
        marks: (p) => [
          [10, 0, 10, p.A, 'amplitude A'],
          [10, p.A + 0.6, 10 + p.T, p.A + 0.6, 'period T'],
        ],
      },
    ],
  },
];

/** The formula a step shows for these slider values. */
export function stepFormula(st: LessonStep, values: Record<string, number>): string {
  return fillTemplate(st.template, values);
}

export function lessonById(id: string): Lesson | undefined {
  return LESSONS.find((l) => l.id === id);
}

/** Puts the slider values into a template; negative values get parentheses. */
export function fillTemplate(template: string, values: Record<string, number>): string {
  let out = template.replace(/\{(\w+)\}/g, (_, name: string) => {
    const v = Math.round((values[name] ?? 0) * 1000) / 1000;
    return v < 0 ? `(${v})` : String(v);
  });
  // tidy up: "+ (-2)" -> "- 2", "- (-2)" -> "+ 2"
  out = out.replace(/\+ \((-[\d.]+)\)/g, (_, v: string) => `- ${v.slice(1)}`);
  out = out.replace(/- \((-[\d.]+)\)/g, (_, v: string) => `+ ${v.slice(1)}`);
  return out;
}
