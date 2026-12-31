"use client";

export type NewYearAudioController = {
  blocked: () => boolean;
  unlock: () => Promise<void>;
  setMuted: (muted: boolean) => void;
  celebrate: () => void;
  launch: () => void;
  burst: () => void;
  stop: () => void;
};

/**
 * Procedural New Year sound effects. Keeping them here avoids downloading audio assets and lets
 * each explosion follow the actual canvas burst. The controller is created only while the
 * celebration is mounted, so navigating to the gate or replaying the Intro also stops the sound.
 */
export function createNewYearAudio(
  muted: boolean,
  onBlockedChange?: (blocked: boolean) => void,
): NewYearAudioController {
  const AC = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!AC) {
    return {
      blocked: () => true,
      unlock: async () => {},
      setMuted: () => {},
      celebrate: () => {},
      launch: () => {},
      burst: () => {},
      stop: () => {},
    };
  }

  const ctx = new AC();
  const master = ctx.createGain();
  let isMuted = muted;
  let closed = false;
  let celebrationPending = false;
  let celebrationPlayed = false;
  let pendingBurst = false;
  let lastBurst = -Infinity;
  master.gain.value = isMuted ? 0 : .62;
  master.connect(ctx.destination);

  // A short reusable noise buffer keeps explosion synthesis cheap and asset-free.
  const noise = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
  const noiseData = noise.getChannelData(0);
  for (let i = 0; i < noiseData.length; i += 1) noiseData[i] = Math.random() * 2 - 1;

  const notify = () => { if (!closed) onBlockedChange?.(ctx.state !== "running"); };
  const tone = (frequency: number, at: number, duration: number, volume: number, type: OscillatorType = "sine") => {
    const oscillator = ctx.createOscillator();
    const gain = ctx.createGain();
    oscillator.type = type;
    oscillator.frequency.setValueAtTime(frequency, at);
    gain.gain.setValueAtTime(.0001, at);
    gain.gain.exponentialRampToValueAtTime(volume, at + .025);
    gain.gain.exponentialRampToValueAtTime(.0001, at + duration);
    oscillator.connect(gain).connect(master);
    oscillator.start(at);
    oscillator.stop(at + duration + .05);
  };

  const explosion = (at = ctx.currentTime) => {
    const source = ctx.createBufferSource();
    const filter = ctx.createBiquadFilter();
    const gain = ctx.createGain();
    source.buffer = noise;
    filter.type = "lowpass";
    filter.frequency.setValueAtTime(2200, at);
    filter.frequency.exponentialRampToValueAtTime(160, at + .65);
    gain.gain.setValueAtTime(.0001, at);
    gain.gain.exponentialRampToValueAtTime(.3, at + .012);
    gain.gain.exponentialRampToValueAtTime(.0001, at + .74);
    source.connect(filter).connect(gain).connect(master);
    source.start(at);
    source.stop(at + .78);
    tone(76, at, .38, .14, "sine");
  };

  const playCelebration = () => {
    if (closed || isMuted || ctx.state !== "running" || celebrationPlayed) return;
    celebrationPlayed = true;
    celebrationPending = false;
    const at = ctx.currentTime + .03;
    const notes = [261.63, 329.63, 392, 523.25, 659.25, 783.99, 1046.5];
    notes.forEach((frequency, i) => tone(frequency, at + i * .11, 1.65, .065, i % 2 ? "triangle" : "sine"));
    [523.25, 659.25, 783.99].forEach((frequency, i) => tone(frequency, at + .72 + i * .04, 1.25, .035));
  };

  const maybeCelebrate = () => {
    if (closed || isMuted || !celebrationPending || celebrationPlayed) return;
    if (ctx.state === "running") playCelebration();
    else celebrationPending = true;
  };

  const unlock = async () => {
    if (closed) return;
    try { await ctx.resume(); } catch { /* the browser may still require another gesture */ }
    notify();
    if (closed || isMuted) return;
    if (pendingBurst) {
      pendingBurst = false;
      explosion(ctx.currentTime + .01);
    }
    maybeCelebrate();
  };
  const onInteraction = () => { void unlock(); };
  addEventListener("pointerdown", onInteraction);
  addEventListener("keydown", onInteraction);
  ctx.addEventListener("statechange", notify);
  Promise.resolve().then(notify);

  const celebrate = () => {
    celebrationPending = true;
    maybeCelebrate();
  };
  const launch = () => {
    if (closed || isMuted || ctx.state !== "running") return;
    const at = ctx.currentTime;
    const oscillator = ctx.createOscillator();
    const gain = ctx.createGain();
    oscillator.type = "sawtooth";
    oscillator.frequency.setValueAtTime(160, at);
    oscillator.frequency.exponentialRampToValueAtTime(620, at + .32);
    gain.gain.setValueAtTime(.0001, at);
    gain.gain.exponentialRampToValueAtTime(.035, at + .04);
    gain.gain.exponentialRampToValueAtTime(.0001, at + .36);
    oscillator.connect(gain).connect(master);
    oscillator.start(at);
    oscillator.stop(at + .38);
  };
  const burst = () => {
    if (closed) return;
    if (isMuted || ctx.state !== "running") {
      pendingBurst = true;
      return;
    }
    const at = ctx.currentTime;
    // The three opening bursts share one audible explosion instead of a loud stack.
    if (at - lastBurst < .14) return;
    lastBurst = at;
    explosion(at);
  };
  const setMuted = (next: boolean) => {
    isMuted = next;
    master.gain.setTargetAtTime(next ? 0 : .62, ctx.currentTime, .025);
    if (!next) {
      if (pendingBurst && ctx.state === "running") {
        pendingBurst = false;
        explosion(ctx.currentTime + .01);
      }
      maybeCelebrate();
    }
  };
  const stop = () => {
    if (closed) return;
    closed = true;
    removeEventListener("pointerdown", onInteraction);
    removeEventListener("keydown", onInteraction);
    ctx.removeEventListener("statechange", notify);
    master.gain.setTargetAtTime(0, ctx.currentTime, .02);
    setTimeout(() => { ctx.close().catch(() => {}); }, 60);
  };

  return { blocked: () => closed || ctx.state !== "running", unlock, setMuted, celebrate, launch, burst, stop };
}
