// Moteur audio entièrement synthétisé (aucun fichier son) :
// - musique : des voix dont la hauteur suit une fonction du temps ;
// - une seule musique qui ne s'arrête jamais : en changeant d'écran ou de phase
//   de boss, on passe à un autre arrangement à la mesure suivante, et le tempo
//   accélère en douceur dans les moments décisifs ;
// - sonification : pendant un tir, la balle prend la place de l'arpège et joue
//   les notes de l'accord en cours (la plus proche de sa hauteur), en croches ;
// - cibles touchées : notes de l'accord en cours, sur le temps ;
// - musique adaptative : plus douce pendant la visée, phases de boss, final calé sur la mesure ;
// - un timbre par monde ; bruitages courts ; limiteur général.

import {
  BASE_BPM,
  chordAt,
  compileTrack,
  musicFreq,
  sampleTrack,
  scaleSemitone,
  semitoneToFreq,
  VOICE_LEVEL,
  type CompiledTrack,
  type Track,
  type VoiceKind,
} from './music';

export type SfxName =
  | 'click'
  | 'key'
  | 'tick'
  | 'rail'
  | 'fire'
  | 'hit'
  | 'regrow'
  | 'phase'
  | 'explode'
  | 'crunch'
  | 'out'
  | 'win'
  | 'lose'
  | 'error'
  | 'star'
  | 'hint'
  | 'achievement';

export interface Volumes {
  music: number;
  sfx: number;
  tone: number;
}

/** How the music sits: softer while you think, full while the bullet flies. */
export type Mood = 'menu' | 'aim' | 'action';

const STEP = 0.004;
/** How fast the tempo glides to a new value, in beats per minute per second. */
const TEMPO_GLIDE = 6;
const LOOKAHEAD = 0.12;
const KINDS: VoiceKind[] = ['lead', 'arp', 'bass', 'pad', 'kick', 'noise'];
/** The pad plays its curve as a power chord: root, fifth and octave (in cents), softly filtered. */
const PAD_CHORD = [0, 700, 1200];
const PAD_WEIGHTS = [0.45, 0.3, 0.25];

/** Desmos-like timbre: a sawtooth with harmonics in 1/k^p (odd ones only: a softer square). */
function sawWave(ctx: AudioContext, p: number, oddOnly = false): PeriodicWave {
  const n = 24;
  const real = new Float32Array(n + 1);
  const imag = new Float32Array(n + 1);
  for (let k = 1; k <= n; k++) if (!oddOnly || k % 2 === 1) imag[k] = 1 / Math.pow(k, p);
  return ctx.createPeriodicWave(real, imag);
}

// ───────────── Palettes : un timbre par monde ─────────────

interface Palette {
  /** Lead and arpeggio timbre. */
  lead: { p: number; odd?: boolean };
  /** Timbre of the bullet melody. */
  tone: { p: number; odd?: boolean };
  /** Second, detuned oscillator (cents), for a wider, stranger sound. */
  detune: number;
  /** Notes of the bullet melody decay quickly (plucked) instead of holding. */
  pluck: boolean;
  /** Level of each voice of the music, relative to normal. */
  mix: Partial<Record<VoiceKind, number>>;
  /** A little bit-crushed grit on the music. */
  grit: number;
  /** Harmonic falloff of the pad (default 1.5: a soft saw, like brass and strings). */
  pad?: number;
}

const PALETTES: Record<string, Palette> = {
  // 1 - straight lines: the classic Desmos saw
  '1': { lead: { p: 1.4 }, tone: { p: 1.4 }, detune: 0, pluck: false, mix: {}, grit: 0 },
  // 2 - curves: hollow, warm square
  '2': { lead: { p: 1.0, odd: true }, tone: { p: 1.05, odd: true }, detune: 0, pluck: false, mix: { bass: 1.1 }, grit: 0 },
  // 3 - waves: round, almost pure tones, lighter drums
  '3': { lead: { p: 2.6 }, tone: { p: 3 }, detune: 4, pluck: false, mix: { kick: 0.8, noise: 0.55, arp: 1.15 }, grit: 0 },
  // 4 - anomalies: detuned and slightly crushed
  '4': { lead: { p: 1.2 }, tone: { p: 1.2 }, detune: 22, pluck: false, mix: { arp: 1.2 }, grit: 0.22 },
  // 5 - rhythm: plucked notes, more percussion
  '5': { lead: { p: 1.8 }, tone: { p: 1.6 }, detune: 0, pluck: true, mix: { kick: 1.25, noise: 1.5 }, grit: 0 },
  // 6 - combinations: the classic saw doubled and widened, a fuller pad
  '6': { lead: { p: 1.3 }, tone: { p: 1.4 }, detune: 9, pluck: false, mix: { pad: 1.25, arp: 1.1 }, grit: 0, pad: 1.3 },
};

// ───────────── Musique ─────────────

interface Channel {
  kind: VoiceKind;
  oscs: OscillatorNode[];
  /** The parameters driven by the curve: oscillator pitch(es), or filter frequency for noise. */
  params: AudioParam[];
  gain: GainNode;
  /** Mix level (mood, palette), separate from the note envelope. */
  mix: GainNode;
  stop: (t: number) => void;
  on: boolean;
  attack: number;
  release: number;
}

/**
 * Every voice of the track plays its curve; one channel per kind of voice.
 * The clock runs on beats, not seconds: the tempo can change smoothly, and the
 * track can be swapped for another arrangement at the next bar without the
 * beat ever restarting.
 */
class MusicPlayer {
  readonly out: GainNode;
  private channels: Channel[];
  private next: number;
  private timer: number;
  compiled: CompiledTrack;
  private pending: { compiled: CompiledTrack; at: number } | null = null;
  /** Tempo: beat `anchorBeat` falls at time `anchorT`, then `bpm` beats per minute. */
  private anchorT: number;
  private anchorBeat = 0;
  bpm: number;
  private targetBpm: number;

  constructor(
    private ctx: AudioContext,
    dest: AudioNode,
    waves: { lead: PeriodicWave; bass: PeriodicWave; pad: PeriodicWave },
    noise: AudioBuffer,
    compiled: CompiledTrack,
    palette: Palette,
    bpm: number,
  ) {
    this.compiled = compiled;
    this.bpm = this.targetBpm = bpm;
    this.out = ctx.createGain();
    this.out.gain.setValueAtTime(0, ctx.currentTime);
    this.out.gain.linearRampToValueAtTime(compiled.track.gain, ctx.currentTime + 0.8);
    this.out.connect(dest);
    this.channels = KINDS.map((kind) => {
      const gain = ctx.createGain();
      gain.gain.value = 0;
      const mix = ctx.createGain();
      mix.gain.value = palette.mix[kind] ?? 1;
      gain.connect(mix).connect(this.out);
      if (kind === 'noise') {
        const src = ctx.createBufferSource();
        src.buffer = noise;
        src.loop = true;
        const bp = ctx.createBiquadFilter();
        bp.type = 'bandpass';
        bp.Q.value = 0.9;
        src.connect(bp).connect(gain);
        src.start();
        return { kind, oscs: [], params: [bp.frequency], gain, mix, stop: (t) => src.stop(t), on: false, attack: 0.003, release: 0.03 };
      }
      if (kind === 'pad') {
        // a slow swell like strings or brass, filtered so it stays behind the melody
        const lp = ctx.createBiquadFilter();
        lp.type = 'lowpass';
        lp.frequency.value = 1500;
        lp.Q.value = 0.5;
        lp.connect(gain);
        const oscs = PAD_CHORD.map((cents, i) => {
          const osc = ctx.createOscillator();
          osc.setPeriodicWave(waves.pad);
          osc.detune.value = cents + (i === 0 ? -4 : 4);
          const g = ctx.createGain();
          g.gain.value = PAD_WEIGHTS[i];
          osc.connect(g).connect(lp);
          osc.start();
          return osc;
        });
        return { kind, oscs, params: oscs.map((o) => o.frequency), gain, mix, stop: (t) => oscs.forEach((o) => o.stop(t)), on: false, attack: 0.14, release: 0.06 };
      }
      // lead and arpeggio: two oscillators, detuned apart in the worlds that want a wider sound
      const count = kind === 'lead' || kind === 'arp' ? 2 : 1;
      const oscs: OscillatorNode[] = [];
      for (let i = 0; i < count; i++) {
        const osc = ctx.createOscillator();
        if (kind === 'kick') osc.type = 'sine';
        else osc.setPeriodicWave(kind === 'bass' ? waves.bass : waves.lead);
        if (count === 2) osc.detune.value = i === 0 ? -palette.detune / 2 : palette.detune / 2;
        const g = ctx.createGain();
        g.gain.value = 1 / count;
        osc.connect(g).connect(gain);
        osc.start();
        oscs.push(osc);
      }
      return {
        kind,
        oscs,
        params: oscs.map((o) => o.frequency),
        gain,
        mix,
        stop: (t) => oscs.forEach((o) => o.stop(t)),
        on: false,
        attack: 0.003,
        release: kind === 'kick' ? 0.012 : 0.004,
      };
    });
    this.anchorT = ctx.currentTime + 0.05;
    this.next = this.anchorT;
    this.timer = window.setInterval(() => this.tick(), 25);
    this.tick();
  }

  beat(at = this.ctx.currentTime): number {
    return this.anchorBeat + ((at - this.anchorT) * this.bpm) / 60;
  }

  private timeOf(beat: number): number {
    return this.anchorT + ((beat - this.anchorBeat) * 60) / this.bpm;
  }

  /** Time of the next subdivision (1/4 = sixteenth note, 4 = bar) at or after `t`. */
  nextGrid(t: number, beats: number): number {
    return this.timeOf(Math.ceil(this.beat(t) / beats - 1e-6) * beats);
  }

  /** Plays another arrangement from the next bar on, at the same place in the tune. */
  setTrack(compiled: CompiledTrack): void {
    if (compiled.track.id === (this.pending?.compiled ?? this.compiled).track.id) return;
    const at = this.nextGrid(this.ctx.currentTime + LOOKAHEAD + 0.01, 4);
    this.pending = { compiled, at };
    this.out.gain.setTargetAtTime(compiled.track.gain, at, 0.3);
  }

  /** The tempo glides to `bpm` (about 6 beats per minute each second). */
  setTempo(bpm: number): void {
    this.targetBpm = bpm;
  }

  /** New world: timbres change in place, the music keeps playing. */
  setPalette(palette: Palette, waves: { lead: PeriodicWave; bass: PeriodicWave; pad: PeriodicWave }): void {
    const t = this.ctx.currentTime;
    for (const ch of this.channels) {
      ch.mix.gain.setTargetAtTime(palette.mix[ch.kind] ?? 1, t, 0.3);
      if (ch.kind === 'lead' || ch.kind === 'arp') {
        ch.oscs.forEach((o, i) => {
          o.setPeriodicWave(waves.lead);
          o.detune.setTargetAtTime(i === 0 ? -palette.detune / 2 : palette.detune / 2, t, 0.2);
        });
      } else if (ch.kind === 'pad') ch.oscs.forEach((o) => o.setPeriodicWave(waves.pad));
    }
  }

  setMix(kind: VoiceKind, level: number, t: number, smooth = 0.25): void {
    const ch = this.channels.find((c) => c.kind === kind);
    ch?.mix.gain.setTargetAtTime(level, t, smooth);
  }

  private tick(): void {
    const ahead = this.ctx.currentTime + LOOKAHEAD;
    if (this.next < this.ctx.currentTime) {
      // catch up after a pause: the tune goes on from where it was
      this.anchorBeat = this.beat(this.next);
      this.anchorT = this.next = this.ctx.currentTime;
    }
    while (this.next < ahead) {
      const t = this.next;
      if (this.bpm !== this.targetBpm) {
        const beat = this.beat(t);
        const d = this.targetBpm - this.bpm;
        this.bpm += Math.sign(d) * Math.min(Math.abs(d), TEMPO_GLIDE * STEP);
        this.anchorBeat = beat;
        this.anchorT = t;
      }
      if (this.pending && t >= this.pending.at) {
        this.compiled = this.pending.compiled;
        this.pending = null;
      }
      const { section, values } = sampleTrack(this.compiled, this.beat(t));
      for (const ch of this.channels) {
        const i = section.voices.findIndex((v) => v.kind === ch.kind);
        const val = i < 0 ? NaN : values[i];
        const level = VOICE_LEVEL[ch.kind];
        if (Number.isFinite(val)) {
          const hz = Math.min(ch.kind === 'noise' ? 16000 : 8000, Math.max(25, musicFreq(val)));
          if (!ch.on) {
            ch.params.forEach((p) => p.setValueAtTime(hz, t));
            ch.gain.gain.setValueAtTime(0, t);
            ch.gain.gain.linearRampToValueAtTime(level, t + ch.attack);
            ch.on = true;
          } else {
            ch.params.forEach((p) => p.linearRampToValueAtTime(hz, t));
          }
        } else if (ch.on) {
          ch.gain.gain.setValueAtTime(level, t);
          ch.gain.gain.linearRampToValueAtTime(0, t + ch.release);
          ch.on = false;
        }
      }
      this.next += STEP;
    }
  }

  stop(fade = 0.6): void {
    window.clearInterval(this.timer);
    const now = this.ctx.currentTime;
    this.out.gain.cancelScheduledValues(now);
    this.out.gain.setValueAtTime(this.out.gain.value, now);
    this.out.gain.linearRampToValueAtTime(0, now + fade);
    for (const ch of this.channels) ch.stop(now + fade + 0.05);
    window.setTimeout(() => this.out.disconnect(), (fade + 0.2) * 1000);
  }
}

// ───────────── Mélodie de la balle ─────────────

interface Tone {
  oscs: OscillatorNode[];
  env: GainNode;
  pan: StereoPannerNode;
  y: number;
  x: number;
  /** Next eighth note to schedule. */
  nextT: number;
  timer: number;
  wave: PeriodicWave;
  variant: number;
}

/**
 * The bullet's note: the chord note (root, third or fifth, any octave) nearest
 * to its height. y = 0 sits around D5; the map spans about two octaves. So the
 * bullet always plays in harmony with the music, higher when it is higher.
 */
export function chordToneNear(y: number, root: number, third: number): number {
  const target = 21 + 1.9 * y;
  let best = NaN;
  for (let o = -2; o <= 5; o++) {
    for (const step of [0, third, 7]) {
      const s = root + step + 12 * o;
      if (!Number.isFinite(best) || Math.abs(s - target) < Math.abs(best - target) - 1e-9) best = s;
    }
  }
  return best;
}

const panOf = (x: number) => Math.max(-0.85, Math.min(0.85, (x - 10.5) / 11));

export class AudioEngine {
  ctx: AudioContext | null = null;
  private master!: GainNode;
  private musicGain!: GainNode;
  private duckGain!: GainNode;
  private musicIn!: BiquadFilterNode;
  private gritGain!: GainNode;
  private sfxGain!: GainNode;
  private toneGain!: GainNode;
  private noiseBuf!: AudioBuffer;
  private waves = new Map<string, PeriodicWave>();
  private player: MusicPlayer | null = null;
  private compiled = new Map<string, CompiledTrack>();
  private echo!: DelayNode;
  /** Wanted tempo of the music. */
  private bpm = BASE_BPM;
  private wanted: Track | null = null;
  private tone: Tone | null = null;
  private palette: Palette = PALETTES['1'];
  private paletteId = '1';
  private mood: Mood = 'menu';
  /** Hits during the current shot, to climb the chord. */
  private hitCount = 0;
  private lastTick = 0;
  volumes: Volumes = { music: 0.6, sfx: 0.8, tone: 0.7 };

  /** À appeler lors d'un geste de l'utilisateur (politique d'autoplay des navigateurs). */
  unlock(): void {
    if (this.ctx) {
      if (this.ctx.state === 'suspended') void this.ctx.resume();
      return;
    }
    const ctx = new AudioContext();
    this.ctx = ctx;
    // master: gentle glue compression, then a hard limiter so nothing ever clips
    const glue = ctx.createDynamicsCompressor();
    glue.threshold.value = -16;
    glue.ratio.value = 3;
    glue.attack.value = 0.01;
    glue.release.value = 0.2;
    const limiter = ctx.createDynamicsCompressor();
    limiter.threshold.value = -3;
    limiter.knee.value = 0;
    limiter.ratio.value = 20;
    limiter.attack.value = 0.002;
    limiter.release.value = 0.08;
    glue.connect(limiter).connect(ctx.destination);
    this.master = ctx.createGain();
    this.master.gain.value = 0.85;
    this.master.connect(glue);

    this.duckGain = ctx.createGain();
    this.duckGain.connect(this.master);
    this.musicGain = ctx.createGain();
    this.musicGain.connect(this.duckGain);
    this.musicIn = ctx.createBiquadFilter();
    this.musicIn.type = 'lowpass';
    this.musicIn.frequency.value = 12000;
    this.musicIn.connect(this.musicGain);
    // a light echo for space
    const delay = ctx.createDelay(1);
    delay.delayTime.value = 30 / this.bpm; // an eighth note
    this.echo = delay;
    const fb = ctx.createGain();
    fb.gain.value = 0.28;
    const wet = ctx.createGain();
    wet.gain.value = 0.07;
    this.musicIn.connect(delay);
    delay.connect(fb).connect(delay);
    delay.connect(wet).connect(this.musicGain);
    // grit (world 4): a stepped wave shaper in parallel
    const crush = ctx.createWaveShaper();
    const curve = new Float32Array(1024);
    for (let i = 0; i < curve.length; i++) curve[i] = Math.round(((i / (curve.length - 1)) * 2 - 1) * 6) / 6;
    crush.curve = curve;
    this.gritGain = ctx.createGain();
    this.gritGain.gain.value = 0;
    this.musicIn.connect(crush).connect(this.gritGain).connect(this.musicGain);

    this.sfxGain = ctx.createGain();
    this.sfxGain.connect(this.master);
    this.toneGain = ctx.createGain();
    this.toneGain.connect(this.master);

    this.noiseBuf = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
    const data = this.noiseBuf.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;

    this.applyVolumes();
    this.applyPalette();
    this.setMood(this.mood);
    document.addEventListener('visibilitychange', () => {
      if (!this.ctx) return;
      if (document.hidden) void this.ctx.suspend();
      else void this.ctx.resume();
    });
    if (this.wanted) this.startTrack(this.wanted);
  }

  private wave(p: number, odd = false): PeriodicWave {
    const key = `${p}:${odd}`;
    let w = this.waves.get(key);
    if (!w) {
      w = sawWave(this.ctx!, p, odd);
      this.waves.set(key, w);
    }
    return w;
  }

  setVolumes(v: Volumes): void {
    this.volumes = { ...v };
    this.applyVolumes();
  }

  private applyVolumes(): void {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    this.musicGain.gain.setTargetAtTime(this.volumes.music, t, 0.05);
    this.sfxGain.gain.setTargetAtTime(this.volumes.sfx, t, 0.05);
    this.toneGain.gain.setTargetAtTime(this.volumes.tone * 0.5, t, 0.05);
  }

  // ───────────── Timbre par monde ─────────────

  /** Sound palette of a world (1 to 6); anything else gives the default one. Applied to the music in place. */
  private setWorld(world: number | undefined): boolean {
    const id = String(world ?? 1);
    const next = PALETTES[id] ? id : '1';
    if (next === this.paletteId) return false;
    this.paletteId = next;
    this.palette = PALETTES[next];
    this.applyPalette();
    this.player?.setPalette(this.palette, this.musicWaves());
    this.setMood(this.mood);
    return true;
  }

  private applyPalette(): void {
    if (!this.ctx) return;
    this.gritGain.gain.setTargetAtTime(this.palette.grit, this.ctx.currentTime, 0.1);
  }

  // ───────────── Musique ─────────────

  private musicWaves(): { lead: PeriodicWave; bass: PeriodicWave; pad: PeriodicWave } {
    const p = this.palette;
    return { lead: this.wave(p.lead.p, p.lead.odd), bass: this.wave(1.1, true), pad: this.wave(p.pad ?? 1.5, false) };
  }

  private compiledTrack(track: Track): CompiledTrack {
    let c = this.compiled.get(track.id);
    if (!c) {
      c = compileTrack(track);
      this.compiled.set(track.id, c);
    }
    return c;
  }

  /**
   * Plays an arrangement of the theme. If music is already playing, it moves to
   * this arrangement at the next bar, at the same place in the tune: the
   * music never stops between screens. `world` picks the timbres.
   */
  playTrack(track: Track | null, world = 1): void {
    this.setWorld(world);
    this.wanted = track;
    if (!this.ctx) return;
    if (!track) {
      this.player?.stop();
      this.player = null;
      return;
    }
    if (this.player) this.player.setTrack(this.compiledTrack(track));
    else this.startTrack(track);
  }

  /** Tempo of the music; it glides there over a few seconds. */
  setTempo(bpm: number): void {
    this.bpm = bpm;
    this.player?.setTempo(bpm);
    // the echo stays an eighth note long
    if (this.ctx) this.echo.delayTime.setTargetAtTime(30 / bpm, this.ctx.currentTime, 1);
  }

  private startTrack(track: Track): void {
    if (!this.ctx) return;
    this.player = new MusicPlayer(this.ctx, this.musicIn, this.musicWaves(), this.noiseBuf, this.compiledTrack(track), this.palette, this.bpm);
    this.setMood(this.mood);
  }

  /** Current beat of the music (for the visualizer), or null when none plays. */
  musicBeat(): number | null {
    return this.player ? this.player.beat() : null;
  }

  /**
   * Aiming: the music steps back (darker, lighter drums) so you can think.
   * Action: full band while the bullet flies.
   */
  setMood(mood: Mood): void {
    this.mood = mood;
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    const aim = mood === 'aim';
    // the music stays in the background while you think, but keeps its groove
    this.musicIn.frequency.setTargetAtTime(aim ? 4200 : 12000, t, aim ? 0.6 : 0.08);
    const mix = this.palette.mix;
    const p = this.player;
    if (!p) return;
    p.setMix('kick', (mix.kick ?? 1) * (aim ? 0.8 : 1), t);
    p.setMix('noise', (mix.noise ?? 1) * (aim ? 0.6 : 1), t);
    p.setMix('lead', (mix.lead ?? 1) * (aim ? 0.85 : 1), t);
    // during a shot the bullet takes the place of the arpeggio
    p.setMix('arp', this.tone ? 0 : (mix.arp ?? 1), t, 0.05);
  }

  /** Lowers the music a little during a shot, so the bullet's notes come through. */
  duck(on: boolean): void {
    if (!this.ctx) return;
    this.duckGain.gain.setTargetAtTime(on ? 0.82 : 1, this.ctx.currentTime, 0.15);
  }

  /** Time of the next sixteenth note (or `beats` subdivision) of the music. */
  private grid(beats: number, from?: number): number {
    const ctx = this.ctx!;
    const t = from ?? ctx.currentTime + 0.01;
    if (this.player) return this.player.nextGrid(t, beats);
    const len = (60 / this.bpm) * beats;
    return Math.ceil(t / len) * len;
  }

  private chordNow(t: number): { root: number; third: number } {
    if (!this.player) return { root: -3, third: 3 };
    return chordAt(this.player.compiled, this.player.beat(t));
  }

  // ───────────── Mélodie de la balle ─────────────

  /**
   * Starts the bullet's notes: on every eighth note of the music, a short
   * plucked note of the current chord, chosen by the bullet's height. The
   * music's arpeggio steps aside while it plays. `variant`: a second timbre.
   */
  toneStart(y: number, x = 0, variant = 0): void {
    if (!this.ctx) return;
    this.toneStop(0.01);
    this.hitCount = 0;
    const ctx = this.ctx;
    const env = ctx.createGain();
    env.gain.value = 0;
    const pan = ctx.createStereoPanner();
    pan.pan.value = panOf(x);
    env.connect(pan).connect(this.toneGain);
    const p = this.palette;
    const wave = variant ? this.wave(1.0, true) : this.wave(p.tone.p, p.tone.odd);
    const tone: Tone = { oscs: [], env, pan, y, x, nextT: this.grid(0.5), timer: 0, wave, variant };
    tone.timer = window.setInterval(() => this.scheduleTone(tone), 15);
    this.tone = tone;
    this.setMood(this.mood);
    this.scheduleTone(tone);
  }

  /** Schedules the next eighth notes of the bullet. */
  private scheduleTone(tone: Tone): void {
    const ctx = this.ctx!;
    if (this.tone !== tone) return;
    const ahead = ctx.currentTime + 0.06;
    while (tone.nextT < ahead) {
      const t = Math.max(tone.nextT, ctx.currentTime);
      if (Number.isFinite(tone.y)) {
        const { root, third } = this.chordNow(t);
        const hz = musicFreq(chordToneNear(tone.y, root, third)) * (tone.variant ? 0.5 : 1);
        const len = (60 / (this.player?.bpm ?? this.bpm)) * 0.5;
        // one plucked note per eighth, like a harp following the curve
        for (const [mult, level] of [[1, 1], [2.003, 0.18]] as const) {
          const o = ctx.createOscillator();
          o.setPeriodicWave(tone.wave);
          o.frequency.value = hz * mult;
          const g = ctx.createGain();
          g.gain.setValueAtTime(0, t);
          g.gain.linearRampToValueAtTime(0.42 * level, t + 0.004);
          g.gain.setTargetAtTime(0.0001, t + 0.012, len * 0.32);
          o.connect(g).connect(tone.env);
          o.start(t);
          o.stop(t + len * 1.8);
          tone.oscs.push(o);
        }
        tone.env.gain.setValueAtTime(1, t);
        if (tone.oscs.length > 12) tone.oscs.splice(0, tone.oscs.length - 12);
      }
      tone.nextT = this.grid(0.5, t + 0.001);
    }
  }

  toneSet(y: number, x?: number): void {
    if (!this.ctx || !this.tone) return;
    this.tone.y = y;
    if (x !== undefined) {
      this.tone.x = x;
      this.tone.pan.pan.setTargetAtTime(panOf(x), this.ctx.currentTime, 0.05);
    }
  }

  toneStop(fade = 0.08): void {
    if (!this.ctx || !this.tone) return;
    const { oscs, env, timer } = this.tone;
    window.clearInterval(timer);
    const t = this.ctx.currentTime;
    env.gain.cancelScheduledValues(t);
    env.gain.setValueAtTime(env.gain.value, t);
    env.gain.linearRampToValueAtTime(0, t + fade);
    oscs.forEach((o) => {
      try {
        o.stop(t + fade + 0.02);
      } catch {
        /* already stopped */
      }
    });
    this.tone = null;
    this.setMood(this.mood);
  }

  // ───────────── Notes de cible ─────────────

  /**
   * A target is hit: a bell note from the current chord, on the next sixteenth.
   * Each hit of the same shot climbs the chord; a bullseye adds a high sparkle.
   */
  hitNote(x: number, bull = false, octave = 0): void {
    if (!this.ctx) return;
    const t = this.grid(0.25);
    const { root, third } = this.chordNow(t);
    const steps = [0, third, 7, 12, 12 + third, 19, 24];
    const s = root + 24 + octave + steps[Math.min(this.hitCount++, steps.length - 1)];
    const pan = panOf(x);
    this.bell(musicFreq(s), t, 0.2, 0.9, pan);
    this.bell(musicFreq(s - 12), t, 0.08, 0.5, pan);
    this.noise('highpass', 7000, 4000, t, 0.15, 0.06, pan);
    if (bull) {
      const t2 = this.grid(0.25, t + 0.01);
      this.bell(musicFreq(s + 12), t2, 0.16, 1.4, pan);
      this.bell(musicFreq(s + 19), t2 + 0.06, 0.07, 1.1, pan);
      this.noise('highpass', 9000, 6000, t2, 0.4, 0.05, pan);
    }
  }

  /** Victory: a short phrase that lands on the next bar, in the key of the music. */
  winStinger(): void {
    if (!this.ctx) return;
    const t = this.grid(1);
    const len = 60 / (this.player?.bpm ?? this.bpm) / 2; // eighth notes
    // D F A D, then a D major chord to finish bright
    [-3, 0, 4, 9].forEach((s, i) => this.bell(musicFreq(s + 24), t + i * len, 0.16, 0.5));
    const end = t + 4 * len;
    [-3, 1, 4, 9].forEach((s) => this.bell(musicFreq(s + 24), end, 0.1, 1.6));
    this.noise('highpass', 6000, 3000, end, 0.6, 0.05);
    // the music swells, then settles
    const now = this.ctx.currentTime;
    this.musicIn.frequency.setTargetAtTime(12000, now, 0.05);
  }

  // ───────────── Bruitages ─────────────

  private out(pan = 0): AudioNode {
    if (!pan) return this.sfxGain;
    const p = this.ctx!.createStereoPanner();
    p.pan.value = pan;
    p.connect(this.sfxGain);
    return p;
  }

  private bell(f: number, t: number, peak: number, dur: number, pan = 0): void {
    const ctx = this.ctx!;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(peak, t + 0.004);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    g.connect(this.out(pan));
    for (const [mult, type, lvl] of [
      [1, 'sine', 1],
      [2, 'triangle', 0.25],
      [3, 'sine', 0.12],
    ] as const) {
      const o = ctx.createOscillator();
      o.type = type;
      o.frequency.value = f * mult;
      const og = ctx.createGain();
      og.gain.value = lvl;
      o.connect(og).connect(g);
      o.start(t);
      o.stop(t + dur + 0.05);
    }
  }

  private osc(type: OscillatorType, f0: number, f1: number, t: number, dur: number, peak: number, attack = 0.005, pan = 0): void {
    const ctx = this.ctx!;
    const o = ctx.createOscillator();
    o.type = type;
    o.frequency.setValueAtTime(f0, t);
    o.frequency.exponentialRampToValueAtTime(Math.max(1, f1), t + dur);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(peak, t + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g).connect(this.out(pan));
    o.start(t);
    o.stop(t + dur + 0.02);
  }

  private noise(type: BiquadFilterType, f0: number, f1: number, t: number, dur: number, peak: number, pan = 0, q = 1): void {
    const ctx = this.ctx!;
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuf;
    const filt = ctx.createBiquadFilter();
    filt.type = type;
    filt.Q.value = q;
    filt.frequency.setValueAtTime(f0, t);
    filt.frequency.exponentialRampToValueAtTime(Math.max(1, f1), t + dur);
    const g = ctx.createGain();
    g.gain.setValueAtTime(peak, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    src.connect(filt).connect(g).connect(this.out(pan));
    src.start(t, Math.random() * 0.5);
    src.stop(t + dur + 0.02);
  }

  /**
   * Short sound effect. `param` depends on the sound (star number, slider
   * value, team...); `x` places it left or right.
   */
  sfx(name: SfxName, param = 0, x?: number): void {
    if (!this.ctx) return;
    const t = this.ctx.currentTime + 0.005;
    const pan = x === undefined ? 0 : panOf(x);
    switch (name) {
      case 'click':
        this.osc('square', 1400, 900, t, 0.03, 0.05);
        break;
      case 'key':
        // keypad: a soft wooden tap
        this.osc('triangle', 1250, 700, t, 0.05, 0.1, 0.002);
        this.noise('bandpass', 2500, 1800, t, 0.03, 0.05, 0, 3);
        break;
      case 'tick': {
        // slider: a tiny blip whose pitch follows the value (throttled)
        const now = this.ctx.currentTime;
        if (now - this.lastTick < 0.035) return;
        this.lastTick = now;
        const deg = Math.round(Math.max(-10, Math.min(10, param)) * 0.9);
        const f = musicFreq(scaleSemitone(deg) + 24);
        this.osc('sine', f, f, t, 0.05, 0.06, 0.002);
        break;
      }
      case 'rail':
        this.osc('sine', 260, 520, t, 0.2, 0.12, 0.02);
        break;
      case 'fire': {
        // param = team in 1 vs 1 (orange is lower and grittier)
        const k = param ? 0.7 : 1;
        this.osc(param ? 'sawtooth' : 'square', 900 * k, 200 * k, t, 0.14, 0.07, 0.005, pan);
        this.noise('highpass', 5000 * k, 2000 * k, t, 0.08, 0.12, pan);
        break;
      }
      case 'hit':
        this.hitNote(x ?? 10, false, param ? -5 : 0);
        break;
      case 'regrow':
        this.osc('sine', 190, 130, t, 0.18, 0.22, 0.005, pan);
        break;
      case 'phase':
        this.osc('sine', 180, 1500, t, 0.35, 0.14, 0.05, pan);
        this.osc('triangle', 900, 120, t, 0.35, 0.06, 0.05, pan);
        break;
      case 'explode':
        this.noise('lowpass', 2200, 100, t, 0.7, 0.7, pan);
        this.osc('sine', 110, 32, t, 0.45, 0.5, 0.005, pan);
        break;
      case 'crunch':
        // rock breaking: low thump plus a few gritty grains
        this.osc('sine', 90, 35, t, 0.35, 0.45, 0.003, pan);
        for (let i = 0; i < 5; i++) {
          const dt = i * 0.025 + Math.random() * 0.02;
          this.noise('bandpass', 900 + Math.random() * 1600, 300, t + dt, 0.09, 0.25, pan, 4);
        }
        this.noise('lowpass', 1500, 120, t, 0.5, 0.35, pan);
        break;
      case 'out':
        this.noise('bandpass', 2500, 500, t, 0.45, 0.12, pan);
        break;
      case 'win':
        this.winStinger();
        break;
      case 'lose':
        this.osc('sine', 440, 200, t, 0.6, 0.15);
        this.osc('sine', 330, 150, t + 0.1, 0.6, 0.1);
        break;
      case 'error':
        this.osc('square', 150, 140, t, 0.1, 0.06);
        this.osc('square', 150, 140, t + 0.13, 0.1, 0.06);
        break;
      case 'star':
        this.osc('sine', semitoneToFreq(19 + param * 5), semitoneToFreq(19 + param * 5), t, 0.5, 0.18);
        this.osc('triangle', semitoneToFreq(31 + param * 5), semitoneToFreq(31 + param * 5), t, 0.3, 0.05);
        break;
      case 'hint':
        this.osc('triangle', 660, 990, t, 0.22, 0.08, 0.02);
        break;
      case 'achievement':
        // a rising major arpeggio with a bell on top
        [12, 16, 19, 24].forEach((s, i) => this.osc('triangle', semitoneToFreq(s), semitoneToFreq(s), t + i * 0.08, 0.35, 0.09, 0.005));
        this.osc('sine', semitoneToFreq(36), semitoneToFreq(36), t + 0.32, 0.9, 0.07, 0.005);
        break;
    }
  }
}
