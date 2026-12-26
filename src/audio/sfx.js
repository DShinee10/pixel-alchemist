/**
 * Procedural 8-bit Retro Chiptune Sound Effects (Web Audio API).
 * Zero external audio files needed.
 */

class RetroSFX {
  constructor() {
    this.enabled = true;
    this.ctx = null;
  }

  _ensureCtx() {
    if (!this.enabled) return null;
    if (!this.ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return null;
      this.ctx = new AC();
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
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

  error() {
    this._tone(180, 0.12, 'sawtooth', 0.07, 0);
    this._tone(140, 0.14, 'sawtooth', 0.07, 0.1);
  }
}

export const sfx = new RetroSFX();
