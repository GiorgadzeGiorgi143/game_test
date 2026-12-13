class SoundEngine {
  private audioCtx: AudioContext | null = null;
  private enabled = true;

  public setEnabled(enabled: boolean): void {
    this.enabled = enabled;
  }

  public isEnabled(): boolean {
    return this.enabled;
  }

  private ensureAudio(): AudioContext | null {
    if (!this.enabled) return null;
    if (!this.audioCtx) {
      const Ctx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext })
          .webkitAudioContext;
      if (Ctx) {
        this.audioCtx = new Ctx();
      }
    }
    if (this.audioCtx && this.audioCtx.state === 'suspended') {
      this.audioCtx.resume().catch(() => {});
    }
    return this.audioCtx;
  }

  private playTone(
    freqStart: number,
    freqEnd: number,
    duration: number,
    type: OscillatorType = 'sine',
    volume = 0.08,
    delay = 0,
  ): void {
    const ac = this.ensureAudio();
    if (!ac) return;
    try {
      const startTime = ac.currentTime + delay;
      const osc = ac.createOscillator();
      const gain = ac.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(freqStart, startTime);
      osc.frequency.exponentialRampToValueAtTime(
        Math.max(40, freqEnd),
        startTime + duration,
      );
      gain.gain.setValueAtTime(0.0001, startTime);
      gain.gain.linearRampToValueAtTime(volume, startTime + 0.01);
      gain.gain.exponentialRampToValueAtTime(0.0001, startTime + duration);
      osc.connect(gain);
      gain.connect(ac.destination);
      osc.start(startTime);
      osc.stop(startTime + duration + 0.02);
    } catch {
      // Ignore audio errors if blocked by browser autoplay policy
    }
  }

  public playFlap(): void {
    this.playTone(250, 430, 0.09, 'triangle', 0.07);
  }

  public playDive(): void {
    this.playTone(320, 170, 0.08, 'sine', 0.045);
  }

  public playBerry(streak = 1): void {
    const semitoneLift = Math.min(8, Math.max(0, streak - 1));
    const factor = Math.pow(2, semitoneLift / 12);
    this.playTone(587 * factor, 880 * factor, 0.14, 'sine', 0.085);
  }

  public playUpdraft(): void {
    this.playTone(330, 680, 0.24, 'sine', 0.065);
    this.playTone(495, 990, 0.22, 'triangle', 0.035, 0.04);
  }

  public playCloudBounce(): void {
    this.playTone(220, 490, 0.16, 'sine', 0.075);
  }

  public playShieldGain(): void {
    this.playTone(523.25, 659.25, 0.14, 'sine', 0.07, 0);
    this.playTone(659.25, 783.99, 0.18, 'sine', 0.07, 0.08);
    this.playTone(783.99, 1046.5, 0.24, 'triangle', 0.06, 0.16);
  }

  public playShieldBreak(): void {
    this.playTone(520, 180, 0.22, 'triangle', 0.09);
    this.playTone(390, 110, 0.26, 'sawtooth', 0.04, 0.03);
  }

  public playMilestone(): void {
    this.playTone(440, 440, 0.16, 'triangle', 0.06, 0);
    this.playTone(554.37, 554.37, 0.16, 'triangle', 0.06, 0.08);
    this.playTone(659.25, 880, 0.3, 'sine', 0.07, 0.16);
  }

  public playHit(): void {
    this.playTone(180, 68, 0.26, 'sawtooth', 0.08);
  }
}

export const soundEngine = new SoundEngine();
