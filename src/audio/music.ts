// Music made of functions, Desmos style: every voice is a curve y = f(x).
// One theme for the whole game, like a puzzle-game classic: a short, singable
// tune in D minor (theme, answer, bridge, climb, then the theme again and a
// harmonized finale). Every arrangement (menu and levels, boss, final boss
// phase, training) has the same phases in the same order, so the game can
// move from one to another at the next bar without the music stopping.
//   • x runs from -8 to 8 in each phase (16 beats, a bar = 4 units of x);
//   • y is the pitch in semitones (0 = low F, 174.6 Hz);
//   • where f is undefined (0/0), the voice is silent.
// Several curves play at once, like several tone expressions in a graphing
// calculator: a lead melody, a 16th-note arpeggio, a galloping bass, a pad
// (a held power chord: root, fifth, octave), a kick or timpani (a falling
// exponential) and a noise voice (snare, hi-hats, rolls, crashes) whose y
// sets the brightness. Like a boss fight, a track goes through phases: a horn
// call, two themes, a broad hymn, then the climax with the theme harmonized.

import { compileDefinitions, mustCompile, type Fn } from '../math/formula';

export type VoiceKind = 'lead' | 'arp' | 'bass' | 'pad' | 'kick' | 'noise';

export interface Voice {
  kind: VoiceKind;
  expr: string;
}

export interface Section {
  /** Phase name shown in the menu ("first attack"…). */
  name: string;
  defs: [string, string][];
  voices: Voice[];
}

export interface Track {
  id: string;
  name: string;
  /** Units of x per minute (one unit = one beat). */
  bpm: number;
  gain: number;
  sections: Section[];
}

export interface CompiledTrack {
  track: Track;
  sections: { section: Section; fns: Fn[]; refs: Record<string, Fn> }[];
}

/** Length of a phase in units of x (from -8 to 8). */
export const SECTION_SPAN = 16;

export const VOICE_LEVEL: Record<VoiceKind, number> = {
  lead: 0.3,
  arp: 0.15,
  bass: 0.26,
  pad: 0.13,
  kick: 0.55,
  noise: 0.2,
};

// ───────── Building blocks ─────────

const CLOCK: [string, string][] = [
  ['b', 'mod(x, 1)'], // position in the beat
  ['v', 'mod(2x, 1)'], // position in the eighth note
  ['u', 'mod(4x, 1)'], // position in the sixteenth note
  ['k', 'mod(floor(4x), 4)'], // which sixteenth of the beat
  ['c', 'mod(x, 2)'], // position in the half bar (backbeat on c = 1)
];

/** Chords (r = root in semitones, 0 = F; q = 3 minor, 4 major), one per bar unless noted. */
const chords = (r: string, q: string): [string, string][] => [
  ['r', r],
  ['q', q],
];
/** Theme: Dm, C, B♭, A (down the minor scale to the dominant). */
const CH_THEME = chords('if(x < -4, -3, x < 0, -5, x < 4, -7, -8)', 'if(x < -4, 3, 4)');
/** Answer: Dm, C, B♭ then A in half bars, back home to Dm. */
const CH_ANSWER = chords('if(x < -4, -3, x < 0, -5, x < 2, -7, x < 4, -8, -3)', 'if(x < -4, 3, x < 4, 4, 3)');
/** Bridge: B♭, F, Gm, A. */
const CH_BRIDGE = chords('if(x < -4, -7, x < 0, -12, x < 4, -10, -8)', 'if(x < 0, 4, x < 4, 3, 4)');
/** Climb: B♭, F, C, A (the dominant held to pull back into the theme). */
const CH_CLIMB = chords('if(x < -4, -7, x < 0, -12, x < 4, -5, -8)', '4');

/** Spread arpeggio in sixteenths: root, fifth, octave, tenth. */
const ARP_DEFS: [string, string][] = [['t', 'if(k < 1, 0, k < 2, 7, k < 3, 12, 12 + q)']];

/** The current digit of a 4-bar sequence written as one 8-digit number per bar (one digit per eighth note). */
function digits(name: string, bars: [string, string, string, string]): [string, string] {
  return [
    name,
    `mod(floor(if(x < -4, ${bars[0]}, x < 0, ${bars[1]}, x < 4, ${bars[2]}, ${bars[3]}) / 10^(7 - mod(floor(2x), 8))), 10)`,
  ];
}

/**
 * A melody: n = note of the D minor scale (1 = D4 … 8 = D5, 9 = E5, 0 = rest), one digit per
 * eighth note; a = 1 when the note is played again, 0 when it is held. The scale is
 * floor((12n + 2)/7): 0, 2, 3, 5, 7, 8, 10, 12…
 */
const tune = (n: [string, string, string, string], a: [string, string, string, string]): [string, string][] => [
  digits('n', n),
  digits('a', a),
  ['m', '9 + floor((12(n - 1) + 2)/7)'],
];

// The theme. Its cell "da-da DUM, da-da DUM" (A D D, C D A) comes back one step lower
// on the next bar: a sequence, easy to sing after one hearing.
const THEME = tune(['58887855', '47776744', '36887654', '55995524'], ['11101110', '11101110', '11101111', '10101011']);
// Same start, then it comes home to D (and two pickup notes lead into what follows).
const ANSWER = tune(['58887855', '47776744', '36865522', '88888056'], ['11101110', '11101110', '11111010', '10000011']);
// Bridge: long notes that sing over the bass, which keeps running in eighths.
const BRIDGE = tune(['88887766', '55555577', '66665544', '55550567'], ['10001010', '10000010', '10001010', '10000111']);
// Climb: the bridge a third higher, ending on E held over A: it wants to fall back into the theme.
const CLIMB = tune(['88886688', '77775555', '99997799', '99999900'], ['10001010', '10001000', '10001010', '10000000']);

/**
 * Second voice for the finale: the highest note of the chord (root r, third r + q,
 * fifth r + 7, in any octave) at least a minor third below the melody m. Each
 * term is t + 12floor((m - 3 - t)/12): the chord note t moved to the octave just below.
 */
const CHORD_BELOW: [string, string] = ['g', 'max(r + 12floor((m - 3 - r)/12), max(r + q + 12floor((m - 3 - r - q)/12), r + 7 + 12floor((m - 10 - r)/12)))'];

/** Melody voice: a short pitch blip on each attack, a little vibrato. */
const lead = (octave: number): Voice => ({
  kind: 'lead',
  expr: `if(n < 1, 0/0, v < 0.08a, 0/0, m ${octave ? `+ ${octave} ` : ''}+ 1.5a exp(-40v) + 0.15sin(4pi x))`,
});
/** Long notes: a softer attack and a wider vibrato. */
const BROAD: Voice = { kind: 'lead', expr: 'if(n < 1, 0/0, v < 0.06a, 0/0, m + 0.8a exp(-30v) + 0.2sin(5pi x))' };
const HARMONY: Voice = { kind: 'arp', expr: 'if(n < 1, 0/0, v < 0.08a, 0/0, g + 12 + 0.15sin(4pi x))' };
const ARP: Voice = { kind: 'arp', expr: 'if(u < 0.7, r + 12 + t, 0/0)' };

/** Bass in octaves, eighth notes: the engine of the whole tune, it never stops. */
const BASS_OCTAVES: Voice = { kind: 'bass', expr: 'if(v < 0.7, r + 12mod(floor(2x), 2), 0/0)' };
/** Galloping bass: DA - da da on every beat, the last one an octave up. */
const BASS_GALLOP: Voice = { kind: 'bass', expr: 'if(abs(k - 1) < 0.5, 0/0, u < 0.75, r + 12(k > 2.5), 0/0)' };
const BASS_PULSE: Voice = { kind: 'bass', expr: 'if(b < 0.8, r + 2exp(-12b), 0/0)' };

/** Pad: the root of the chord, held (the engine adds the fifth and the octave). */
const PAD: Voice = { kind: 'pad', expr: 'if(mod(x, 2) > 1.92, 0/0, r + 12)' };
const PAD_HIGH: Voice = { kind: 'pad', expr: 'if(mod(x, 2) > 1.92, 0/0, r + 24)' };

/** Kick drum: the pitch falls like an exponential. */
const KICK_HALF: Voice = { kind: 'kick', expr: 'if(c < 0.3, -14 + 38exp(-16c), 0/0)' };
const KICK_EVERY_BEAT: Voice = { kind: 'kick', expr: 'if(b < 0.3, -14 + 38exp(-16b), 0/0)' };

/** Noise: off-beat hi-hats (y = 68, bright) and a snare on beats 2 and 4. */
const HATS = 'if(abs(b - 0.53) < 0.03, 68, 0/0)';
const BACKBEAT = (hats: string) => `if(c < 1, ${hats}, c < 1.2, 46 - 20(c - 1), ${hats})`;
/** Every phase ends with a snare fill in sixteenths that rises into the next one: no gap between phases. */
const FILL = (drums: string) => `if(x > 7, if(u < 0.45, 34 + 10(x - 7), 0/0), ${drums})`;
/** A crash cymbal (bright noise, fading) on the first beat. */
const CRASH = (drums: string) => `if(x < -7.2, 66 - 8(x + 8), ${drums})`;
/** A longer rising roll over the last bar, before a big return. */
const RISER = (drums: string) => `if(x > 4, if(u < 0.45, 32 + 5(x - 4), 0/0), ${drums})`;
const noise = (expr: string): Voice => ({ kind: 'noise', expr });

const defs = (chordDefs: [string, string][], melody: [string, string][], extra: [string, string][] = []) => [
  ...CLOCK,
  ...chordDefs,
  ...ARP_DEFS,
  ...melody,
  ...extra,
];

// ───────── Phases (menu and levels) ─────────

const MAIN: Section[] = [
  { name: 'theme', defs: defs(CH_THEME, THEME), voices: [lead(0), BASS_OCTAVES, PAD, KICK_HALF, noise(CRASH(FILL(BACKBEAT(HATS))))] },
  { name: 'answer', defs: defs(CH_ANSWER, ANSWER), voices: [lead(0), BASS_OCTAVES, PAD, KICK_HALF, noise(FILL(BACKBEAT(HATS)))] },
  { name: 'bridge', defs: defs(CH_BRIDGE, BRIDGE), voices: [BROAD, BASS_OCTAVES, PAD_HIGH, KICK_HALF, noise(FILL(HATS))] },
  { name: 'climb', defs: defs(CH_CLIMB, CLIMB), voices: [BROAD, ARP, BASS_OCTAVES, PAD, KICK_EVERY_BEAT, noise(RISER(BACKBEAT(HATS)))] },
  { name: 'theme again', defs: defs(CH_THEME, THEME), voices: [lead(0), ARP, BASS_GALLOP, PAD, KICK_HALF, noise(CRASH(FILL(BACKBEAT(HATS))))] },
  {
    name: 'finale',
    defs: defs(CH_ANSWER, ANSWER, [CHORD_BELOW]),
    voices: [lead(12), HARMONY, BASS_GALLOP, PAD_HIGH, KICK_EVERY_BEAT, noise(FILL(BACKBEAT(HATS)))],
  },
];

// ───────── Other arrangements, phase by phase ─────────

/** Sixteenth-note hi-hats, accented on the beat. */
const HATS_16 = 'if(u < 0.14, 70 - 3k, 0/0)';

/**
 * Boss: the same tune, driven harder (kick on every beat, galloping bass,
 * sixteenth hats). `final`: the melody also goes up an octave and the
 * arpeggio joins in wherever it was missing.
 */
function drive(s: Section, final: boolean): Section {
  const voices = s.voices.map((v): Voice => {
    switch (v.kind) {
      case 'kick':
        return KICK_EVERY_BEAT;
      case 'bass':
        return BASS_GALLOP;
      case 'noise': {
        const crash = v.expr.startsWith('if(x < -7.2');
        const body = FILL(BACKBEAT(final ? HATS_16 : HATS));
        return noise(crash || final ? CRASH(body) : body);
      }
      case 'lead':
        return final && !v.expr.includes('m + 12') ? { kind: 'lead', expr: v.expr.replace(', m + ', ', m + 12 + ') } : v;
      default:
        return v;
    }
  });
  if (final && !voices.some((v) => v.kind === 'arp')) voices.splice(1, 0, ARP);
  return { ...s, voices };
}

/** Training and notebook: no melody and no drums, just the harmony moving underneath. */
function calm(s: Section): Section {
  return { ...s, name: 'standby', voices: [ARP, BASS_PULSE, PAD] };
}

// ───────── Tracks ─────────

/** Tempo of the menu and the levels; the game speeds it up in decisive moments. */
export const BASE_BPM = 152;

export const MENU_TRACK: Track = { id: 'main', name: 'Asymptote', bpm: BASE_BPM, gain: 0.8, sections: MAIN };

/** Levels play the same theme in every world (each world has its own timbres, see the engine palettes). */
export const LEVEL_TRACK: Track = { ...MENU_TRACK, gain: 0.55 };

export const BOSS_TRACK: Track = { id: 'boss', name: 'Boss Fight', bpm: 160, gain: 0.55, sections: MAIN.map((s) => drive(s, false)) };

/** The last phase of a boss. */
export const BOSS_FINAL_TRACK: Track = { id: 'boss-final', name: 'Final Form', bpm: 176, gain: 0.55, sections: MAIN.map((s) => drive(s, true)) };

export const CALM_TRACK: Track = { id: 'calm', name: 'Standby', bpm: BASE_BPM, gain: 0.45, sections: MAIN.map(calm) };

export function trackForWorld(_world: number | undefined): Track {
  return LEVEL_TRACK;
}

export const ALL_TRACKS = [MENU_TRACK, BOSS_TRACK, BOSS_FINAL_TRACK, CALM_TRACK];

export function compileTrack(track: Track): CompiledTrack {
  return {
    track,
    sections: track.sections.map((section) => {
      const refs = compileDefinitions(section.defs);
      return { section, refs, fns: section.voices.map((v) => mustCompile(v.expr, refs)) };
    }),
  };
}

/** Position in the track: phase index and local x (from -8 to 8). */
export function trackPosition(c: CompiledTrack, beat: number): { index: number; x: number } {
  const n = c.sections.length;
  const k = Math.floor(beat / SECTION_SPAN);
  return { index: ((k % n) + n) % n, x: beat - k * SECTION_SPAN - SECTION_SPAN / 2 };
}

/** Value of every voice of the current phase (NaN = silent). */
export function sampleTrack(c: CompiledTrack, beat: number): { section: Section; values: number[] } {
  const pos = trackPosition(c, beat);
  const s = c.sections[pos.index];
  return { section: s.section, values: s.fns.map((f) => f(pos.x)) };
}

/** The chord playing at this beat: root (semitones, 0 = F) and third (3 = minor, 4 = major). */
export function chordAt(c: CompiledTrack, beat: number): { root: number; third: number } {
  const pos = trackPosition(c, beat);
  const s = c.sections[pos.index];
  const root = s.refs.r?.(pos.x);
  const third = s.refs.q?.(pos.x);
  return { root: Number.isFinite(root) ? root : -3, third: Number.isFinite(third) ? third : 3 };
}

/** D natural minor, the key of every track. Degree 0 = D (semitone -3). */
const MINOR = [0, 2, 3, 5, 7, 8, 10];
export function scaleSemitone(degree: number): number {
  const o = Math.floor(degree / 7);
  return -3 + 12 * o + MINOR[degree - 7 * o];
}

/** Semitones → frequency (0 = low F, 174.6 Hz, as in the original video). */
export const musicFreq = (s: number) => 174.61 * Math.pow(2, s / 12);

/** Semitones → frequency around A 220 Hz (sound effects). */
export const semitoneToFreq = (s: number) => 220 * Math.pow(2, s / 12);
