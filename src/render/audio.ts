/** 2-octave C-major pentatonic scale frequencies (C4 -> C6) */
export const PENTATONIC_SCALE = [
  261.63, 293.66, 329.63, 392.0, 440.0, 523.25, 587.33, 659.25, 783.99, 880.0, 1046.5,
];

const COMBO_RESET_MS = 1400;

class SoundEngine {
  private ctx: AudioContext | null = null;
  public muted = false;
  public comboCount = 0;
  private lastComboAt = 0;

  private ensureContext(): AudioContext | null {
    if (this.muted) return null;
    if (!this.ctx && typeof window !== 'undefined') {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (AudioCtx) {
        this.ctx = new AudioCtx();
      }
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      void this.ctx.resume();
    }
    return this.ctx;
  }

  public advanceCombo(nowMs = typeof performance !== 'undefined' ? performance.now() : Date.now()): number {
    if (nowMs - this.lastComboAt > COMBO_RESET_MS) {
      this.comboCount = 1;
    } else {
      this.comboCount = Math.min(32, this.comboCount + 1);
    }
    this.lastComboAt = nowMs;
    return this.comboCount;
  }

  public resetCombo(): void {
    this.comboCount = 0;
    this.lastComboAt = 0;
  }

  public getComboFrequency(step = this.comboCount): number {
    const idx = Math.min(PENTATONIC_SCALE.length - 1, Math.max(0, step - 1));
    return PENTATONIC_SCALE[idx];
  }

  private playTone(
    freq: number,
    endFreq: number,
    duration: number,
    type: OscillatorType = 'sine',
    gainVal = 0.08,
    delay = 0,
  ): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    osc.frequency.exponentialRampToValueAtTime(Math.max(40, endFreq), now + duration);

    gain.gain.setValueAtTime(gainVal, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + duration);

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + duration);
  }

  playSelect(): void {
    this.playTone(420, 660, 0.075, 'triangle', 0.09);
  }

  playPop(): void {
    const step = this.advanceCombo();
    const note = this.getComboFrequency(step);
    // Woody marimba fundamental + crisp percussive transient
    this.playTone(note, note * 1.12, 0.085, 'triangle', 0.065);
    this.playTone(note * 2, note * 1.5, 0.04, 'sine', 0.025);
    if (step >= 8) {
      this.playTone(note * 1.5, note * 1.52, 0.1, 'sine', 0.022, 0.015);
    }
  }

  playIceCrack(): void {
    this.playTone(1320, 1880, 0.06, 'sine', 0.06);
    this.playTone(980, 740, 0.08, 'triangle', 0.04, 0.02);
  }

  playCrateBreak(): void {
    this.playTone(190, 95, 0.14, 'triangle', 0.13);
    this.playTone(523.25, 783.99, 0.16, 'sine', 0.08, 0.04);
  }

  playBlocked(): void {
    this.playTone(175, 130, 0.07, 'triangle', 0.07);
    this.playTone(150, 115, 0.08, 'triangle', 0.06, 0.08);
  }

  playSlotClear(): void {
    const root = this.getComboFrequency(Math.max(1, this.comboCount));
    this.playTone(root, root * 1.02, 0.12, 'triangle', 0.08);
    this.playTone(root * 1.25, root * 1.27, 0.14, 'triangle', 0.07, 0.045);
    this.playTone(root * 1.5, root * 1.52, 0.16, 'sine', 0.06, 0.09);
  }

  playAssist(): void {
    this.playTone(440, 880, 0.16, 'sine', 0.1);
    this.playTone(659.25, 1046.5, 0.18, 'triangle', 0.06, 0.05);
  }

  playBlaster(): void {
    const step = this.advanceCombo();
    const note = this.getComboFrequency(step);
    this.playTone(170, 75, 0.07, 'triangle', 0.09);
    this.playTone(note, note * 1.15, 0.065, 'sine', 0.055, 0.01);
  }

  playBalloonPop(): void {
    const step = this.advanceCombo();
    const note = this.getComboFrequency(step);
    this.playTone(note * 1.4, note * 2.2, 0.055, 'sine', 0.075);
    this.playTone(320, 120, 0.035, 'triangle', 0.06);
  }

  playNutClink(): void {
    const step = this.advanceCombo();
    const note = this.getComboFrequency(step);
    this.playTone(1180, 1460, 0.025, 'triangle', 0.045);
    this.playTone(1320, 1620, 0.025, 'triangle', 0.04, 0.03);
    this.playTone(note * 1.5, note * 1.52, 0.11, 'sine', 0.07, 0.055);
  }

  playLiquidPour(): void {
    const step = this.advanceCombo();
    const note = this.getComboFrequency(step);
    this.playTone(note * 0.72, note * 1.38, 0.14, 'sine', 0.07);
    this.playTone(note * 1.08, note * 1.68, 0.13, 'sine', 0.045, 0.07);
  }

  playWin(): void {
    this.resetCombo();
    const notes = [523.25, 659.25, 783.99, 1046.5];
    notes.forEach((n, idx) => {
      this.playTone(n, n * 1.02, 0.2, 'triangle', 0.1, idx * 0.085);
    });
  }

  playJam(): void {
    this.resetCombo();
    this.playTone(260, 140, 0.28, 'sawtooth', 0.08);
  }
}

export const sfx = new SoundEngine();
