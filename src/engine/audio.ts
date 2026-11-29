import { SurfaceKind } from '../types/explorer';

/**
 * Gesture-gated procedural Web Audio synthesizer for footsteps, wind ambience,
 * guardrail collisions, steep slip cues, milestone chimes, and UI ticks.
 */
export class ProceduralAudioEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private windGain: GainNode | null = null;
  private windFilter: BiquadFilterNode | null = null;
  private windLfo: OscillatorNode | null = null;
  private noiseBuffer: AudioBuffer | null = null;

  private unlocked = false;
  private muted = false;
  private readonly userVolume = 0.58;
  private lastFootstepTime = 0;
  private lastBumpTime = 0;
  private lastSlipTime = 0;

  isMuted(): boolean {
    return this.muted;
  }

  isUnlocked(): boolean {
    return this.unlocked;
  }

  unlockFromGesture(): void {
    if (this.unlocked) {
      if (this.ctx && this.ctx.state === 'suspended') {
        void this.ctx.resume();
      }
      return;
    }

    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;

    try {
      const ctx = new AudioCtx();
      this.ctx = ctx;

      const compressor = ctx.createDynamicsCompressor();
      compressor.threshold.value = -16;
      compressor.ratio.value = 4;

      const master = ctx.createGain();
      master.gain.setValueAtTime(this.muted ? 0 : this.userVolume, ctx.currentTime);
      master.connect(compressor);
      compressor.connect(ctx.destination);
      this.masterGain = master;

      // Pre-generate 2 seconds of pink-ish noise
      const length = ctx.sampleRate * 2;
      const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
      const data = buffer.getChannelData(0);
      let b0 = 0;
      let b1 = 0;
      let b2 = 0;
      for (let i = 0; i < length; i++) {
        const white = Math.random() * 2 - 1;
        b0 = 0.99765 * b0 + white * 0.099046;
        b1 = 0.963 * b1 + white * 0.2965164;
        b2 = 0.57 * b2 + white * 1.0526913;
        data[i] = Math.max(-1, Math.min(1, (b0 + b1 + b2 + white * 0.1848) * 0.16));
      }
      this.noiseBuffer = buffer;

      this.initAmbientWind();
      if (ctx.state === 'suspended') {
        void ctx.resume();
      }
      this.unlocked = true;
    } catch {
      // Ignore audio errors if blocked by sandbox
    }
  }

  private initAmbientWind(): void {
    if (!this.ctx || !this.masterGain || !this.noiseBuffer) return;
    const ctx = this.ctx;

    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    src.loop = true;

    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = 340;
    filter.Q.value = 1.4;

    const lfo = ctx.createOscillator();
    lfo.type = 'sine';
    lfo.frequency.value = 0.14;
    const lfoGain = ctx.createGain();
    lfoGain.gain.value = 140;
    lfo.connect(lfoGain);
    lfoGain.connect(filter.frequency);

    const windGain = ctx.createGain();
    windGain.gain.value = 0.025;

    src.connect(filter);
    filter.connect(windGain);
    windGain.connect(this.masterGain);

    src.start();
    lfo.start();

    this.windFilter = filter;
    this.windGain = windGain;
    this.windLfo = lfo;
  }

  setMuted(nextMuted: boolean): void {
    this.muted = nextMuted;
    if (!this.ctx || !this.masterGain) return;
    const now = this.ctx.currentTime;
    this.masterGain.gain.cancelScheduledValues(now);
    this.masterGain.gain.setValueAtTime(this.masterGain.gain.value, now);
    this.masterGain.gain.linearRampToValueAtTime(nextMuted ? 0 : this.userVolume, now + 0.015);
  }

  toggleMute(): boolean {
    this.setMuted(!this.muted);
    return this.muted;
  }

  updateWind(altitudeNorm: number, windStrength: number): void {
    if (!this.ctx || !this.windGain || !this.windFilter || this.muted) return;
    const now = this.ctx.currentTime;
    const targetGain = 0.018 + altitudeNorm * (0.045 + windStrength * 0.065);
    const targetFreq = 260 + altitudeNorm * (420 + windStrength * 300);
    this.windGain.gain.setTargetAtTime(targetGain, now, 0.25);
    this.windFilter.frequency.setTargetAtTime(targetFreq, now, 0.25);
  }

  playFootstep(surface: SurfaceKind): void {
    if (!this.unlocked || !this.ctx || !this.masterGain || !this.noiseBuffer || this.muted) return;
    const now = this.ctx.currentTime;
    if (now - this.lastFootstepTime < 0.14) return;
    this.lastFootstepTime = now;

    const ctx = this.ctx;

    // Noise transient
    const noise = ctx.createBufferSource();
    noise.buffer = this.noiseBuffer;

    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    const noiseGain = ctx.createGain();

    let centerFreq = 950;
    let thumpStart = 125;
    let thumpEnd = 52;
    let vol = 0.14;

    if (surface === 'snow') {
      centerFreq = 1600;
      thumpStart = 95;
      thumpEnd = 40;
      vol = 0.11;
    } else if (surface === 'moss') {
      centerFreq = 520;
      thumpStart = 88;
      thumpEnd = 36;
      vol = 0.09;
    } else if (surface === 'stone') {
      centerFreq = 1350;
      thumpStart = 165;
      thumpEnd = 74;
      vol = 0.15;
    } else if (surface === 'wood') {
      centerFreq = 680;
      thumpStart = 155;
      thumpEnd = 70;
      vol = 0.16;
    } else if (surface === 'steel') {
      centerFreq = 2100;
      thumpStart = 190;
      thumpEnd = 82;
      vol = 0.13;
    } else if (surface === 'glass') {
      centerFreq = 2900;
      thumpStart = 230;
      thumpEnd = 115;
      vol = 0.1;
    }

    filter.frequency.value = centerFreq * (0.92 + Math.random() * 0.16);
    filter.Q.value = surface === 'steel' || surface === 'glass' ? 2.4 : 1.1;

    noiseGain.gain.setValueAtTime(0.001, now);
    noiseGain.gain.exponentialRampToValueAtTime(vol, now + 0.01);
    noiseGain.gain.exponentialRampToValueAtTime(0.001, now + 0.085);

    noise.connect(filter);
    filter.connect(noiseGain);
    noiseGain.connect(this.masterGain);
    noise.start(now, Math.random() * 0.5, 0.1);
    noise.onended = () => {
      noise.disconnect();
      filter.disconnect();
      noiseGain.disconnect();
    };

    // Subtle footfall thump
    const osc = ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(thumpStart, now);
    osc.frequency.exponentialRampToValueAtTime(thumpEnd, now + 0.05);

    const oscGain = ctx.createGain();
    oscGain.gain.setValueAtTime(0.09, now);
    oscGain.gain.exponentialRampToValueAtTime(0.001, now + 0.055);

    osc.connect(oscGain);
    oscGain.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.06);
    osc.onended = () => {
      osc.disconnect();
      oscGain.disconnect();
    };
  }

  playBump(impactSpeed: number): void {
    if (!this.unlocked || !this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;
    if (now - this.lastBumpTime < 0.25) return;
    this.lastBumpTime = now;

    const intensity = Math.min(1, Math.max(0.2, impactSpeed / 8));
    const ctx = this.ctx;
    const osc = ctx.createOscillator();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(112, now);
    osc.frequency.exponentialRampToValueAtTime(42, now + 0.09);

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.18 * intensity, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.1);

    osc.connect(gain);
    gain.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.11);
    osc.onended = () => {
      osc.disconnect();
      gain.disconnect();
    };
  }

  playSlipWarning(): void {
    if (!this.unlocked || !this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;
    if (now - this.lastSlipTime < 0.65) return;
    this.lastSlipTime = now;

    const ctx = this.ctx;
    const osc = ctx.createOscillator();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(260, now);
    osc.frequency.exponentialRampToValueAtTime(130, now + 0.14);

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.09, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.15);

    osc.connect(gain);
    gain.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.16);
    osc.onended = () => {
      osc.disconnect();
      gain.disconnect();
    };
  }

  playMilestoneChime(variant: 'milestone' | 'destination' = 'milestone'): void {
    if (!this.unlocked || !this.ctx || !this.masterGain || this.muted) return;
    const ctx = this.ctx;
    const now = ctx.currentTime;
    const notes = variant === 'milestone' ? [523.25, 659.25, 783.99] : [587.33, 739.99, 880.0];

    notes.forEach((freq, idx) => {
      const start = now + idx * 0.085;
      const osc = ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, start);

      const overtone = ctx.createOscillator();
      overtone.type = 'sine';
      overtone.frequency.setValueAtTime(freq * 2, start);

      const gain = ctx.createGain();
      gain.gain.setValueAtTime(0.001, start);
      gain.gain.linearRampToValueAtTime(0.11, start + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.001, start + 0.85);

      const overtoneGain = ctx.createGain();
      overtoneGain.gain.setValueAtTime(0.03, start);
      overtoneGain.gain.exponentialRampToValueAtTime(0.001, start + 0.45);

      osc.connect(gain);
      overtone.connect(overtoneGain);
      overtoneGain.connect(gain);
      gain.connect(this.masterGain!);

      osc.start(start);
      overtone.start(start);
      osc.stop(start + 0.9);
      overtone.stop(start + 0.9);

      osc.onended = () => {
        osc.disconnect();
        overtone.disconnect();
        overtoneGain.disconnect();
        gain.disconnect();
      };
    });
  }

  playUiTick(): void {
    if (!this.unlocked || !this.ctx || !this.masterGain || this.muted) return;
    const ctx = this.ctx;
    const now = ctx.currentTime;

    const osc = ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(680, now);
    osc.frequency.exponentialRampToValueAtTime(420, now + 0.025);

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.08, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.028);

    osc.connect(gain);
    gain.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.03);
    osc.onended = () => {
      osc.disconnect();
      gain.disconnect();
    };
  }

  private shinkansenOscA: OscillatorNode | null = null;
  private shinkansenOscB: OscillatorNode | null = null;
  private shinkansenGain: GainNode | null = null;
  private shinkansenWhoosh: AudioBufferSourceNode | null = null;
  private shinkansenWhooshFilter: BiquadFilterNode | null = null;
  private shinkansenWhooshGain: GainNode | null = null;

  startShinkansenRide(): void {
    if (!this.unlocked || !this.ctx || !this.masterGain || !this.noiseBuffer) return;
    this.stopShinkansenRide();

    const ctx = this.ctx;
    const now = ctx.currentTime;

    const motorGain = ctx.createGain();
    motorGain.gain.setValueAtTime(0.001, now);
    motorGain.gain.linearRampToValueAtTime(0.06, now + 0.25);

    const oscA = ctx.createOscillator();
    oscA.type = 'sine';
    oscA.frequency.setValueAtTime(95, now);

    const oscB = ctx.createOscillator();
    oscB.type = 'triangle';
    oscB.frequency.setValueAtTime(190, now);

    const oscBGain = ctx.createGain();
    oscBGain.gain.value = 0.25;

    oscA.connect(motorGain);
    oscB.connect(oscBGain);
    oscBGain.connect(motorGain);
    motorGain.connect(this.masterGain);

    oscA.start(now);
    oscB.start(now);

    const whoosh = ctx.createBufferSource();
    whoosh.buffer = this.noiseBuffer;
    whoosh.loop = true;

    const wFilter = ctx.createBiquadFilter();
    wFilter.type = 'bandpass';
    wFilter.frequency.setValueAtTime(280, now);
    wFilter.Q.value = 0.85;

    const wGain = ctx.createGain();
    wGain.gain.setValueAtTime(0.001, now);
    wGain.gain.linearRampToValueAtTime(0.08, now + 0.3);

    whoosh.connect(wFilter);
    wFilter.connect(wGain);
    wGain.connect(this.masterGain);
    whoosh.start(now);

    this.shinkansenOscA = oscA;
    this.shinkansenOscB = oscB;
    this.shinkansenGain = motorGain;
    this.shinkansenWhoosh = whoosh;
    this.shinkansenWhooshFilter = wFilter;
    this.shinkansenWhooshGain = wGain;
  }

  updateShinkansenSpeed(speedNorm: number): void {
    if (!this.ctx || !this.shinkansenOscA || !this.shinkansenOscB || !this.shinkansenGain) return;
    const now = this.ctx.currentTime;
    const s = Math.max(0, Math.min(1, speedNorm));

    // Characteristic VVVF inverter traction hum + airflow rush
    const baseFreq = 88 + s * 245;
    this.shinkansenOscA.frequency.setTargetAtTime(baseFreq, now, 0.08);
    this.shinkansenOscB.frequency.setTargetAtTime(baseFreq * 2.02, now, 0.08);
    this.shinkansenGain.gain.setTargetAtTime(0.015 + s * 0.055, now, 0.08);

    if (this.shinkansenWhooshFilter && this.shinkansenWhooshGain) {
      this.shinkansenWhooshFilter.frequency.setTargetAtTime(260 + s * 980, now, 0.1);
      this.shinkansenWhooshGain.gain.setTargetAtTime(0.01 + s * 0.12, now, 0.1);
    }
  }

  stopShinkansenRide(): void {
    const nodes = [
      this.shinkansenOscA,
      this.shinkansenOscB,
      this.shinkansenWhoosh,
    ];
    nodes.forEach((n) => {
      if (n) {
        try {
          n.stop();
          n.disconnect();
        } catch {
          // Ignore if already stopped
        }
      }
    });
    this.shinkansenGain?.disconnect();
    this.shinkansenWhooshFilter?.disconnect();
    this.shinkansenWhooshGain?.disconnect();

    this.shinkansenOscA = null;
    this.shinkansenOscB = null;
    this.shinkansenGain = null;
    this.shinkansenWhoosh = null;
    this.shinkansenWhooshFilter = null;
    this.shinkansenWhooshGain = null;
  }

  dispose(): void {
    this.stopShinkansenRide();
    if (this.windLfo) {
      try {
        this.windLfo.stop();
      } catch {
        // Ignore if already stopped
      }
    }
    if (this.ctx) {
      void this.ctx.close();
      this.ctx = null;
    }
    this.unlocked = false;
  }
}
