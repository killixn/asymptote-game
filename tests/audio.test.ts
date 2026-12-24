import { describe, expect, it } from 'vitest';
import { chordAt, compileTrack, scaleSemitone, trackForWorld } from '../src/audio/music';
import { chordToneNear } from '../src/audio/engine';

const D_MINOR = new Set([2, 4, 5, 7, 9, 10, 0]); // D E F G A Bb C, as pitch classes (C = 0)
const pitchClass = (semitoneFromF: number) => (((semitoneFromF + 5) % 12) + 12) % 12;

describe('music in key', () => {
  it('the scale stays in D minor over several octaves', () => {
    for (let d = -20; d <= 20; d++) expect(D_MINOR.has(pitchClass(scaleSemitone(d)))).toBe(true);
    expect(scaleSemitone(0)).toBe(-3);
    expect(scaleSemitone(7)).toBe(9);
  });

  it('the bullet plays a note of the current chord, higher when y is higher', () => {
    for (const [root, third] of [[-3, 3], [-7, 4], [-8, 4], [-10, 3]]) {
      let last = -Infinity;
      const chord = [root, root + third, root + 7].map(pitchClass);
      for (let y = -6.75; y <= 6.75; y += 0.25) {
        const s = chordToneNear(y, root, third);
        expect(chord).toContain(pitchClass(s));
        expect(s).toBeGreaterThanOrEqual(last);
        last = s;
      }
    }
    expect(chordToneNear(0, -3, 3)).toBe(21); // D5 in the middle of the map
  });

  it('reads the chord of each bar from the tracks', () => {
    const c = compileTrack(trackForWorld(1));
    expect(chordAt(c, 0.5)).toEqual({ root: -3, third: 3 }); // D minor
    expect(chordAt(c, 4.5).root).toBe(-5); // C
    expect(chordAt(c, 8.5).root).toBe(-7); // B flat
  });
});
