/**
 * Procedural 8-bit Retro Chiptune Sound Effects + Background Music (Web Audio API).
 * Zero external audio files needed.
 */

let sharedCtx = null;

/** One AudioContext for both SFX and music (created lazily after a user gesture). */
function getAudioContext() {
  if (!sharedCtx) {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    sharedCtx = new AC();
  }
  if (sharedCtx.state === 'suspended') {
    sharedCtx.resume().catch(() => {});
  }
  return sharedCtx;
}

class RetroSFX {
  constructor() {
    this.enabled = true;
  }

  _ensureCtx() {
    return this.enabled ? getAudioContext() : null;
  }

  _tone(freq, duration, type = 'square', volume = 0.08, delay = 0) {
    const ctx = this._ensureCtx();
    if (!ctx) return;
    const now = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    gain.gain.setValueAtTime(volume, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + duration);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + duration);
  }

  click() {
    this._tone(520, 0.05, 'square', 0.05);
  }

  takeGem() {
    this._tone(440, 0.07, 'square', 0.07, 0);
    this._tone(660, 0.09, 'square', 0.07, 0.06);
  }

  reserve() {
    this._tone(330, 0.08, 'triangle', 0.09, 0);
    this._tone(494, 0.11, 'triangle', 0.09, 0.07);
  }

  craft() {
    this._tone(523.25, 0.08, 'square', 0.08, 0);
    this._tone(659.25, 0.08, 'square', 0.08, 0.07);
    this._tone(783.99, 0.14, 'square', 0.08, 0.14);
  }

  patron() {
    const notes = [523.25, 659.25, 783.99, 1046.5];
    notes.forEach((n, i) => this._tone(n, 0.12, 'square', 0.09, i * 0.08));
  }

  victory() {
    const notes = [523.25, 659.25, 783.99, 1046.5, 987.77, 1046.5];
    notes.forEach((n, i) => this._tone(n, 0.15, 'square', 0.09, i * 0.1));
  }

  worldEvent() {
    const notes = [392, 523.25, 466.16, 622.25, 783.99];
    notes.forEach((n, i) => this._tone(n, 0.14, 'triangle', 0.11, i * 0.09));
  }

  achievement() {
    const notes = [659.25, 830.61, 987.77, 1318.51];
    notes.forEach((n, i) => this._tone(n, i === 3 ? 0.3 : 0.09, 'square', 0.07, i * 0.07));
  }

  error() {
    this._tone(180, 0.12, 'sawtooth', 0.07, 0);
    this._tone(140, 0.14, 'sawtooth', 0.07, 0.1);
  }
}

export const sfx = new RetroSFX();

// =========================================================================
// BACKGROUND MUSIC — "Cozy Workshop": 16 bars, C major, ~43 s seamless loop
// =========================================================================
const EIGHTH = 60 / 90 / 2; // seconds per eighth note at 90 BPM
const STEPS_PER_BAR = 8;
const LOOKAHEAD_S = 0.6;
const SCHEDULER_MS = 120;
const MUSIC_VOLUME = 0.34; // sits underneath the sound effects

// One entry per eighth note: note name, '-' = hold previous, '.' = rest
const LEAD = [
  'E5 -  G5 -  A5 G5 E5 - ', 'C5 -  D5 E5 -  -  D5 C5', 'A4 -  C5 -  D5 C5 A4 - ', 'G4 -  B4 D5 -  -  .  . ',
  'E5 -  G5 -  A5 G5 E5 D5', 'B4 -  D5 E5 -  G5 -  E5', 'F5 -  E5 D5 C5 -  A4 C5', 'D5 -  -  -  B4 -  .  . ',
  'A5 -  G5 E5 -  C5 D5 E5', 'G5 -  E5 B4 -  -  D5 - ', 'F5 -  A5 -  G5 F5 E5 F5', 'E5 -  -  C5 G4 -  .  . ',
  'F5 -  D5 A4 -  D5 E5 F5', 'D5 -  B4 G4 -  B4 D5 - ', 'C5 -  E5 -  G5 -  E5 - ', 'D5 -  C5 B4 -  -  .  . '
].flatMap(bar => bar.trim().split(/\s+/));

// [bass root, bass fifth, three arpeggio tones] per bar
const CHORDS = {
  C: ['C3', 'G2', ['C4', 'E4', 'G4']],
  Am: ['A2', 'E3', ['C4', 'E4', 'A4']],
  F: ['F2', 'C3', ['C4', 'F4', 'A4']],
  G: ['G2', 'D3', ['B3', 'D4', 'G4']],
  Em: ['E2', 'B2', ['B3', 'E4', 'G4']],
  Dm: ['D3', 'A2', ['D4', 'F4', 'A4']]
};
const PROGRESSION = ['C', 'Am', 'F', 'G', 'C', 'Em', 'F', 'G', 'Am', 'Em', 'F', 'C', 'Dm', 'G', 'C', 'G'];
const ARPEGGIO = [0, 2, 1, 2, 0, 2, 1, 2];

const SEMITONES = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };

function noteToFreq(note) {
  const midi = SEMITONES[note[0]] + (Number(note[1]) + 1) * 12;
  return 440 * 2 ** ((midi - 69) / 12);
}

/** 25% duty pulse wave: softer and more "handheld console" than a plain square. */
function createPulseWave(ctx) {
  const harmonics = 24;
  const real = new Float32Array(harmonics);
  const imag = new Float32Array(harmonics);
  for (let n = 1; n < harmonics; n++) {
    real[n] = (2 / (n * Math.PI)) * Math.sin(n * Math.PI * 0.5);
    imag[n] = (2 / (n * Math.PI)) * (1 - Math.cos(n * Math.PI * 0.5));
  }
  return ctx.createPeriodicWave(real, imag);
}

export class ChiptuneMusic {
  constructor() {
    this.playing = false;
    this._timer = null;
    this._bus = null;
    this._step = 0;
    this._nextTime = 0;
  }

  /** Start or continue the loop. Call from a user gesture. */
  start() {
    if (this.playing) return;
    const ctx = getAudioContext();
    if (!ctx) return;
    this.playing = true;
    this._bus = this.createBus(ctx, ctx.destination);
    this._bus.output.gain.setValueAtTime(0.0001, ctx.currentTime);
    this._bus.output.gain.exponentialRampToValueAtTime(MUSIC_VOLUME, ctx.currentTime + 0.8);
    this._nextTime = ctx.currentTime + 0.08; // _step is kept, so pausing resumes the tune
    this._schedule(ctx);
    this._timer = setInterval(() => this._schedule(ctx), SCHEDULER_MS);
  }

  stop() {
    if (!this.playing) return;
    this.playing = false;
    clearInterval(this._timer);
    const { output } = this._bus;
    const now = output.context.currentTime;
    const level = output.gain.value;
    output.gain.cancelScheduledValues(now);
    output.gain.setValueAtTime(level, now);
    output.gain.setTargetAtTime(0, now, 0.08);
    setTimeout(() => output.disconnect(), 600);
    this._bus = null;
  }

  createBus(ctx, destination) {
    const input = ctx.createBiquadFilter();
    input.type = 'lowpass';
    input.frequency.value = 2600;
    const output = ctx.createGain();
    output.gain.value = MUSIC_VOLUME;
    input.connect(output);
    output.connect(destination);
    return { input, output, pulse: createPulseWave(ctx) };
  }

  _schedule(ctx) {
    // After a long stall (e.g. a throttled background tab) skip ahead rather
    // than firing every missed note at once.
    if (this._nextTime < ctx.currentTime) this._nextTime = ctx.currentTime + 0.05;
    while (this._nextTime < ctx.currentTime + LOOKAHEAD_S) {
      this.scheduleStep(ctx, this._bus, this._step, this._nextTime);
      this._step = (this._step + 1) % LEAD.length;
      this._nextTime += EIGHTH;
    }
  }

  /** Queue every voice for one eighth-note step (also usable with OfflineAudioContext). */
  scheduleStep(ctx, bus, step, time) {
    const beat = step % STEPS_PER_BAR;
    const [root, fifth, tones] = CHORDS[PROGRESSION[Math.floor(step / STEPS_PER_BAR)]];

    const note = LEAD[step];
    if (note !== '-' && note !== '.') {
      let length = 1;
      while (LEAD[step + length] === '-') length++;
      this._voice(ctx, bus, { note, time, duration: length * EIGHTH * 0.95, volume: 0.11, wave: bus.pulse });
    }
    this._voice(ctx, bus, { note: tones[ARPEGGIO[beat]], time, duration: EIGHTH * 0.8, volume: 0.075, wave: 'triangle' });
    if (beat === 0) this._voice(ctx, bus, { note: root, time, duration: EIGHTH * 3.4, volume: 0.2, wave: 'triangle' });
    if (beat === 4) this._voice(ctx, bus, { note: fifth, time, duration: EIGHTH * 2.6, volume: 0.16, wave: 'triangle' });
  }

  _voice(ctx, bus, { note, time, duration, volume, wave }) {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    if (typeof wave === 'string') osc.type = wave;
    else osc.setPeriodicWave(wave);
    osc.frequency.value = noteToFreq(note);
    gain.gain.setValueAtTime(0.0001, time);
    gain.gain.exponentialRampToValueAtTime(volume, time + 0.015);
    gain.gain.exponentialRampToValueAtTime(volume * 0.45, time + duration * 0.6);
    gain.gain.exponentialRampToValueAtTime(0.0001, time + duration);
    osc.connect(gain);
    gain.connect(bus.input);
    osc.start(time);
    osc.stop(time + duration + 0.02);
  }
}

export const music = new ChiptuneMusic();
