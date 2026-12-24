import { describe, expect, it } from 'vitest';
import { ALL_TRACKS, chordAt, compileTrack, MENU_TRACK, sampleTrack, SECTION_SPAN, trackPosition } from '../src/audio/music';

const D_MINOR = new Set([2, 4, 5, 7, 9, 10, 0]); // D E F G A Bb C, as pitch classes (C = 0)
const pitchClass = (semitoneFromF: number) => (((Math.round(semitoneFromF) + 5) % 12) + 12) % 12;

describe('music made of functions', () => {
  for (const track of ALL_TRACKS) {
    it(`"${track.name}" compiles and every voice stays in a playable range`, () => {
      const c = compileTrack(track);
      c.sections.forEach(({ section, fns }) => {
        const kinds = section.voices.map((v) => v.kind);
        expect(new Set(kinds).size, `${section.name}: one voice per kind`).toBe(kinds.length);
        fns.forEach((fn, i) => {
          const label = `${section.name} / ${section.voices[i].kind}`;
          let notes = 0;
          for (let x = -8; x < 8; x += 0.005) {
            const v = fn(x);
            if (Number.isFinite(v)) {
              notes++;
              expect(v, label).toBeGreaterThan(-30);
              expect(v, label).toBeLessThan(75);
            }
          }
          expect(notes, label).toBeGreaterThan(40);
        });
      });
    });
  }

  it('every arrangement has the same phases in the same order, so switching never loses the place in the tune', () => {
    const names = MENU_TRACK.sections.map((s) => s.name);
    for (const track of ALL_TRACKS) {
      expect(track.sections.length, track.id).toBe(names.length);
      const c = compileTrack(track);
      const main = compileTrack(MENU_TRACK);
      for (let beat = 0.5; beat < names.length * SECTION_SPAN; beat += 2) expect(chordAt(c, beat), `${track.id} @${beat}`).toEqual(chordAt(main, beat));
    }
  });

  it('the theme lasts over 30 seconds before it loops', () => {
    expect((MENU_TRACK.sections.length * SECTION_SPAN * 60) / MENU_TRACK.bpm).toBeGreaterThanOrEqual(30);
  });

  it('moves to the next phase every 16 units of x', () => {
    const c = compileTrack(MENU_TRACK);
    expect(trackPosition(c, 0)).toEqual({ index: 0, x: -8 });
    expect(trackPosition(c, SECTION_SPAN + 8)).toEqual({ index: 1, x: 0 });
    expect(trackPosition(c, SECTION_SPAN * c.sections.length).index).toBe(0);
  });

  it('the minor scale is floor((12n + 2)/7)', () => {
    const scale = [0, 1, 2, 3, 4, 5, 6, 7].map((n) => Math.floor((12 * n + 2) / 7));
    expect(scale).toEqual([0, 2, 3, 5, 7, 8, 10, 12]);
  });

  it('the theme opens on A4 D5 D5, then C5 D5 A4 (the cell that makes it stick)', () => {
    const c = compileTrack(MENU_TRACK);
    const lead = (eighth: number) => Math.round(sampleTrack(c, eighth * 0.5 + 0.25).values[0] - 0.15 * Math.sin(4 * Math.PI * (eighth * 0.5 + 0.25 - 8)));
    // 16 = A4, 21 = D5, 19 = C5 (0 = low F)
    expect([0, 1, 2, 4, 5, 6].map(lead)).toEqual([16, 21, 21, 19, 21, 16]);
  });

  it('melodies stay in D minor, and on beats they sit on the chord most of the time', () => {
    for (const track of ALL_TRACKS) {
      const c = compileTrack(track);
      c.sections.forEach(({ section, fns }, si) => {
        let strong = 0;
        let onChord = 0;
        for (let e = 0; e < 32; e++) {
          const x = -8 + e * 0.5 + 0.3;
          const beat = si * SECTION_SPAN + x + 8;
          const { root, third } = chordAt(c, beat);
          const chord = [pitchClass(root), pitchClass(root + third), pitchClass(root + 7)];
          section.voices.forEach((v, i) => {
            if (v.kind !== 'lead' && v.kind !== 'arp') return;
            const y = fns[i](x);
            if (!Number.isFinite(y)) return;
            const p = pitchClass(y);
            // C sharp is the third of the A major chord
            expect(D_MINOR.has(p) || (p === 1 && chord.includes(1)), `${track.id} / ${section.name} / ${v.kind} @${e}`).toBe(true);
            if (e % 2 === 0) {
              strong++;
              if (chord.includes(p)) onChord++;
            }
          });
        }
        if (strong) expect(onChord / strong, `${track.id} / ${section.name}`).toBeGreaterThanOrEqual(0.7);
      });
    }
  });

  it('rests exist (0/0) in the lead voice', () => {
    const c = compileTrack(MENU_TRACK);
    let rests = 0;
    for (let b = 0; b < 96; b += 0.01) if (!Number.isFinite(sampleTrack(c, b).values[0])) rests++;
    expect(rests).toBeGreaterThan(100);
  });
});
