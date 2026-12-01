class SoundEngine {
  private ctx: AudioContext | null = null;
  public muted = false;

  private ensureCtx(): AudioContext | null {
    if (this.muted || typeof window === 'undefined') return null;
    if (!this.ctx) {
      const AC = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!AC) return null;
      this.ctx = new AC();
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  private tone(freq: number, duration: number, type: OscillatorType = 'sine', gain = 0.06, delay = 0) {
    const ctx = this.ensureCtx();
    if (!ctx) return;
    try {
      const start = ctx.currentTime + delay;
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(freq, start);
      g.gain.setValueAtTime(0.0001, start);
      g.gain.linearRampToValueAtTime(gain, start + 0.012);
      g.gain.exponentialRampToValueAtTime(0.0001, start + duration);
      osc.connect(g);
      g.connect(ctx.destination);
      osc.start(start);
      osc.stop(start + duration + 0.02);
    } catch {
      // ignore audio context errors in restricted environments
    }
  }

  public click() {
    const jitter = 0.96 + Math.random() * 0.08;
    this.tone(860 * jitter, 0.08, 'triangle', 0.04);
  }

  public step() {
    const jitter = 0.92 + Math.random() * 0.16;
    this.tone(135 * jitter, 0.045, 'sine', 0.02);
  }

  public cut() {
    this.tone(420, 0.06, 'sawtooth', 0.04, 0);
    this.tone(680, 0.09, 'sawtooth', 0.035, 0.05);
  }

  public weld() {
    this.tone(240, 0.16, 'sawtooth', 0.05, 0);
    this.tone(520, 0.14, 'triangle', 0.045, 0.07);
    this.tone(920, 0.12, 'sine', 0.04, 0.14);
  }

  public error() {
    this.tone(165, 0.18, 'sawtooth', 0.08, 0);
    this.tone(125, 0.28, 'sawtooth', 0.08, 0.12);
  }

  public buildSuccess() {
    [523.25, 659.25, 783.99].forEach((f, i) => {
      this.tone(f, 0.24, 'triangle', 0.065, i * 0.085);
    });
  }

  public payoutCascade() {
    [987.77, 1174.66, 1318.51, 1567.98, 1760].forEach((f, i) => {
      this.tone(f, 0.2, 'triangle', 0.05, i * 0.065);
    });
  }

  public fanfare() {
    [523.25, 659.25, 783.99, 1046.5].forEach((f, i) => {
      this.tone(f, 0.36, 'triangle', 0.075, i * 0.11);
    });
  }
}

export const sound = new SoundEngine();
