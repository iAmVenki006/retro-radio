/**
 * Continuous Web Audio API radio ambience layer.
 *
 * Design notes:
 * - Instantiated once per session and kept alive across song and artist changes.
 * - Never processes or proxies YouTube audio; only plays a subtle radio layer
 *   above the page and reports volume modulation multipliers (dips & sweep ducking)
 *   back to the YouTube controller.
 * - No oscillators / whistles are ever used for dial sweeps.
 */

export interface ModulationState {
  /** 1.0 normally; drops to 0.25–0.50 during randomized volume dips */
  dipMultiplier: number;
  /** 1.0 normally; drops to 0.80 during dial sweeps */
  sweepDuckMultiplier: number;
  /** True while a manual or periodic dial sweep is sounding */
  isSweeping: boolean;
}

type ModulationListener = (state: ModulationState) => void;

function rand(min: number, max: number): number {
  return min + Math.random() * (max - min);
}

/** Exponential distribution helper so crackle/events never sound metronomic */
function randExp(meanMs: number, minMs = 12, maxMs = meanMs * 5): number {
  const u = Math.max(1e-6, Math.random());
  const sample = -Math.log(u) * meanMs;
  return Math.min(maxMs, Math.max(minMs, sample));
}

export class RadioEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private fxBus: GainNode | null = null;
  private hissNode: AudioBufferSourceNode | null = null;
  private whiteNoiseBuffer: AudioBuffer | null = null;
  private crackleFilter: BiquadFilterNode | null = null;

  private initialized = false;
  private enabled = true;
  private isPlaying = false;
  private canModulateMusic = true;
  private userVolume = 0.78;

  private listeners = new Set<ModulationListener>();
  private modulation: ModulationState = {
    dipMultiplier: 1,
    sweepDuckMultiplier: 1,
    isSweeping: false,
  };

  // Timers (all cleared cleanly when paused or disabled)
  private clickTimer: number | null = null;
  private popTimer: number | null = null;
  private staticTimer: number | null = null;
  private dipTimer: number | null = null;
  private sweepTimer: number | null = null;
  private dipRaf: number | null = null;
  private sweepRaf: number | null = null;
  private sweepEndTimer: number | null = null;

  subscribe(listener: ModulationListener): () => void {
    this.listeners.add(listener);
    listener(this.modulation);
    return () => {
      this.listeners.delete(listener);
    };
  }

  private emitModulation(patch: Partial<ModulationState>) {
    this.modulation = { ...this.modulation, ...patch };
    for (const listener of this.listeners) {
      listener(this.modulation);
    }
  }

  setCanModulateMusic(allowed: boolean) {
    this.canModulateMusic = allowed;
    if (!allowed) {
      this.cancelDipAnimation();
      this.emitModulation({ dipMultiplier: 1, sweepDuckMultiplier: 1 });
    }
  }

  /**
   * Must be called inside a user gesture (e.g. tapping "Tune in")
   * so browsers unlock the AudioContext immediately.
   */
  unlock(): void {
    if (!this.initialized) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext })
          .webkitAudioContext;
      if (!AudioCtx) return;

      const ctx = new AudioCtx();
      this.ctx = ctx;

      const masterGain = ctx.createGain();
      masterGain.gain.value = 0;
      masterGain.connect(ctx.destination);
      this.masterGain = masterGain;

      const fxBus = ctx.createGain();
      fxBus.gain.value = 1;
      fxBus.connect(masterGain);
      this.fxBus = fxBus;

      // Soft warm tone-shaping for transient crackle so clicks don't feel digital/harsh
      const crackleFilter = ctx.createBiquadFilter();
      crackleFilter.type = 'bandpass';
      crackleFilter.frequency.value = 1950;
      crackleFilter.Q.value = 0.65;
      crackleFilter.connect(fxBus);
      this.crackleFilter = crackleFilter;

      // Reusable mono noise buffer for random bursts/sweeps (never looped in place)
      this.whiteNoiseBuffer = this.createWhiteNoiseBuffer(ctx, 2.5);

      // Continuous hiss: pink noise + faint white noise, band-limited 200 Hz–5 kHz
      const hissBuffer = this.createHissBuffer(ctx, 11.3);
      const hp = ctx.createBiquadFilter();
      hp.type = 'highpass';
      hp.frequency.value = 200;
      hp.Q.value = 0.707;

      const lp = ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.value = 5000;
      lp.Q.value = 0.707;

      const hissGain = ctx.createGain();
      hissGain.gain.value = 0.022;

      const hissNode = ctx.createBufferSource();
      hissNode.buffer = hissBuffer;
      hissNode.loop = true;
      hissNode.connect(hp);
      hp.connect(lp);
      lp.connect(hissGain);
      hissGain.connect(fxBus);
      hissNode.start();
      this.hissNode = hissNode;

      this.initialized = true;
    }

    if (this.ctx && this.ctx.state === 'suspended') {
      void this.ctx.resume();
    }

    this.syncRunningState();
  }

  setEnabled(enabled: boolean): void {
    this.enabled = enabled;
    this.syncRunningState();
  }

  setPlaying(playing: boolean): void {
    this.isPlaying = playing;
    this.syncRunningState();
  }

  /** Scales all radio ambience (hiss, crackle, pops, static bursts, sweeps) with user volume. */
  setVolume(normalized: number): void {
    const clamped = Math.max(0, Math.min(1, normalized));
    this.userVolume = clamped;
    this.syncRunningState();
  }

  /**
   * Short manual dial sweep when the visitor tunes in or switches stations.
   * Does NOT restart the continuous hiss/crackle layer.
   * Returns the sweep duration in ms so the player can fade in the track right after.
   */
  triggerStationSweep(options?: { minSec?: number; maxSec?: number }): number {
    const minSec = options?.minSec ?? 1.15;
    const maxSec = options?.maxSec ?? 1.55;
    const durationSec = rand(minSec, maxSec);
    if (!this.initialized || !this.enabled || this.userVolume <= 0) {
      return 0;
    }
    if (!this.isPlaying) {
      this.setPlaying(true);
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      void this.ctx.resume();
    }
    this.playDialSweep(durationSec);
    return Math.round(durationSec * 1000);
  }

  /**
   * Crisp two-part mechanical bakelite "tic-tic" for rotary knobs & hardware keys.
   * Deliberately bypasses userVolume so the dial stays tactile even at low volume.
   */
  playKnobTick(kind: 'soft' | 'detent' | 'power' = 'soft'): void {
    const ctx = this.ctx;
    if (!ctx) return;
    if (ctx.state === 'suspended') {
      void ctx.resume();
    }

    const now = ctx.currentTime;
    const isPower = kind === 'power';
    const isDetent = kind === 'detent';

    // 1) Crisp high mechanical snap ("tic")
    const snapDur = isPower ? 0.016 : isDetent ? 0.011 : 0.007;
    const snapLen = Math.max(16, Math.floor(ctx.sampleRate * snapDur));
    const snapBuf = ctx.createBuffer(1, snapLen, ctx.sampleRate);
    const snapData = snapBuf.getChannelData(0);
    for (let i = 0; i < snapLen; i++) {
      const env = Math.exp((-i / snapLen) * 5.8);
      snapData[i] = (Math.random() * 2 - 1) * env;
    }

    const snapSrc = ctx.createBufferSource();
    snapSrc.buffer = snapBuf;

    const snapFilter = ctx.createBiquadFilter();
    snapFilter.type = 'bandpass';
    snapFilter.frequency.value = isPower ? 1850 : isDetent ? 2600 : 3200;
    snapFilter.Q.value = isPower ? 1.8 : 2.2;

    const snapGain = ctx.createGain();
    snapGain.gain.setValueAtTime(isPower ? 0.34 : isDetent ? 0.24 : 0.16, now);

    snapSrc.connect(snapFilter);
    snapFilter.connect(snapGain);
    snapGain.connect(ctx.destination);
    snapSrc.start(now);

    // 2) Short muted bakelite body thud (gives the "tic" physical weight)
    const osc = ctx.createOscillator();
    osc.type = 'triangle';
    const startHz = isPower ? 280 : isDetent ? 420 : 540;
    osc.frequency.setValueAtTime(startHz, now);
    osc.frequency.exponentialRampToValueAtTime(110, now + (isPower ? 0.032 : 0.016));

    const bodyGain = ctx.createGain();
    bodyGain.gain.setValueAtTime(isPower ? 0.22 : isDetent ? 0.13 : 0.075, now);
    bodyGain.gain.exponentialRampToValueAtTime(0.0001, now + (isPower ? 0.036 : 0.018));

    osc.connect(bodyGain);
    bodyGain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + (isPower ? 0.04 : 0.022));
  }

  dispose(): void {
    this.stopAllTimers();
    this.cancelDipAnimation();
    this.cancelSweepAnimation();
    try {
      this.hissNode?.stop();
    } catch {
      // Ignore if already stopped
    }
    void this.ctx?.close();
    this.ctx = null;
    this.initialized = false;
  }

  private syncRunningState(): void {
    const active = this.initialized && this.enabled && this.isPlaying && this.userVolume > 0;
    const ctx = this.ctx;
    const masterGain = this.masterGain;

    if (ctx && masterGain) {
      const now = ctx.currentTime;
      masterGain.gain.cancelScheduledValues(now);
      masterGain.gain.setValueAtTime(masterGain.gain.value, now);

      if (active) {
        if (ctx.state === 'suspended') {
          void ctx.resume();
        }
        // Perceptual taper so mid-dial genuinely feels half as loud as full
        const tapered = Math.pow(this.userVolume, 1.5);
        masterGain.gain.linearRampToValueAtTime(tapered, now + 0.06);
      } else {
        masterGain.gain.linearRampToValueAtTime(0, now + 0.09);
      }
    }

    if (active) {
      this.startTimersIfNeeded();
    } else {
      this.stopAllTimers();
      this.cancelDipAnimation();
      this.cancelSweepAnimation();
      this.emitModulation({
        dipMultiplier: 1,
        sweepDuckMultiplier: 1,
        isSweeping: false,
      });
    }
  }

  private startTimersIfNeeded(): void {
    if (this.clickTimer === null) this.scheduleNextClick();
    if (this.popTimer === null) this.scheduleNextPop();
    if (this.staticTimer === null) this.scheduleNextStaticBurst();
    if (this.dipTimer === null) this.scheduleNextDip();
    if (this.sweepTimer === null) this.scheduleNextSweep();
  }

  private stopAllTimers(): void {
    const clear = (id: number | null) => {
      if (id !== null) window.clearTimeout(id);
    };
    clear(this.clickTimer);
    clear(this.popTimer);
    clear(this.staticTimer);
    clear(this.dipTimer);
    clear(this.sweepTimer);
    clear(this.sweepEndTimer);
    this.clickTimer = null;
    this.popTimer = null;
    this.staticTimer = null;
    this.dipTimer = null;
    this.sweepTimer = null;
    this.sweepEndTimer = null;
  }

  private cancelDipAnimation(): void {
    if (this.dipRaf !== null) {
      cancelAnimationFrame(this.dipRaf);
      this.dipRaf = null;
    }
  }

  private cancelSweepAnimation(): void {
    if (this.sweepRaf !== null) {
      cancelAnimationFrame(this.sweepRaf);
      this.sweepRaf = null;
    }
    if (this.sweepEndTimer !== null) {
      window.clearTimeout(this.sweepEndTimer);
      this.sweepEndTimer = null;
    }
  }

  private isActive(): boolean {
    return (
      this.initialized &&
      this.enabled &&
      this.isPlaying &&
      this.ctx !== null &&
      this.fxBus !== null
    );
  }

  /**
   * Generates a long pink-noise + very faint white-noise buffer.
   * Uses Paul Kellet's pink noise filter for warm analog spectrum.
   */
  private createHissBuffer(ctx: AudioContext, seconds: number): AudioBuffer {
    const sampleRate = ctx.sampleRate;
    const length = Math.floor(sampleRate * seconds);
    const buffer = ctx.createBuffer(1, length, sampleRate);
    const data = buffer.getChannelData(0);

    let b0 = 0;
    let b1 = 0;
    let b2 = 0;
    let b3 = 0;
    let b4 = 0;
    let b5 = 0;
    let b6 = 0;

    for (let i = 0; i < length; i++) {
      const white = Math.random() * 2 - 1;
      b0 = 0.99886 * b0 + white * 0.0555179;
      b1 = 0.99332 * b1 + white * 0.0750759;
      b2 = 0.96900 * b2 + white * 0.1538520;
      b3 = 0.86650 * b3 + white * 0.3104856;
      b4 = 0.55000 * b4 + white * 0.5329522;
      b5 = -0.7616 * b5 - white * 0.0168980;
      const pink = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + white * 0.5362) * 0.11;
      b6 = white * 0.115926;

      // Very faint white noise layered gently over pink noise
      data[i] = pink * 0.86 + white * 0.04;
    }

    // Soft crossfade at loop seam so no click ever occurs
    const fadeLen = Math.min(2048, Math.floor(length * 0.02));
    for (let i = 0; i < fadeLen; i++) {
      const t = i / fadeLen;
      data[i] = data[i] * t + data[length - fadeLen + i] * (1 - t);
    }

    return buffer;
  }

  private createWhiteNoiseBuffer(ctx: AudioContext, seconds: number): AudioBuffer {
    const length = Math.floor(ctx.sampleRate * seconds);
    const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < length; i++) {
      data[i] = Math.random() * 2 - 1;
    }
    return buffer;
  }

  /** Tiny noise clicks: ~10/sec, amplitude boosted +30% (0.0156–0.104) */
  private scheduleNextClick(): void {
    const delayMs = randExp(100, 18, 420);
    this.clickTimer = window.setTimeout(() => {
      this.clickTimer = null;
      if (!this.isActive()) return;
      this.playImpulse(rand(0.0156, 0.104), rand(0.0004, 0.0022), rand(1300, 4200));
      this.scheduleNextClick();
    }, delayMs);
  }

  /** Larger crackle pops: ~0.6/sec, amplitude boosted +30% (0.104–0.26) */
  private scheduleNextPop(): void {
    const delayMs = randExp(1660, 260, 6200);
    this.popTimer = window.setTimeout(() => {
      this.popTimer = null;
      if (!this.isActive()) return;
      this.playImpulse(rand(0.104, 0.26), rand(0.0014, 0.0046), rand(550, 2600));
      this.scheduleNextPop();
    }, delayMs);
  }

  private playImpulse(amplitude: number, durationSec: number, centerHz: number): void {
    const ctx = this.ctx;
    const target = this.crackleFilter;
    if (!ctx || !target) return;

    const length = Math.max(8, Math.floor(ctx.sampleRate * durationSec));
    const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    const sign = Math.random() < 0.5 ? 1 : -1;

    for (let i = 0; i < length; i++) {
      const env = Math.exp((-i / length) * rand(3.2, 5.4));
      data[i] = (sign * 0.45 + (Math.random() * 2 - 1) * 0.55) * env;
    }

    const src = ctx.createBufferSource();
    src.buffer = buffer;

    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = centerHz;
    filter.Q.value = rand(0.55, 1.4);

    const gain = ctx.createGain();
    gain.gain.value = amplitude;

    src.connect(filter);
    filter.connect(gain);
    gain.connect(target);
    src.start();
  }

  /** Choppy, poppy static bursts: 0.08–0.8 s at random gaps of 5–27 s, sometimes two close together */
  private scheduleNextStaticBurst(forceCloseGap = false): void {
    const delayMs = forceCloseGap ? rand(240, 1250) : rand(5000, 27000);
    this.staticTimer = window.setTimeout(() => {
      this.staticTimer = null;
      if (!this.isActive()) return;

      this.playChoppyBurst(rand(0.08, 0.8), rand(0.055, 0.145));

      const doubleBurst = !forceCloseGap && Math.random() < 0.3;
      this.scheduleNextStaticBurst(doubleBurst);
    }, delayMs);
  }

  private playChoppyBurst(durationSec: number, peakGain: number): void {
    const ctx = this.ctx;
    const fxBus = this.fxBus;
    const noiseBuf = this.whiteNoiseBuffer;
    if (!ctx || !fxBus || !noiseBuf) return;

    const src = ctx.createBufferSource();
    src.buffer = noiseBuf;
    const offset = rand(0, Math.max(0, noiseBuf.duration - durationSec - 0.05));

    const hp = ctx.createBiquadFilter();
    hp.type = 'highpass';
    hp.frequency.value = rand(280, 950);

    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = rand(2400, 5200);

    const env = ctx.createGain();
    const now = ctx.currentTime;
    env.gain.setValueAtTime(0, now);

    // Build choppy amplitude gates & occasional micro-pops inside the burst
    let t = 0;
    while (t < durationSec) {
      const segLen = rand(0.014, 0.075);
      const nextT = Math.min(durationSec, t + segLen);
      const level = Math.random() < 0.32 ? rand(0.04, 0.2) * peakGain : rand(0.45, 1.0) * peakGain;
      env.gain.linearRampToValueAtTime(level, now + t + 0.004);
      env.gain.setValueAtTime(level, now + Math.max(t + 0.005, nextT - 0.004));
      t = nextT;
    }
    env.gain.linearRampToValueAtTime(0, now + durationSec);

    src.connect(hp);
    hp.connect(lp);
    lp.connect(env);
    env.connect(fxBus);

    src.start(now, offset, durationSec + 0.02);

    // Add 1–3 tiny crackle pops tucked inside the static burst (+30% louder)
    const extraPops = Math.floor(rand(1, 4));
    for (let i = 0; i < extraPops; i++) {
      window.setTimeout(() => {
        if (!this.isActive()) return;
        this.playImpulse(rand(0.052, 0.182), rand(0.001, 0.003), rand(900, 3400));
      }, rand(0, durationSec * 850));
    }
  }

  /**
   * Randomized volume dips:
   * lowers music volume by 50–75% and back over 0.4–1.4 s, every 6–22 s (sometimes sooner).
   */
  private scheduleNextDip(): void {
    const sooner = Math.random() < 0.22;
    const delayMs = sooner ? rand(2600, 6000) : rand(6000, 22000);

    this.dipTimer = window.setTimeout(() => {
      this.dipTimer = null;
      if (!this.isActive()) return;

      if (this.canModulateMusic) {
        const dropFraction = rand(0.5, 0.75); // 50–75% quieter
        const targetMult = 1 - dropFraction; // 0.25–0.50
        const durationMs = rand(400, 1400);
        this.runDipCurve(targetMult, durationMs);
      }

      this.scheduleNextDip();
    }, delayMs);
  }

  private runDipCurve(targetMult: number, durationMs: number): void {
    this.cancelDipAnimation();
    const start = performance.now();
    const downPortion = rand(0.28, 0.42);

    const step = (now: number) => {
      if (!this.isActive() || !this.canModulateMusic) {
        this.emitModulation({ dipMultiplier: 1 });
        this.dipRaf = null;
        return;
      }

      const p = (now - start) / durationMs;
      if (p >= 1) {
        this.emitModulation({ dipMultiplier: 1 });
        this.dipRaf = null;
        return;
      }

      let shaped: number;
      if (p < downPortion) {
        const local = p / downPortion;
        // Smooth ease-in-out downward
        shaped = 0.5 - 0.5 * Math.cos(Math.PI * local);
      } else {
        const local = (p - downPortion) / (1 - downPortion);
        // Slightly slower, gentler recovery
        shaped = 0.5 + 0.5 * Math.cos(Math.PI * Math.pow(local, 0.85));
      }

      const mult = 1 - (1 - targetMult) * shaped;
      this.emitModulation({ dipMultiplier: mult });
      this.dipRaf = requestAnimationFrame(step);
    };

    this.dipRaf = requestAnimationFrame(step);
  }

  /** Periodic dial sweeps: 2–3.5 s every 60–120 s, music ducks by 20% behind */
  private scheduleNextSweep(): void {
    const delayMs = rand(60000, 120000);
    this.sweepTimer = window.setTimeout(() => {
      this.sweepTimer = null;
      if (!this.isActive()) return;

      this.playDialSweep(rand(2.0, 3.5));
      this.scheduleNextSweep();
    }, delayMs);
  }

  /**
   * Choppy knob-turn static + rapid mechanical clicks with NO whistle/sine tone.
   * Smoothly lowers music by 20% while keeping it playing underneath.
   */
  private playDialSweep(durationSec: number): void {
    const ctx = this.ctx;
    const fxBus = this.fxBus;
    const noiseBuf = this.whiteNoiseBuffer;
    if (!ctx || !fxBus || !noiseBuf) return;

    this.cancelSweepAnimation();
    const now = ctx.currentTime;

    // 1) Choppy band-passed static bed (no oscillators!)
    const src = ctx.createBufferSource();
    src.buffer = noiseBuf;
    const offset = rand(0, Math.max(0, noiseBuf.duration - Math.min(durationSec, 2.0) - 0.05));
    src.loop = durationSec > 2.2;

    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.Q.value = rand(0.9, 1.5);
    // Gentle non-tonal filter drift simulating tuning capacitor movement across noise
    filter.frequency.setValueAtTime(rand(550, 950), now);
    filter.frequency.linearRampToValueAtTime(rand(1800, 3100), now + durationSec * 0.45);
    filter.frequency.linearRampToValueAtTime(rand(700, 1400), now + durationSec);

    const env = ctx.createGain();
    env.gain.setValueAtTime(0, now);

    const steps = Math.max(12, Math.floor(durationSec * 14));
    for (let i = 0; i <= steps; i++) {
      const frac = i / steps;
      const t = now + frac * durationSec;
      const envelopeShape = Math.sin(Math.PI * frac); // fade in & out organically
      const choppyGate = Math.random() < 0.24 ? rand(0.08, 0.28) : rand(0.55, 1.0);
      const gainVal = envelopeShape * choppyGate * rand(0.075, 0.13);
      env.gain.linearRampToValueAtTime(gainVal, t);
    }
    env.gain.linearRampToValueAtTime(0, now + durationSec + 0.03);

    src.connect(filter);
    filter.connect(env);
    env.connect(fxBus);
    src.start(now, offset);
    src.stop(now + durationSec + 0.06);

    // 2) Rapid mechanical knob-turn clicks / detent ticks across the sweep
    const clickCount = Math.floor(durationSec * rand(8, 13));
    for (let i = 0; i < clickCount; i++) {
      const whenMs = rand(25, durationSec * 960);
      window.setTimeout(() => {
        if (!this.isActive()) return;
        const isDetent = Math.random() < 0.35;
        this.playImpulse(
          isDetent ? rand(0.09, 0.18) : rand(0.025, 0.09),
          isDetent ? rand(0.0022, 0.0055) : rand(0.0007, 0.0024),
          isDetent ? rand(480, 1250) : rand(1400, 3900)
        );
      }, whenMs);
    }

    // 3) Smooth 20% music ducking behind the sweep
    this.emitModulation({ isSweeping: true });
    if (this.canModulateMusic) {
      const startPerf = performance.now();
      const totalMs = durationSec * 1000;
      const rampMs = Math.min(260, totalMs * 0.18);

      const animateDuck = (perfNow: number) => {
        if (!this.isActive() || !this.canModulateMusic) {
          this.emitModulation({ sweepDuckMultiplier: 1, isSweeping: false });
          this.sweepRaf = null;
          return;
        }
        const elapsed = perfNow - startPerf;
        if (elapsed >= totalMs) {
          this.emitModulation({ sweepDuckMultiplier: 1, isSweeping: false });
          this.sweepRaf = null;
          return;
        }

        let mult = 0.8; // 20% lower
        if (elapsed < rampMs) {
          const p = elapsed / rampMs;
          mult = 1 - 0.2 * p;
        } else if (elapsed > totalMs - rampMs) {
          const p = (elapsed - (totalMs - rampMs)) / rampMs;
          mult = 0.8 + 0.2 * p;
        }
        this.emitModulation({ sweepDuckMultiplier: mult });
        this.sweepRaf = requestAnimationFrame(animateDuck);
      };

      this.sweepRaf = requestAnimationFrame(animateDuck);
    } else {
      this.sweepEndTimer = window.setTimeout(() => {
        this.sweepEndTimer = null;
        this.emitModulation({ isSweeping: false });
      }, durationSec * 1000);
    }
  }
}

export const radioEngine = new RadioEngine();
