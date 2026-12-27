import type * as BJS from "@babylonjs/core";
import { GLSL, WGSL } from "./shaders";

export type SceneMode = "intro" | "gate" | "home" | "ambient";
/**
 * `max`   — full power: WebGPU when available, native pixels, bloom + depth of field, dense snow.
 * `normal`— the balanced profile the world has always used, and it keeps adapting to the real fps.
 * `low`   — everything else is dropped: no post-processing extras, ~60 % of the pixels, light snow.
 */
export type Quality = "max" | "normal" | "low";
export type WorldOptions = { quality?: Quality; allowWebGPU?: boolean };
export type World = {
  kind: "webgpu" | "webgl2";
  setMode(m: SceneMode): void;
  setIntroTime(t: number): void;
  setPrefs(motion: boolean, snow: boolean): void;
  dispose(): void;
};

const clamp = (v: number, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const smooth = (a: number, b: number, v: number) => { const t = clamp((v - a) / (b - a)); return t * t * (3 - 2 * t); };
function rng(seed: number) { return () => { seed = (seed * 16807) % 2147483647; return (seed - 1) / 2147483646; }; }

async function createEngine(B: typeof BJS, host: HTMLElement, allowWebGPU: boolean) {
  const make = () => {
    const c = document.createElement("canvas");
    c.className = "world-canvas";
    c.setAttribute("aria-hidden", "true");
    host.appendChild(c);
    return c;
  };
  if (allowWebGPU && "gpu" in navigator) {
    let canvas: HTMLCanvasElement | null = null;
    try {
      if (await B.WebGPUEngine.IsSupportedAsync) {
        canvas = make();
        const engine = new B.WebGPUEngine(canvas, { antialias: true, adaptToDeviceRatio: false, powerPreference: "high-performance" });
        await engine.initAsync();
        return { engine: engine as unknown as BJS.Engine, canvas, kind: "webgpu" as const };
      }
    } catch {
      canvas?.remove(); // a canvas bound to WebGPU cannot be reused for WebGL
    }
  }
  const canvas = make();
  const gl = canvas.getContext("webgl2");
  if (!gl) { canvas.remove(); throw new Error("no-webgl2"); }
  const engine = new B.Engine(canvas, true, { adaptToDeviceRatio: false, stencil: false }, false);
  return { engine, canvas, kind: "webgl2" as const };
}

export async function createWorld(host: HTMLElement, onLost: () => void, opts: WorldOptions = {}): Promise<World> {
  const quality: Quality = opts.quality ?? "normal";
  const B = await import("@babylonjs/core");
  const { engine, canvas, kind } = await createEngine(B, host, opts.allowWebGPU !== false && quality !== "low");
  const V = B.Vector3;
  const C3 = (h: string) => B.Color3.FromHexString(h);

  const cores = navigator.hardwareConcurrency || 4;
  const small = Math.min(innerWidth, innerHeight) < 700;
  // the detected tier is the "normal" profile; `max` and `low` pin it to the ends of the ladder
  const detected = cores <= 4 ? 0 : small ? 1 : 2;
  const tier = quality === "max" ? 2 : quality === "low" ? 0 : detected;
  const dpr = window.devicePixelRatio || 1;
  // hardwareScalingLevel > 1 renders fewer pixels than the CSS box (cheap), < 1 supersamples
  const baseScale = quality === "low" ? 1.6 : quality === "max" ? 1 / Math.min(dpr, 2) : 1 / Math.min(dpr, tier === 2 ? 1.5 : 1.25);
  let scale = baseScale;
  engine.setHardwareScalingLevel(scale);

  const scene = new B.Scene(engine);
  scene.clearColor = new B.Color4(3 / 255, 8 / 255, 23 / 255, 1);
  scene.fogMode = B.Scene.FOGMODE_EXP2;
  scene.fogColor = C3("#07172D");
  scene.fogDensity = 0.011;
  scene.skipPointerMovePicking = true;

  const camera = new B.FreeCamera("cam", new V(0, 1.5, -18), scene);
  camera.minZ = 0.5;
  camera.maxZ = 500;

  const hemi = new B.HemisphericLight("hemi", new V(0, 1, -0.3), scene);
  hemi.intensity = 0.55;
  hemi.diffuse = C3("#9fdcff");
  hemi.groundColor = C3("#07172D");
  const key = new B.DirectionalLight("key", new V(-0.5, -0.6, 0.7), scene);
  key.intensity = 1.15;
  key.diffuse = C3("#C8E6FF");
  const rim = new B.PointLight("rim", new V(8, 3, -4), scene);
  rim.diffuse = C3("#0033FF");
  rim.intensity = 60;

  // ---------- shaders ----------
  const gpu = kind === "webgpu";
  const store = gpu ? B.ShaderStore.ShadersStoreWGSL : B.ShaderStore.ShadersStore;
  const src = gpu ? WGSL : GLSL;
  store.gsSkyVertexShader = src.skyVertex;
  store.gsSkyFragmentShader = src.skyFragment;
  store.gsChromeVertexShader = src.chromeVertex;
  store.gsChromeFragmentShader = src.chromeFragment;
  const lang = gpu ? B.ShaderLanguage.WGSL : B.ShaderLanguage.GLSL;

  const skyMat = new B.ShaderMaterial("sky", scene, "gsSky", {
    attributes: ["position"], uniforms: ["worldViewProjection", "time", "power"], shaderLanguage: lang,
  });
  skyMat.backFaceCulling = false;
  skyMat.disableDepthWrite = true;
  const sky = B.MeshBuilder.CreateSphere("sky", { diameter: 400, segments: 24 }, scene);
  sky.material = skyMat;
  sky.infiniteDistance = true;
  sky.applyFog = false;

  // ---------- real-time reflections of the sky for ice ----------
  const probe = new B.ReflectionProbe("probe", quality === "low" ? 64 : tier === 2 ? 256 : 128, scene);
  probe.renderList!.push(sky);
  probe.refreshRate = tier === 0 ? 0 : 6;
  probe.position = new V(0, 2, 0);

  const ice = new B.PBRMaterial("ice", scene);
  ice.albedoColor = C3("#bfeaff");
  ice.metallic = 0.25;
  ice.roughness = 0.08;
  ice.alpha = 0.62;
  ice.reflectionTexture = probe.cubeTexture;
  ice.environmentIntensity = 1.3;
  ice.emissiveColor = C3("#06345c");
  ice.clearCoat.isEnabled = true;
  ice.backFaceCulling = true;

  // procedural frost normal detail
  const frost = new B.DynamicTexture("frost", 256, scene, true);
  {
    const g = frost.getContext() as CanvasRenderingContext2D;
    const r = rng(11);
    g.fillStyle = "rgb(128,128,255)";
    g.fillRect(0, 0, 256, 256);
    for (let i = 0; i < 500; i++) {
      g.strokeStyle = `rgba(${90 + r() * 80},${90 + r() * 80},255,0.5)`;
      g.beginPath();
      const x = r() * 256, y = r() * 256;
      g.moveTo(x, y);
      g.lineTo(x + (r() - 0.5) * 40, y + (r() - 0.5) * 40);
      g.stroke();
    }
    frost.update();
    ice.bumpTexture = frost;
  }

  // ---------- crystals (faceted hexagonal ice prisms) ----------
  const crystal = new B.Mesh("crystal", scene);
  {
    const pos: number[] = [0, 1, 0];
    for (const [y, rad] of [[0.55, 0.62], [-0.7, 0.5]]) for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2 + (i % 2) * 0.12;
      pos.push(Math.cos(a) * rad, y + (i % 2) * 0.09, Math.sin(a) * rad);
    }
    pos.push(0, -1, 0);
    const idx: number[] = [];
    for (let i = 0; i < 6; i++) {
      const a = 1 + i, b = 1 + ((i + 1) % 6), c = 7 + i, d = 7 + ((i + 1) % 6);
      idx.push(0, a, b, a, c, b, b, c, d, c, 13, d);
    }
    const normals: number[] = [];
    B.VertexData.ComputeNormals(pos, idx, normals);
    if (normals[1] < 0) { for (let i = 0; i < idx.length; i += 3) [idx[i + 1], idx[i + 2]] = [idx[i + 2], idx[i + 1]]; }
    const vd = new B.VertexData();
    vd.positions = pos;
    vd.indices = idx;
    vd.normals = normals;
    vd.uvs = Array.from({ length: (pos.length / 3) * 2 }, (_, i) => (i % 2 ? pos[((i - 1) / 2) * 3 + 1] : pos[(i / 2) * 3]));
    vd.applyToMesh(crystal);
    crystal.convertToFlatShadedMesh();
  }
  crystal.material = ice;
  crystal.isVisible = false;
  const spawnCrystal = (p: BJS.Vector3, sx: number, sy: number, rz: number, ry: number) => {
    const c = crystal.createInstance("c");
    c.position = p;
    c.scaling = new V(sx, sy, sx);
    c.rotation = new V(0.1, ry, rz);
    return c;
  };
  const r = rng(42);
  for (let i = 0; i < (quality === "low" ? 8 : tier === 0 ? 14 : 30); i++) {
    const side = i % 2 ? 1 : -1;
    spawnCrystal(new V(side * (7 + r() * 9), -4.2 + r() * 0.8, -6 + r() * 20), 0.25 + r() * 0.55, 1.2 + r() * 3.2, -side * r() * 0.55, r() * 3);
  }

  // ---------- mountains ----------
  const rock = new B.StandardMaterial("rock", scene);
  rock.diffuseColor = new B.Color3(1, 1, 1);
  rock.specularColor = C3("#2a5a80");
  rock.emissiveColor = C3("#020a18");
  rock.backFaceCulling = false;
  const ridge = (z: number, height: number, seed: number) => {
    const rr = rng(seed);
    const n = 90, width = 210;
    const pos: number[] = [], col: number[] = [], idx: number[] = [];
    const tri = (pts: [number, number, number, number][]) => {
      for (const [x, y, zz, k] of pts) {
        idx.push(pos.length / 3);
        pos.push(x, y, zz);
        col.push(0.04 + k * 0.62, 0.1 + k * 0.72, 0.2 + k * 0.78, 1);
      }
    };
    const top: [number, number, number, number][] = [], mid: [number, number, number, number][] = [];
    // ridged multi-octave noise gives broad massifs with jagged crests
    const table = Array.from({ length: 256 }, () => rr());
    const noise = (v: number) => { const i = Math.floor(v), f = v - i; const u = f * f * (3 - 2 * f); return table[i & 255] * (1 - u) + table[(i + 1) & 255] * u; };
    const ridged = (v: number) => 1 - Math.abs(noise(v) * 2 - 1);
    for (let i = 0; i <= n; i++) {
      const x = -width / 2 + (width * i) / n;
      const valley = 0.3 + 0.7 * clamp(Math.abs(x) / 34);
      const k = clamp(Math.pow(ridged(x / 17 + 3), 2) * 0.72 + ridged(x / 6.5) * 0.2 + noise(x / 2.2) * 0.1);
      top.push([x, -5 + height * valley * k, z + rr() * 2, smooth(0.3, 0.85, k) * 0.85 + 0.08]);
      mid.push([x + (rr() - 0.5) * 3, -5 + height * valley * k * (0.3 + rr() * 0.3), z - 3 - rr() * 4, 0.04 + rr() * 0.2 * k]);
    }
    for (let i = 0; i < n; i++) {
      const b0: [number, number, number, number] = [top[i][0], -7, z - 9, 0];
      const b1: [number, number, number, number] = [top[i + 1][0], -7, z - 9, 0];
      tri([top[i], top[i + 1], mid[i]]);
      tri([mid[i], top[i + 1], mid[i + 1]]);
      tri([mid[i], mid[i + 1], b0]);
      tri([b0, mid[i + 1], b1]);
    }
    const vd = new B.VertexData();
    const normals: number[] = [];
    B.VertexData.ComputeNormals(pos, idx, normals);
    for (let i = 0; i < normals.length; i += 3) if (normals[i + 2] > 0) { normals[i] *= -1; normals[i + 1] *= -1; normals[i + 2] *= -1; }
    vd.positions = pos; vd.indices = idx; vd.colors = col; vd.normals = normals;
    const m = new B.Mesh("ridge" + seed, scene);
    vd.applyToMesh(m);
    m.material = rock;
    m.freezeWorldMatrix();
  };
  ridge(36, 12, 5);
  ridge(56, 21, 9);
  ridge(84, 33, 23);

  // frozen lake with sky reflections
  const lakeMat = new B.PBRMaterial("lake", scene);
  lakeMat.albedoColor = C3("#07172D");
  lakeMat.metallic = 0.85;
  lakeMat.roughness = 0.16;
  lakeMat.reflectionTexture = probe.cubeTexture;
  lakeMat.environmentIntensity = 1.3;
  lakeMat.bumpTexture = frost;
  const lake = B.MeshBuilder.CreateGround("lake", { width: 200, height: 110 }, scene);
  lake.position.set(0, -5.4, 20);
  lake.material = lakeMat;

  // ---------- soft sprites: snow, fog, light shafts ----------
  const soft = (name: string, inner: string) => {
    const t = new B.DynamicTexture(name, 128, scene, true);
    const g = t.getContext() as CanvasRenderingContext2D;
    const grd = g.createRadialGradient(64, 64, 0, 64, 64, 64);
    grd.addColorStop(0, inner);
    grd.addColorStop(1, "rgba(255,255,255,0)");
    g.fillStyle = grd;
    g.fillRect(0, 0, 128, 128);
    t.update();
    t.hasAlpha = true;
    return t;
  };
  const dot = soft("dot", "rgba(255,255,255,1)");
  const haze = soft("haze", "rgba(255,255,255,0.55)");
  const sheet = (name: string, color: string, alpha: number, w: number, h: number, p: BJS.Vector3, additive = false) => {
    const m = new B.StandardMaterial(name, scene);
    m.disableLighting = true;
    m.emissiveColor = C3(color);
    m.opacityTexture = haze;
    m.alpha = alpha;
    m.disableDepthWrite = true;
    m.backFaceCulling = false;
    if (additive) m.alphaMode = B.Constants.ALPHA_ADD;
    const q = B.MeshBuilder.CreatePlane(name, { width: w, height: h }, scene);
    q.material = m;
    q.position = p;
    q.applyFog = false;
    return q;
  };
  const fogs = [0, 1, 2, 3].map((i) => sheet("fog" + i, "#3f7fb5", 0.3, 50, 9, new V(-30 + i * 20, -4.2, 6 + i * 8)));
  const shafts = [-1, 1].map((s) => {
    const q = sheet("shaft" + s, "#2a8cff", 0.28, 7, 46, new V(s * 13, 8, 24), true);
    q.rotation.z = s * 0.45;
    return q;
  });

  const particles = (name: string, cap: number) => {
    const ps = B.GPUParticleSystem.IsSupported
      ? new B.GPUParticleSystem(name, { capacity: cap }, scene)
      : new B.ParticleSystem(name, Math.round(cap * 0.5), scene);
    ps.particleTexture = dot;
    ps.blendMode = B.ParticleSystem.BLENDMODE_ADD;
    return ps;
  };
  const snowCap = quality === "low" ? 420 : [600, 1600, 3500][tier];
  const snow = particles("snow", snowCap);
  snow.emitter = new V(0, 12, 4);
  snow.createBoxEmitter(new V(-0.3, -1, -0.1), new V(0.3, -1, 0.1), new V(-28, -2, -18), new V(28, 4, 22));
  snow.minSize = 0.05; snow.maxSize = 0.19;
  snow.minLifeTime = 6; snow.maxLifeTime = 11;
  snow.minEmitPower = 0.8; snow.maxEmitPower = 2;
  snow.emitRate = snowCap / 9;
  snow.color1 = new B.Color4(0.95, 0.98, 1, 0.9);
  snow.color2 = new B.Color4(0.6, 0.85, 1, 0.6);
  snow.colorDead = new B.Color4(0.5, 0.7, 1, 0);
  snow.preWarmCycles = 200;
  snow.preWarmStepOffset = 4;

  // intro: snow converging to the centre
  const gather = particles("gather", quality === "low" ? 320 : [500, 1200, 2500][tier]);
  gather.emitter = new V(0, 0.5, 0);
  gather.createSphereEmitter(14, 0.2);
  gather.minEmitPower = -4.5; gather.maxEmitPower = -3;
  gather.minLifeTime = 2.2; gather.maxLifeTime = 3.2;
  gather.minSize = 0.04; gather.maxSize = 0.16;
  gather.emitRate = quality === "low" ? 120 : [180, 420, 850][tier];
  gather.color1 = new B.Color4(0.44, 0.91, 1, 1);
  gather.color2 = new B.Color4(0.95, 0.98, 1, 1);
  gather.colorDead = new B.Color4(0, 0.2, 1, 0);

  const core = sheet("core", "#2f8fff", 0, 9, 9, new V(0, 0.5, 3), true);

  // ---------- polar meteors ----------
  const meteorMat = new B.StandardMaterial("meteor", scene);
  meteorMat.disableLighting = true;
  meteorMat.emissiveColor = C3("#bff4ff");
  meteorMat.opacityTexture = haze;
  meteorMat.backFaceCulling = false;
  meteorMat.disableDepthWrite = true;
  const meteors = [0, 1, 2].map((i) => {
    const m = B.MeshBuilder.CreatePlane("met" + i, { width: 9, height: 0.28 }, scene);
    m.material = meteorMat;
    m.applyFog = false;
    m.rotation.z = -0.5;
    return { m, offset: i * 2.9, seed: rng(100 + i * 7) };
  });

  // ---------- chrome star (official artwork, extruded into layered 3D) ----------
  const starRoot = new B.TransformNode("starRoot", scene);
  const starTex = new B.Texture("/brand/star.webp", scene);
  starTex.hasAlpha = true;
  const layers = quality === "low" ? 4 : tier === 0 ? 6 : 12;
  const starMats: BJS.ShaderMaterial[] = [];
  for (let i = layers - 1; i >= 0; i--) {
    const m = new B.ShaderMaterial("chrome" + i, scene, "gsChrome", {
      attributes: ["position", "uv"], uniforms: ["worldViewProjection", "time", "tint", "fade"],
      samplers: ["textureSampler"], needAlphaBlending: true, shaderLanguage: lang,
    });
    m.setTexture("textureSampler", starTex);
    m.backFaceCulling = false;
    m.setFloat("tint", i === 0 ? 1.08 : 0.18 + 0.4 * (1 - i / layers));
    starMats.push(m);
    const p = B.MeshBuilder.CreatePlane("starLayer" + i, { size: 10 }, scene);
    p.material = m;
    p.parent = starRoot;
    p.position.z = i * 0.055;
    p.alphaIndex = layers - i;
  }
  const ring = Array.from({ length: 16 }, (_, i) => {
    const a = (i / 16) * Math.PI * 2;
    const c = spawnCrystal(new V(Math.cos(a) * 4.6, Math.sin(a) * 4.6 + 0.5, 1), 0.14, 0.7, a - Math.PI / 2, a);
    c.setEnabled(false);
    return c;
  });

  // ---------- post-processing ----------
  const pipe = new B.DefaultRenderingPipeline("pipe", tier > 0, scene, [camera]);
  pipe.fxaaEnabled = tier > 0 && quality !== "low";
  pipe.bloomEnabled = tier > 0;
  pipe.bloomThreshold = 0.72;
  pipe.bloomWeight = 0.32;
  pipe.bloomKernel = 48;
  pipe.bloomScale = 0.5;
  // "max" also gets 4x MSAA on top of FXAA — only worth it on devices that asked for it
  if (quality === "max") pipe.samples = 4;
  if (tier === 2) {
    pipe.depthOfField.focalLength = 60;
    pipe.depthOfField.fStop = 3.5;
    pipe.depthOfFieldBlurLevel = B.DepthOfFieldEffectBlurLevel.Low;
  }
  pipe.imageProcessing.vignetteEnabled = true;
  pipe.imageProcessing.vignetteWeight = 1.8;
  pipe.imageProcessing.vignetteColor = new B.Color4(0, 0.02, 0.08, 0);

  // ---------- animation ----------
  let mode: SceneMode = "ambient";
  let introT = 0;
  let motion = true;
  let snowOn = true;
  let time = 0;
  let stillFrames = 0;
  let px = 0, py = 0, tx = 0, ty = 0;
  const onPointer = (e: PointerEvent) => { tx = e.clientX / innerWidth - 0.5; ty = e.clientY / innerHeight - 0.5; };
  addEventListener("pointermove", onPointer, { passive: true });

  const sync = () => {
    if (snowOn && motion) snow.start(); else snow.stop();
    if (mode === "intro") gather.start(); else gather.stop();
    pipe.depthOfFieldEnabled = tier === 2 && mode === "intro";
    starRoot.setEnabled(mode === "intro");
    core.setEnabled(mode === "intro");
    if (mode !== "intro") { ring.forEach((c) => c.setEnabled(false)); pipe.imageProcessing.exposure = mode === "ambient" ? 0.75 : 1; }
    stillFrames = 0;
  };

  const update = () => {
    const dt = Math.min(engine.getDeltaTime() / 1000, 0.05);
    if (motion) time += dt;
    px += (tx - px) * 0.04;
    py += (ty - py) * 0.04;
    skyMat.setFloat("time", time);
    skyMat.setFloat("power", mode === "intro" ? 0.2 + smooth(2, 7, introT) * 0.9 : mode === "ambient" ? 0.7 : 1);
    starMats.forEach((m) => m.setFloat("time", time));
    fogs.forEach((f, i) => { f.position.x = ((((-30 + i * 20 + time * (0.5 + i * 0.12)) + 45) % 90) - 45); });
    shafts.forEach((s, i) => { s.visibility = 0.75 + Math.sin(time * 0.5 + i * 2) * 0.25; });
    meteors.forEach(({ m, offset, seed }, i) => {
      const cycle = (time + offset) % 8.5;
      const k = cycle / 1.7;
      m.setEnabled(motion && k < 1);
      if (k < 1) {
        m.position.set(-26 + i * 17 + k * 17, 17 - k * 9 + seed() * 0.02, 28 + i * 6);
        m.visibility = Math.sin(k * Math.PI);
      }
    });

    const aspect = engine.getRenderWidth() / engine.getRenderHeight();
    camera.fov = aspect < 0.8 ? 1.0 : 0.82;
    if (mode === "intro") {
      const t = introT;
      // continuous glide from the frozen void toward the star
      const glide = smooth(0, 12, t);
      camera.position.set(Math.sin(t * 0.25) * 0.8 * (1 - smooth(9, 13, t)), 1.6 - glide * 1.1, -40 + glide * 23 + smooth(13, 25, t) * 2.5);
      camera.setTarget(new V(0, 0.5 + smooth(22, 25, t) * 0.6, 4));
      pipe.imageProcessing.exposure = 0.04 + smooth(0.6, 6, t) * 0.96 - smooth(13.4, 16, t) * 0.25;
      core.visibility = 1;
      (core.material as BJS.StandardMaterial).alpha = smooth(1.5, 5, t) * (0.55 + Math.sin(time * 2) * 0.1) * (1 - smooth(14, 17, t));
      gather.emitRate = t < 12 ? (quality === "low" ? 120 : [180, 420, 850][tier]) : 40;
      // the chrome star arrives with weight
      const arrive = clamp((t - 5) / 7);
      const e = 1 - Math.pow(1 - arrive, 3);
      starRoot.setEnabled(t > 5 && t < 13.15);
      starRoot.position.set(0, 0.5 + Math.sin(time * 0.9) * 0.08, 60 * (1 - e));
      starRoot.rotation.set(Math.sin(t * 0.7) * 0.12 * (1 - e * 0.7), -2.5 * (1 - e) + Math.sin((t - 5) * 0.8) * 0.22 * (1 - smooth(11.5, 13, t)), (1 - e) * -0.8);
      const fit = clamp(aspect * 1.45, 0.5, 1);
      starRoot.scaling.setAll(fit * (1 + smooth(12.3, 13.1, t) * 0.14));
      starMats.forEach((m) => m.setFloat("fade", smooth(5, 6.5, t)));
      ring.forEach((c, i) => {
        const g = smooth(8.5 + i * 0.12, 10.5 + i * 0.12, t) * (1 - smooth(13, 14.2, t));
        c.setEnabled(g > 0.01);
        c.scaling.set(0.16 * g * fit, 0.8 * g * fit, 0.16 * g * fit);
        const a = (i / 16) * Math.PI * 2 + time * 0.12;
        c.position.set(Math.cos(a) * 4.7 * fit, Math.sin(a) * 4.7 * fit + 0.5, 1);
        c.rotation.z = a - Math.PI / 2;
      });
    } else {
      const scroll = Math.min(scrollY / innerHeight, 1.5);
      const z = mode === "gate" ? -15 : -19;
      camera.position.set(px * 3 + Math.sin(time * 0.08) * 0.6, 1.4 - py * 1.4 - scroll * 1.2, z + scroll * 3);
      camera.setTarget(new V(px * 0.6, 2.2 - scroll, 14));
    }
  };

  let frame = 0;
  let renders = 0;
  let lastCheck = performance.now();
  let lastScaleChange = 0;
  const loop = () => {
    frame++;
    if (!motion && mode !== "intro") { if (stillFrames++ > 150) return; }
    // ambient renders every other frame to save battery — `max` keeps every frame
    if (mode === "ambient" && frame % 2 && quality !== "max") return;
    update();
    scene.render();
    renders++;
    const now = performance.now();
    const elapsed = now - lastCheck;
    if (elapsed > 3000) {
      // count the frames we actually drew — `ambient` skips every other frame on purpose, so
      // engine.getFps() reported half the truth and the quality kept jumping around
      const fps = (renders * 1000) / elapsed;
      renders = 0;
      lastCheck = now;
      const target = mode === "ambient" ? (quality === "max" ? 55 : 26) : 48;
      if (now - lastScaleChange > 8000) {
        const next = fps < target * 0.6 ? Math.min(scale * 1.15, 2) : fps > target * 1.5 ? Math.max(scale / 1.1, baseScale) : scale;
        if (next !== scale) { scale = next; lastScaleChange = now; engine.setHardwareScalingLevel(scale); }
      }
    }
  };

  const onVisibility = () => { engine.stopRenderLoop(); if (!document.hidden) engine.runRenderLoop(loop); };
  // Mobile browsers fire `resize` while the address bar slides away during scrolling. Resizing the
  // WebGL drawing buffer there flashes the entire background, so only react to a real width change
  // (rotation / window resize) and coalesce it into one animation frame.
  let lastWidth = innerWidth;
  let resizeQueued = false;
  const onResize = () => {
    if (innerWidth === lastWidth) return;
    lastWidth = innerWidth;
    if (resizeQueued) return;
    resizeQueued = true;
    requestAnimationFrame(() => { resizeQueued = false; engine.resize(); stillFrames = 0; });
  };
  document.addEventListener("visibilitychange", onVisibility);
  addEventListener("resize", onResize);
  // a lost GPU (driver reset, device removed) hands over to the next fallback
  const lostObserver = engine.onContextLostObservable.add(() => setTimeout(onLost, 0));
  sync();
  engine.resize();
  engine.runRenderLoop(loop);

  return {
    kind,
    setMode(m) { if (m !== mode) { mode = m; sync(); } },
    setIntroTime(t) { introT = t; },
    setPrefs(m, s) { motion = m; snowOn = s; sync(); },
    dispose() {
      removeEventListener("pointermove", onPointer);
      removeEventListener("resize", onResize);
      document.removeEventListener("visibilitychange", onVisibility);
      engine.onContextLostObservable.remove(lostObserver);
      engine.stopRenderLoop();
      scene.dispose();
      engine.dispose();
      canvas.remove();
    },
  };
}
