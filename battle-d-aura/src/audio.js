// Procedural Web Audio API sound engine for Battle d'Aura:
// Phonk-style street beat (808 kick, cowbell riff, clap, hi-hat) + Vine Boom, shutter, crowd cheer, record scratch.

export class SoundEngine {
  constructor() {
    this.ctx = null;
    this.enabled = true;
    this.musicRunning = false;
    this.stepTimer = null;
    this.stepIndex = 0;
    this.bpm = 122;
    this.intensity = 0; // 0..1 based on hype
  }

  ensureContext() {
    if (!this.enabled) return null;
    if (!this.ctx && typeof window !== 'undefined') {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (AudioCtx) {
        this.ctx = new AudioCtx();
      }
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  setEnabled(flag) {
    this.enabled = Boolean(flag);
    if (!this.enabled) {
      this.stopMusic();
    }
  }

  setIntensity(value) {
    this.intensity = Math.max(0, Math.min(1, value));
  }

  startMusic(bpm = 122) {
    this.bpm = bpm;
    if (!this.enabled) return;
    const ctx = this.ensureContext();
    if (!ctx || this.musicRunning) return;

    this.musicRunning = true;
    this.stepIndex = 0;
    const stepMs = (60 / this.bpm / 4) * 1000;

    this.stepTimer = setInterval(() => {
      if (!this.enabled || !this.musicRunning) return;
      this.playBeatStep(this.stepIndex);
      this.stepIndex = (this.stepIndex + 1) % 16;
    }, stepMs);
  }

  stopMusic() {
    this.musicRunning = false;
    if (this.stepTimer) {
      clearInterval(this.stepTimer);
      this.stepTimer = null;
    }
  }

  playBeatStep(step) {
    const ctx = this.ctx;
    if (!ctx || ctx.state !== 'running') return;
    const now = ctx.currentTime;

    // 808 Kick pattern
    if (step === 0 || step === 6 || step === 10 || (this.intensity > 0.6 && step === 14)) {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(125, now);
      osc.frequency.exponentialRampToValueAtTime(38, now + 0.14);
      gain.gain.setValueAtTime(0.18, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.2);
      osc.connect(gain).connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.21);
    }

    // Crisp Clap on 4 & 12
    if (step === 4 || step === 12) {
      this.playNoiseBurst(now, 0.08, 1200, 0.09);
    }

    // Hi-hat groove
    if (step % 2 === 0 || (this.intensity > 0.4 && step === 15)) {
      this.playNoiseBurst(now, 0.03, 6500, step % 4 === 2 ? 0.045 : 0.025);
    }

    // Iconic Phonk Cowbell motif
    const cowbellNotes = {
      0: 540,
      3: 640,
      6: 540,
      8: 720,
      11: 640,
      14: 480
    };
    const freq = cowbellNotes[step];
    if (freq && (this.intensity > 0.2 || step === 0 || step === 8 || step === 14)) {
      const osc1 = ctx.createOscillator();
      const osc2 = ctx.createOscillator();
      const filter = ctx.createBiquadFilter();
      const gain = ctx.createGain();
      osc1.type = 'square';
      osc2.type = 'square';
      osc1.frequency.setValueAtTime(freq, now);
      osc2.frequency.setValueAtTime(freq * 1.48, now);
      filter.type = 'bandpass';
      filter.frequency.setValueAtTime(freq * 1.2, now);
      filter.Q.value = 3.2;
      gain.gain.setValueAtTime(0.042 + this.intensity * 0.025, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.12);
      osc1.connect(filter);
      osc2.connect(filter);
      filter.connect(gain).connect(ctx.destination);
      osc1.start(now);
      osc2.start(now);
      osc1.stop(now + 0.13);
      osc2.stop(now + 0.13);
    }
  }

  playNoiseBurst(startTime, duration, highpassHz, volume) {
    const ctx = this.ctx;
    if (!ctx) return;
    const bufferSize = Math.max(1, Math.floor(ctx.sampleRate * duration));
    const buffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < bufferSize; i++) {
      data[i] = Math.random() * 2 - 1;
    }
    const noise = ctx.createBufferSource();
    noise.buffer = buffer;

    const filter = ctx.createBiquadFilter();
    filter.type = 'highpass';
    filter.frequency.setValueAtTime(highpassHz, startTime);

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(volume, startTime);
    gain.gain.exponentialRampToValueAtTime(0.001, startTime + duration);

    noise.connect(filter).connect(gain).connect(ctx.destination);
    noise.start(startTime);
    noise.stop(startTime + duration + 0.01);
  }

  playTap() {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(520, now);
    osc.frequency.exponentialRampToValueAtTime(280, now + 0.06);
    gain.gain.setValueAtTime(0.11, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.07);
    osc.connect(gain).connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.08);
  }

  // Iconic dramatic "VINE BOOM" bass hit for Perfect Aura / Mewing / Piccolo
  playVineBoom(extraHeavy = false) {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(extraHeavy ? 115 : 95, now);
    osc.frequency.exponentialRampToValueAtTime(28, now + 0.42);
    gain.gain.setValueAtTime(extraHeavy ? 0.36 : 0.26, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.55);
    osc.connect(gain).connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.56);

    // Camera flash click on top
    this.playNoiseBurst(now, 0.04, 3400, 0.08);
  }

  // Record scratch / cringe descending buzz
  playMalaise() {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(260, now);
    osc.frequency.linearRampToValueAtTime(140, now + 0.14);
    osc.frequency.linearRampToValueAtTime(92, now + 0.32);
    gain.gain.setValueAtTime(0.12, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.34);
    osc.connect(gain).connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.35);
  }

  playUltimate() {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    this.playVineBoom(true);
    const notes = [440, 554.37, 659.25, 880];
    notes.forEach((n, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(n, now + idx * 0.06);
      gain.gain.setValueAtTime(0.12, now + idx * 0.06);
      gain.gain.exponentialRampToValueAtTime(0.001, now + idx * 0.06 + 0.42);
      osc.connect(gain).connect(ctx.destination);
      osc.start(now + idx * 0.06);
      osc.stop(now + idx * 0.06 + 0.45);
    });
  }

  playVictory(won) {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const seq = won ? [523.25, 659.25, 783.99, 1046.5] : [330, 293.66, 246.94];
    seq.forEach((n, i) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = won ? 'triangle' : 'sawtooth';
      osc.frequency.setValueAtTime(n, now + i * 0.11);
      gain.gain.setValueAtTime(0.11, now + i * 0.11);
      gain.gain.exponentialRampToValueAtTime(0.001, now + i * 0.11 + 0.36);
      osc.connect(gain).connect(ctx.destination);
      osc.start(now + i * 0.11);
      osc.stop(now + i * 0.11 + 0.38);
    });
  }
}
