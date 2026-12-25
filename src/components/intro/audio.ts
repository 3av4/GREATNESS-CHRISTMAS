// Procedural ambient arctic soundscape (wind, ice drone, chimes) — no external audio files.
export function createArcticAudio(muted: boolean) {
  const AC = window.AudioContext ?? (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
  const ctx = new AC();
  const master = ctx.createGain();
  master.gain.value = muted ? 0 : 0.7;
  master.connect(ctx.destination);
  const now = () => ctx.currentTime;

  const noise = ctx.createBuffer(1, ctx.sampleRate * 3, ctx.sampleRate);
  const data = noise.getChannelData(0);
  let last = 0;
  for (let i = 0; i < data.length; i++) { last = (last + 0.02 * (Math.random() * 2 - 1)) / 1.02; data[i] = last * 3.2; }
  const wind = ctx.createBufferSource();
  wind.buffer = noise;
  wind.loop = true;
  const band = ctx.createBiquadFilter();
  band.type = "bandpass";
  band.frequency.value = 420;
  band.Q.value = 0.9;
  const windGain = ctx.createGain();
  windGain.gain.value = 0.55;
  const lfo = ctx.createOscillator();
  lfo.frequency.value = 0.11;
  const lfoGain = ctx.createGain();
  lfoGain.gain.value = 240;
  lfo.connect(lfoGain).connect(band.frequency);
  wind.connect(band).connect(windGain).connect(master);

  const pad = ctx.createGain();
  pad.gain.setValueAtTime(0, now());
  pad.gain.linearRampToValueAtTime(0.11, now() + 8);
  const low = ctx.createBiquadFilter();
  low.frequency.value = 700;
  pad.connect(low).connect(master);
  const voices = [55, 82.4, 110.3, 164.8, 220.6].map((f, i) => {
    const o = ctx.createOscillator();
    o.type = i > 2 ? "triangle" : "sine";
    o.frequency.value = f;
    const g = ctx.createGain();
    g.gain.value = i > 2 ? 0.25 : 0.6;
    o.connect(g).connect(pad);
    o.start();
    return o;
  });
  wind.start();
  lfo.start();

  const chime = (freqs: number[], gain = 0.09, spacing = 0.09) => {
    freqs.forEach((f, i) => {
      const at = now() + i * spacing;
      const o = ctx.createOscillator();
      const g = ctx.createGain();
      o.frequency.value = f;
      g.gain.setValueAtTime(0, at);
      g.gain.linearRampToValueAtTime(gain, at + 0.02);
      g.gain.exponentialRampToValueAtTime(0.0001, at + 2.8);
      o.connect(g).connect(master);
      o.start(at);
      o.stop(at + 3);
    });
  };

  const unlock = () => { ctx.resume().catch(() => {}); };
  ctx.resume().catch(() => {});
  addEventListener("pointerdown", unlock);
  addEventListener("keydown", unlock);

  let closed = false;
  return {
    blocked: () => ctx.state !== "running",
    unlock,
    setMuted(m: boolean) { master.gain.setTargetAtTime(m ? 0 : 0.7, now(), 0.15); },
    cue(n: "star" | "flash" | "names" | "reveal") {
      if (ctx.state !== "running") return;
      if (n === "star") chime([220, 329.6, 440], 0.08, 0.35);
      if (n === "flash") chime([880, 1318.5, 1760, 2637], 0.1, 0.04);
      if (n === "names") chime([659.3, 784, 987.8, 1174.7, 1318.5, 1568, 1975.5, 2349], 0.05, 0.2);
      if (n === "reveal") chime([220, 277.2, 329.6, 440, 554.4], 0.09, 0.06);
    },
    stop() {
      if (closed) return;
      closed = true;
      removeEventListener("pointerdown", unlock);
      removeEventListener("keydown", unlock);
      master.gain.setTargetAtTime(0, now(), 0.6);
      setTimeout(() => { voices.forEach((v) => v.stop()); ctx.close().catch(() => {}); }, 2200);
    },
  };
}
export type ArcticAudio = ReturnType<typeof createArcticAudio>;
