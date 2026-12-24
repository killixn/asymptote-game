// Renders a track to a WAV file (same synthesis as the game) to listen to it
// without starting the game. Usage: npm run render-music [-- main|boss|boss-final|calm] [seconds]

import { mkdirSync, writeFileSync } from 'node:fs';
import { ALL_TRACKS, compileTrack, musicFreq, sampleTrack, SECTION_SPAN, VOICE_LEVEL, type VoiceKind } from '../src/audio/music';

const id = process.argv[2] ?? 'main';
const track = ALL_TRACKS.find((t) => t.id === id);
if (!track) throw new Error(`Unknown track: ${id}`);
const c = compileTrack(track);
const seconds = Number(process.argv[3] ?? (track.sections.length * SECTION_SPAN * 60) / track.bpm);
const sr = 44100;
const n = Math.floor(seconds * sr);
const out = new Float32Array(n);

function harmonics(p: number, oddOnly: boolean): number[] {
  const a = Array.from({ length: 24 }, (_, k) => (oddOnly && k % 2 === 1 ? 0 : 1 / Math.pow(k + 1, p)));
  const s = a.reduce((x, y) => x + y, 0);
  return a.map((x) => x / s);
}
const WAVES: Record<VoiceKind, number[]> = {
  lead: harmonics(1.4, false),
  arp: harmonics(1.4, false),
  bass: harmonics(1.1, true),
  pad: harmonics(1.5, false),
  kick: [1],
  noise: [],
};

const kinds: VoiceKind[] = ['lead', 'arp', 'bass', 'pad', 'kick', 'noise'];
// the pad is a power chord (root, fifth, octave), as in the game
const PAD_CHORD: [number, number][] = [[1, 0.45], [Math.pow(2, 7 / 12), 0.3], [2, 0.25]];
const state = kinds.map(() => ({ phases: [0, 0, 0], lp: 0, phase: 0, level: 0, freq: 200, b0: 0, b1: 0, a1: 0, a2: 0, x1: 0, x2: 0, y1: 0, y2: 0 }));
for (let i = 0; i < n; i++) {
  const { section, values } = sampleTrack(c, (i / sr) * (track.bpm / 60));
  let mix = 0;
  kinds.forEach((kind, j) => {
    const st = state[j];
    const vi = section.voices.findIndex((v) => v.kind === kind);
    const v = vi < 0 ? NaN : values[vi];
    const on = Number.isFinite(v);
    if (on) st.freq = Math.min(kind === 'noise' ? 16000 : 8000, Math.max(25, musicFreq(v)));
    const rel = kind === 'noise' ? 0.0008 : 0.03;
    st.level += ((on ? 1 : 0) - st.level) * (on ? (kind === 'pad' ? 0.0004 : 0.03) : rel);
    if (st.level < 1e-4) return;
    let s = 0;
    if (kind === 'noise') {
      // band-pass biquad (RBJ), recomputed every sample
      const w = (2 * Math.PI * st.freq) / sr;
      const alpha = Math.sin(w) / (2 * 0.9);
      const a0 = 1 + alpha;
      const x0 = Math.random() * 2 - 1;
      s = ((alpha / a0) * x0 - (alpha / a0) * st.x2 - ((-2 * Math.cos(w)) / a0) * st.y1 - ((1 - alpha) / a0) * st.y2);
      st.x2 = st.x1;
      st.x1 = x0;
      st.y2 = st.y1;
      st.y1 = s;
      s *= 2;
    } else if (kind === 'pad') {
      PAD_CHORD.forEach(([ratio, w], p) => {
        st.phases[p] = (st.phases[p] + (st.freq * ratio) / sr) % 1;
        const amps = WAVES.pad;
        for (let k = 0; k < amps.length; k++) {
          if ((k + 1) * st.freq * ratio > 1500) break; // the game filters the pad around 1.5 kHz
          s += w * amps[k] * Math.sin(2 * Math.PI * (k + 1) * st.phases[p]);
        }
      });
      s *= 2.2;
    } else {
      st.phase = (st.phase + st.freq / sr) % 1;
      const amps = WAVES[kind];
      for (let k = 0; k < amps.length; k++) {
        if ((k + 1) * st.freq > sr / 2) break;
        if (amps[k]) s += amps[k] * Math.sin(2 * Math.PI * (k + 1) * st.phase);
      }
      if (kind !== 'kick') s *= 2.2;
    }
    mix += s * st.level * VOICE_LEVEL[kind];
  });
  out[i] = mix;
}
const peak = out.reduce((m, x) => Math.max(m, Math.abs(x)), 0) || 1;
const pcm = new Int16Array(n);
for (let i = 0; i < n; i++) pcm[i] = Math.round((out[i] / peak) * 0.85 * 32767);
const header = Buffer.alloc(44);
header.write('RIFF', 0);
header.writeUInt32LE(36 + n * 2, 4);
header.write('WAVEfmt ', 8);
header.writeUInt32LE(16, 16);
header.writeUInt16LE(1, 20);
header.writeUInt16LE(1, 22);
header.writeUInt32LE(sr, 24);
header.writeUInt32LE(sr * 2, 28);
header.writeUInt16LE(2, 32);
header.writeUInt16LE(16, 34);
header.write('data', 36);
header.writeUInt32LE(n * 2, 40);
mkdirSync('audio-preview', { recursive: true });
const file = `audio-preview/${track.id}.wav`;
writeFileSync(file, Buffer.concat([header, Buffer.from(pcm.buffer)]));
console.log(`${file} — ${seconds.toFixed(1)} s, phases: ${track.sections.map((s) => s.name).join(' → ')}`);
