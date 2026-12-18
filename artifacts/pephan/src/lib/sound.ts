class SoundEngine {
  private ctx: AudioContext | null = null;
  private enabled: boolean = false;

  constructor() {
    try {
      const saved = localStorage.getItem("pephan_sound_enabled");
      this.enabled = saved === "true";
    } catch {
      this.enabled = false;
    }
  }

  private getCtx() {
    if (!this.enabled) return null;
    if (!this.ctx) {
      try {
        this.ctx = new (window.AudioContext || (window as any).webkitAudioContext)();
      } catch {
        return null;
      }
    }
    if (this.ctx.state === "suspended") this.ctx.resume();
    return this.ctx;
  }

  public isEnabled() {
    return this.enabled;
  }

  public toggle() {
    this.enabled = !this.enabled;
    localStorage.setItem("pephan_sound_enabled", this.enabled.toString());
    return this.enabled;
  }

  private playTone(freq1: number, freq2: number | null, type: OscillatorType, duration: number, vol: number) {
    const ctx = this.getCtx();
    if (!ctx) return;

    const osc = ctx.createOscillator();
    const gain = ctx.createGain();

    osc.type = type;
    osc.connect(gain);
    gain.connect(ctx.destination);

    const t = ctx.currentTime;
    osc.frequency.setValueAtTime(freq1, t);
    if (freq2) {
      osc.frequency.exponentialRampToValueAtTime(freq2, t + duration);
    }

    gain.gain.setValueAtTime(vol, t);
    gain.gain.exponentialRampToValueAtTime(0.01, t + duration);

    osc.start(t);
    osc.stop(t + duration);
  }

  tap() {
    this.playTone(440, null, "sine", 0.015, 0.1);
  }

  success() {
    this.playTone(600, 800, "sine", 0.1, 0.15);
  }

  error() {
    this.playTone(100, null, "sawtooth", 0.08, 0.1);
  }

  select() {
    this.playTone(520, null, "sine", 0.02, 0.15);
  }

  pop() {
    this.playTone(700, 400, "sine", 0.04, 0.15);
  }
}

export const sound = new SoundEngine();
export const isSoundEnabled = () => sound.isEnabled();
export const toggleSound = () => sound.toggle();
