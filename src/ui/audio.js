export class LyreAudio {
  constructor() {
    this.ctx = null;
    this.muted = false;
  }

  ensureContext() {
    if (this.muted) return null;
    if (typeof window === 'undefined') return null;
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return null;
    if (!this.ctx) {
      try {
        this.ctx = new AudioCtx();
      } catch (_) {
        return null;
      }
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  toggleMute() {
    this.muted = !this.muted;
    return this.muted;
  }

  pluck(freq, delay = 0, duration = 0.28, volume = 0.08, type = 'triangle') {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime + delay;

    const osc = ctx.createOscillator();
    const harm = ctx.createOscillator();
    const gain = ctx.createGain();

    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);

    harm.type = 'sine';
    harm.frequency.setValueAtTime(freq * 2, now);

    const harmGain = ctx.createGain();
    harmGain.gain.setValueAtTime(0.25, now);

    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.exponentialRampToValueAtTime(volume, now + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);

    osc.connect(gain);
    harm.connect(harmGain);
    harmGain.connect(gain);
    gain.connect(ctx.destination);

    osc.start(now);
    harm.start(now);
    osc.stop(now + duration + 0.02);
    harm.stop(now + duration + 0.02);
  }

  // Gamme dorienne grecque (Ré : D4=293.7, E4=329.6, F4=349.2, G4=392.0, A4=440.0, B4=493.9, C5=523.3, D5=587.3, A5=880)
  playBuild() {
    this.pluck(293.66, 0, 0.16, 0.065);
    this.pluck(440.0, 0.05, 0.2, 0.055);
  }

  playDemolish() {
    this.pluck(196.0, 0, 0.16, 0.07, 'sawtooth');
    this.pluck(146.83, 0.06, 0.2, 0.06, 'triangle');
  }

  playCoin() {
    this.pluck(587.33, 0, 0.18, 0.055, 'sine');
    this.pluck(880.0, 0.07, 0.22, 0.05, 'sine');
  }

  playUpgrade() {
    this.pluck(392.0, 0, 0.2, 0.06);
    this.pluck(493.88, 0.07, 0.22, 0.06);
    this.pluck(587.33, 0.14, 0.3, 0.065);
  }

  playBlessing() {
    this.pluck(440.0, 0, 0.28, 0.055, 'sine');
    this.pluck(523.25, 0.08, 0.3, 0.055, 'sine');
    this.pluck(659.25, 0.16, 0.38, 0.06, 'sine');
  }

  playSanctuaryComplete() {
    const notes = [293.66, 349.23, 440.0, 587.33, 659.25, 880.0];
    notes.forEach((f, idx) => this.pluck(f, idx * 0.09, 0.48, 0.075));
  }

  playVictory() {
    const chord = [293.66, 392.0, 440.0, 587.33, 739.99, 880.0];
    chord.forEach((f, idx) => this.pluck(f, idx * 0.1, 0.65, 0.085));
  }

  handleSimEvent(name) {
    switch (name) {
      case 'build':
        this.playBuild();
        break;
      case 'demolish':
        this.playDemolish();
        break;
      case 'coin':
        this.playCoin();
        break;
      case 'upgrade':
        this.playUpgrade();
        break;
      case 'blessing':
        this.playBlessing();
        break;
      case 'sanctuary_complete':
        this.playSanctuaryComplete();
        break;
      case 'victory':
        this.playVictory();
        break;
      default:
        break;
    }
  }
}
