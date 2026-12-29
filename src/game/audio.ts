import { VehicleState } from './types';

/**
 * Procedural Web Audio synthesizer for the BMW F30 2.0L Turbo inline-4 (B48/N20).
 * Zero external audio assets required.
 */
export class EngineAudio {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private osc1: OscillatorNode | null = null;
  private osc2: OscillatorNode | null = null;
  private engineFilter: BiquadFilterNode | null = null;
  private engineGain: GainNode | null = null;
  private turboOsc: OscillatorNode | null = null;
  private turboGain: GainNode | null = null;
  private screechGain: GainNode | null = null;
  private windGain: GainNode | null = null;
  private windFilter: BiquadFilterNode | null = null;
  private muted = false;
  private started = false;
  private lastGear = 1;

  public isMuted(): boolean {
    return this.muted;
  }

  public setMuted(mute: boolean): void {
    this.muted = mute;
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(mute ? 0 : 0.42, this.ctx.currentTime, 0.04);
    }
  }

  public toggleMute(): boolean {
    this.setMuted(!this.muted);
    return this.muted;
  }

  public unlock(): void {
    if (this.started) {
      if (this.ctx && this.ctx.state === 'suspended') {
        void this.ctx.resume();
      }
      return;
    }

    try {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return;
      const ctx = new AudioCtx();
      this.ctx = ctx;

      const master = ctx.createGain();
      master.gain.value = this.muted ? 0 : 0.42;
      master.connect(ctx.destination);
      this.masterGain = master;

      // Engine harmonic bank (inline-4 firing order: 2 pulses/rev)
      const engFilter = ctx.createBiquadFilter();
      engFilter.type = 'lowpass';
      engFilter.frequency.value = 280;
      engFilter.Q.value = 2.4;

      const engGain = ctx.createGain();
      engGain.gain.value = 0.0;
      engFilter.connect(engGain);
      engGain.connect(master);

      const osc1 = ctx.createOscillator();
      osc1.type = 'sawtooth';
      osc1.frequency.value = 52;
      osc1.connect(engFilter);

      const osc2 = ctx.createOscillator();
      osc2.type = 'triangle';
      osc2.frequency.value = 104;
      osc2.connect(engFilter);

      osc1.start();
      osc2.start();
      this.osc1 = osc1;
      this.osc2 = osc2;
      this.engineFilter = engFilter;
      this.engineGain = engGain;

      // Subtle turbo spool whine
      const tOsc = ctx.createOscillator();
      tOsc.type = 'sine';
      tOsc.frequency.value = 950;
      const tGain = ctx.createGain();
      tGain.gain.value = 0;
      tOsc.connect(tGain);
      tGain.connect(master);
      tOsc.start();
      this.turboOsc = tOsc;
      this.turboGain = tGain;

      // White noise buffer for tire screech & high-speed wind rush
      const bufSize = ctx.sampleRate * 2;
      const noiseBuf = ctx.createBuffer(1, bufSize, ctx.sampleRate);
      const data = noiseBuf.getChannelData(0);
      for (let i = 0; i < bufSize; i++) {
        data[i] = Math.random() * 2 - 1;
      }

      // Tire screech node
      const screechSrc = ctx.createBufferSource();
      screechSrc.buffer = noiseBuf;
      screechSrc.loop = true;
      const screechBand = ctx.createBiquadFilter();
      screechBand.type = 'bandpass';
      screechBand.frequency.value = 1350;
      screechBand.Q.value = 6.5;
      const screechGain = ctx.createGain();
      screechGain.gain.value = 0;
      screechSrc.connect(screechBand);
      screechBand.connect(screechGain);
      screechGain.connect(master);
      screechSrc.start();
      this.screechGain = screechGain;

      // High-speed aerodynamic wind rush
      const windSrc = ctx.createBufferSource();
      windSrc.buffer = noiseBuf;
      windSrc.loop = true;
      const windFilter = ctx.createBiquadFilter();
      windFilter.type = 'lowpass';
      windFilter.frequency.value = 320;
      const windGain = ctx.createGain();
      windGain.gain.value = 0;
      windSrc.connect(windFilter);
      windFilter.connect(windGain);
      windGain.connect(master);
      windSrc.start();
      this.windFilter = windFilter;
      this.windGain = windGain;

      this.started = true;
    } catch {
      // Ignore Web Audio blocks gracefully
    }
  }

  public update(state: VehicleState, throttle: number, active: boolean): void {
    if (!this.started || !this.ctx || !this.engineGain || !this.osc1 || !this.osc2 || !this.engineFilter) {
      return;
    }

    const now = this.ctx.currentTime;
    if (!active) {
      this.engineGain.gain.setTargetAtTime(0, now, 0.08);
      this.turboGain?.gain.setTargetAtTime(0, now, 0.08);
      this.screechGain?.gain.setTargetAtTime(0, now, 0.08);
      this.windGain?.gain.setTargetAtTime(0, now, 0.08);
      return;
    }

    // Inline-4 firing frequency: rpm / 60 * 2
    const baseFreq = Math.max(24, (state.rpm / 60) * 2.0);
    const shiftCut = state.shiftTimer > 0.03 ? 0.45 : 1.0;
    // Classic BMW manual rev-limiter bounce stutter when holding redline
    const limiterCut = state.revLimiterHit ? (Math.sin(now * 95) > 0 ? 1.0 : 0.35) : 1.0;

    this.osc1.frequency.setTargetAtTime(baseFreq * 0.5, now, 0.03);
    this.osc2.frequency.setTargetAtTime(baseFreq, now, 0.03);

    const rpmNorm = Math.min(1, (state.rpm - 750) / 5950);
    const load = 0.25 + throttle * 0.75;
    this.engineFilter.frequency.setTargetAtTime(220 + rpmNorm * 1450 * load, now, 0.04);
    this.engineGain.gain.setTargetAtTime(
      (0.09 + rpmNorm * 0.16 + throttle * 0.1) * shiftCut * limiterCut,
      now,
      0.03
    );

    // Crisp exhaust lift/blip on manual 6-speed gear change
    if (state.gear !== this.lastGear && state.gear >= 1 && throttle > 0.35) {
      this.engineGain.gain.setValueAtTime(0.05, now);
    }
    this.lastGear = state.gear;

    // Turbo spool whine
    if (this.turboOsc && this.turboGain) {
      this.turboOsc.frequency.setTargetAtTime(900 + state.turboBoost * 2400, now, 0.06);
      this.turboGain.gain.setTargetAtTime(state.turboBoost * 0.025, now, 0.06);
    }

    // Tire screech scaled by slip angle / skidding
    if (this.screechGain) {
      const skidAmt = state.isSkiddingRear || state.isSkiddingFront
        ? Math.min(1, Math.max(Math.abs(state.slipAngleRear), Math.abs(state.slipAngleFront)) * 3.5)
        : 0;
      const surfaceMult = state.surface === 'asphalt' ? 1.0 : 0.35;
      this.screechGain.gain.setTargetAtTime(skidAmt * 0.16 * surfaceMult, now, 0.05);
    }

    // Aerodynamic wind rush increasing quadratically at highway speed
    if (this.windGain && this.windFilter) {
      const speedNorm = Math.min(1, state.speedKmh / 237);
      this.windGain.gain.setTargetAtTime(speedNorm * speedNorm * 0.22, now, 0.08);
      this.windFilter.frequency.setTargetAtTime(260 + speedNorm * 1800, now, 0.08);
    }
  }

  public dispose(): void {
    try {
      this.ctx?.close();
    } catch {
      // ignore
    }
    this.ctx = null;
    this.started = false;
  }
}
