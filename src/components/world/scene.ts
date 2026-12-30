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
  // glacial ice: refracts the aurora through its body, a wet clear-coat on top, and a faint
  // cold glow from inside so the facets read even in the dark
  ice.albedoColor = C3("#d6f3ff");
  ice.metallic = 0.05;
  ice.roughness = 0.035;
  ice.reflectionTexture = probe.cubeTexture;
  ice.environmentIntensity = 1.9;
  ice.emissiveColor = C3("#04406e");
  ice.emissiveIntensity = 0.9;
  ice.clearCoat.isEnabled = true;
  ice.clearCoat.intensity = 1;
  ice.clearCoat.roughness = 0.02;
  ice.subSurface.isRefractionEnabled = true;
  ice.subSurface.refractionTexture = probe.cubeTexture;
  ice.subSurface.indexOfRefraction = 1.31;
  ice.subSurface.refractionIntensity = 0.95;
  ice.subSurface.tintColor = C3("#7fd4ff");
  ice.subSurface.tintColorAtDistance = 2.2;
  ice.backFaceCulling = true;

  // procedural frost normal detail: hairline cracks, branching feathers and fine grain
  const frost = new B.DynamicTexture("frost", 512, scene, true);
  {
    const g = frost.getContext() as CanvasRenderingContext2D;
    const r = rng(11);
    g.fillStyle = "rgb(128,128,255)";
    g.fillRect(0, 0, 512, 512);
    for (let i = 0; i < 2600; i++) {
      g.fillStyle = `rgba(${110 + r() * 36},${110 + r() * 36},255,0.35)`;
      g.fillRect(r() * 512, r() * 512, 1 + r() * 2, 1 + r() * 2);
    }
    const crack = (x: number, y: number, a: number, len: number, depth: number) => {
      g.strokeStyle = `rgba(${70 + r() * 120},${70 + r() * 120},255,${0.35 + depth * 0.12})`;
      g.lineWidth = 0.6 + depth * 0.5;
      g.beginPath();
      g.moveTo(x, y);
      let cx = x, cy = y;
      for (let s = 0; s < 6; s++) {
        a += (r() - 0.5) * 0.6;
        cx += Math.cos(a) * len / 6;
        cy += Math.sin(a) * len / 6;
        g.lineTo(cx, cy);
        if (depth > 0 && r() < 0.35) crack(cx, cy, a + (r() < 0.5 ? 0.9 : -0.9), len * 0.45, depth - 1);
      }
      g.stroke();
    };
    for (let i = 0; i < 70; i++) crack(r() * 512, r() * 512, r() * Math.PI * 2, 40 + r() * 90, 2);
    frost.update();
    frost.uScale = frost.vScale = 1.5;
    ice.bumpTexture = frost;
    ice.bumpTexture.level = 0.55;
  }

  // ---------- crystals (irregular hexagonal ice prisms with off-centre, chiselled tips) ----------
  // a few hand-varied shapes are instanced, so the field never looks copy-pasted
  const buildCrystal = (seed: number) => {
    const rr = rng(seed);
    const sides = 6;
    const radii = Array.from({ length: sides }, () => 0.42 + rr() * 0.22);
    const rot = rr() * Math.PI;
    const ring = (y: number, k: number) => radii.map((rad, i) => {
      const a = rot + (i / sides) * Math.PI * 2 + (rr() - 0.5) * 0.08;
      return [Math.cos(a) * rad * k, y + (rr() - 0.5) * 0.05, Math.sin(a) * rad * k] as const;
    });
    const tipY = 1 + rr() * 0.25;
    const levels = [ring(-1, 0.82), ring(-0.2, 1), ring(0.5 + rr() * 0.12, 0.96), ring(0.66 + rr() * 0.1, 0.62)];
    const pos: number[] = [];
    const idx: number[] = [];
    const quad = (a: readonly number[], b: readonly number[], c: readonly number[], d: readonly number[]) => {
      const o = pos.length / 3;
      pos.push(...a, ...b, ...c, ...d);
      idx.push(o, o + 1, o + 2, o, o + 2, o + 3);
    };
    const tri = (a: readonly number[], b: readonly number[], c: readonly number[]) => {
      const o = pos.length / 3;
      pos.push(...a, ...b, ...c);
      idx.push(o, o + 1, o + 2);
    };
    for (let l = 0; l < levels.length - 1; l++) for (let i = 0; i < sides; i++) {
      const j = (i + 1) % sides;
      quad(levels[l][i], levels[l][j], levels[l + 1][j], levels[l + 1][i]);
    }
    const tip = [(rr() - 0.5) * 0.18, tipY, (rr() - 0.5) * 0.18] as const;
    const top = levels[levels.length - 1];
    for (let i = 0; i < sides; i++) tri(top[i], top[(i + 1) % sides], tip);
    const bottom = [0, -1.05, 0] as const;
    for (let i = 0; i < sides; i++) tri(levels[0][(i + 1) % sides], levels[0][i], bottom);
    const normals: number[] = [];
    B.VertexData.ComputeNormals(pos, idx, normals);
    // make every face point outward from the prism axis
    for (let f = 0; f < idx.length; f += 3) {
      const a = idx[f] * 3;
      const cx = pos[a], cz = pos[a + 2];
      if (normals[a] * cx + normals[a + 2] * cz < 0 && Math.abs(normals[a + 1]) < 0.9) {
        [idx[f + 1], idx[f + 2]] = [idx[f + 2], idx[f + 1]];
      }
    }
    const fixed: number[] = [];
    B.VertexData.ComputeNormals(pos, idx, fixed);
    const vd = new B.VertexData();
    vd.positions = pos;
    vd.indices = idx;
    vd.normals = fixed;
    vd.uvs = Array.from({ length: (pos.length / 3) * 2 }, (_, i) => (i % 2 ? pos[((i - 1) / 2) * 3 + 1] * 0.5 + 0.5 : pos[(i / 2) * 3] * 0.5 + 0.5));
    const m = new B.Mesh("crystal" + seed, scene);
    vd.applyToMesh(m);
    m.material = ice;
    m.isVisible = false;
    return m;
  };
  const crystals = [3, 17, 29, 61].map(buildCrystal);
  let variant = 0;
  const spawnCrystal = (p: BJS.Vector3, sx: number, sy: number, rz: number, ry: number, base = crystals[variant++ % crystals.length]) => {
    const c = base.createInstance("c");
    c.position = p;
    c.scaling = new V(sx, sy, sx);
    c.rotation = new V(0.1, ry, rz);
    return c;
  };
  const r = rng(42);
  // clusters: one dominant spire with smaller shards splaying out from the same root
  const sites = quality === "low" ? 5 : tier === 0 ? 8 : 14;
  for (let i = 0; i < sites; i++) {
    const side = i % 2 ? 1 : -1;
    const root = new V(side * (7 + r() * 10), -4.6 + r() * 0.5, -6 + r() * 24);
    const main = 1.4 + r() * 3.2;
    spawnCrystal(root.clone(), 0.32 + r() * 0.4, main, -side * (0.08 + r() * 0.3), r() * 3);
    const shards = quality === "low" ? 1 : 2 + Math.floor(r() * 3);
    for (let s = 0; s < shards; s++) {
      const a = r() * Math.PI * 2;
      const lean = 0.35 + r() * 0.55;
      spawnCrystal(
        root.add(new V(Math.cos(a) * 0.5, -0.2, Math.sin(a) * 0.5)),
        0.16 + r() * 0.2, main * (0.3 + r() * 0.35),
        Math.cos(a) * lean, r() * 3,
      ).rotation.x = Math.sin(a) * lean;
    }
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

  // a cold moon low behind the far ridge, with a wide halo that the bloom picks up
  const moonTex = new B.DynamicTexture("moonTex", 256, scene, true);
  {
    const g = moonTex.getContext() as CanvasRenderingContext2D;
    const rr = rng(77);
    const disc = g.createRadialGradient(118, 118, 10, 128, 128, 120);
    disc.addColorStop(0, "#f4fbff");
    disc.addColorStop(0.85, "#cfe3f2");
    disc.addColorStop(1, "#9fbcd6");
    g.fillStyle = disc;
    g.beginPath();
    g.arc(128, 128, 120, 0, Math.PI * 2);
    g.fill();
    for (let i = 0; i < 26; i++) {
      const a = rr() * Math.PI * 2, d = rr() * 95, rad = 4 + rr() * 22;
      g.fillStyle = `rgba(120,150,180,${0.12 + rr() * 0.18})`;
      g.beginPath();
      g.arc(128 + Math.cos(a) * d, 128 + Math.sin(a) * d, rad, 0, Math.PI * 2);
      g.fill();
    }
    moonTex.update();
    moonTex.hasAlpha = true;
  }
  const moonMat = new B.StandardMaterial("moon", scene);
  moonMat.disableLighting = true;
  moonMat.emissiveTexture = moonTex;
  moonMat.opacityTexture = moonTex;
  moonMat.disableDepthWrite = true;
  const moon = B.MeshBuilder.CreatePlane("moon", { size: 9 }, scene);
  moon.material = moonMat;
  moon.position.set(-34, 30, 150);
  moon.applyFog = false;
  const halo = sheet("halo", "#4aa8ff", 0.55, 70, 70, new V(-34, 30, 151), true);
  halo.renderingGroupId = 0;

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

  // large out-of-focus flakes drifting right in front of the lens give the shot real depth
  const near = tier > 0 ? particles("near", tier === 2 ? 90 : 45) : null;
  if (near) {
    near.emitter = camera.position;
    near.createBoxEmitter(new V(-0.4, -1, -0.2), new V(0.4, -0.6, 0.2), new V(-7, -1, 2), new V(7, 6, 9));
    near.minSize = 0.18; near.maxSize = 0.5;
    near.minLifeTime = 3; near.maxLifeTime = 5;
    near.minEmitPower = 0.4; near.maxEmitPower = 1;
    near.emitRate = tier === 2 ? 18 : 9;
    near.color1 = new B.Color4(0.75, 0.9, 1, 0.22);
    near.color2 = new B.Color4(0.55, 0.8, 1, 0.12);
    near.colorDead = new B.Color4(0.4, 0.6, 1, 0);
  }

  // impact: an expanding shock ring and a burst of ice shards when the star lands
  const ringTex = new B.DynamicTexture("shockTex", 256, scene, true);
  {
    const g = ringTex.getContext() as CanvasRenderingContext2D;
    const grd = g.createRadialGradient(128, 128, 0, 128, 128, 128);
    grd.addColorStop(0, "rgba(255,255,255,0)");
    grd.addColorStop(0.7, "rgba(255,255,255,0)");
    grd.addColorStop(0.88, "rgba(255,255,255,0.95)");
    grd.addColorStop(0.93, "rgba(255,255,255,0.35)");
    grd.addColorStop(1, "rgba(255,255,255,0)");
    g.fillStyle = grd;
    g.fillRect(0, 0, 256, 256);
    ringTex.update();
    ringTex.hasAlpha = true;
  }
  const shockMat = new B.StandardMaterial("shock", scene);
  shockMat.disableLighting = true;
  shockMat.emissiveColor = C3("#9fe8ff");
  shockMat.opacityTexture = ringTex;
  shockMat.alphaMode = B.Constants.ALPHA_ADD;
  shockMat.disableDepthWrite = true;
  shockMat.backFaceCulling = false;
  const shock = B.MeshBuilder.CreatePlane("shock", { size: 1 }, scene);
  shock.material = shockMat;
  shock.position.set(0, 0.5, 1.5);
  shock.applyFog = false;
  shock.setEnabled(false);

  const burst = new B.ParticleSystem("burst", quality === "low" ? 120 : [180, 360, 600][tier], scene);
  burst.particleTexture = dot;
  burst.blendMode = B.ParticleSystem.BLENDMODE_ADD;
  burst.emitter = new V(0, 0.5, 1);
  burst.createSphereEmitter(1.2, 0.4);
  burst.minEmitPower = 7; burst.maxEmitPower = 19;
  burst.minLifeTime = 1.1; burst.maxLifeTime = 2.4;
  burst.minSize = 0.05; burst.maxSize = 0.24;
  burst.gravity = new V(0, -4, 0);
  burst.addDragGradient(0, 0.2);
  burst.addDragGradient(1, 0.85);
  burst.color1 = new B.Color4(0.85, 0.97, 1, 1);
  burst.color2 = new B.Color4(0.3, 0.8, 1, 1);
  burst.colorDead = new B.Color4(0, 0.2, 1, 0);
  burst.emitRate = 0;
  let burstFired = false;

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
      attributes: ["position", "uv"], uniforms: ["worldViewProjection", "time", "tint", "fade", "heat"],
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
  // filmic response: ACES keeps the aurora and the impact flash from clipping to flat white
  pipe.imageProcessing.toneMappingEnabled = true;
  pipe.imageProcessing.toneMappingType = B.ImageProcessingConfiguration.TONEMAPPING_ACES;
  pipe.imageProcessing.contrast = 1.18;
  const film = tier > 0;
  pipe.chromaticAberrationEnabled = film;
  if (film) {
    pipe.chromaticAberration.aberrationAmount = 8;
    pipe.chromaticAberration.radialIntensity = 1.4;
  }
  pipe.grainEnabled = film;
  if (film) { pipe.grain.intensity = 7; pipe.grain.animated = true; }
  const baseBloom = pipe.bloomWeight;
  const exposureBoost = 1.25;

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
    if (near) { if (snowOn && motion) near.start(); else near.stop(); }
    if (mode !== "intro") {
      ring.forEach((c) => c.setEnabled(false));
      shock.setEnabled(false);
      burst.stop();
      pipe.imageProcessing.exposure = (mode === "ambient" ? 0.75 : 1) * exposureBoost;
      pipe.bloomWeight = baseBloom;
      if (film) pipe.chromaticAberration.aberrationAmount = 8;
    }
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
      // impact envelope: a sharp hit at 13 s that rings out over ~1 s, preceded by a low rumble
      const impact = t >= 13 ? Math.exp(-(t - 13) * 3.2) : 0;
      const rumble = smooth(11.8, 13, t) * (t < 13 ? 1 : 0);
      const shake = motion ? impact * 0.35 + rumble * 0.06 : 0;

      // crane shot: open on the aurora, tilt down to the horizon, then a long dolly toward the star
      const glide = smooth(0, 12, t);
      const tilt = smooth(0.5, 6.5, t);
      camera.position.set(
        Math.sin(t * 0.25) * 0.8 * (1 - smooth(9, 13, t)) + Math.sin(time * 53) * shake,
        2.4 - glide * 1.9 + Math.cos(time * 61) * shake,
        -46 + glide * 29 + smooth(13, 25, t) * 2.5,
      );
      camera.setTarget(new V(0, 16 - tilt * 15.5 + smooth(22, 25, t) * 0.6, 4));
      camera.rotation.z = Math.sin(t * 0.35) * 0.05 * (1 - smooth(10, 13, t)) + Math.sin(time * 47) * shake * 0.04;

      // the light breathes in before the hit, then blows out and settles
      const dip = smooth(12.2, 12.95, t) * (1 - smooth(13, 13.1, t));
      pipe.imageProcessing.exposure = (0.04 + smooth(0.6, 6, t) * 0.96 - dip * 0.35 + impact * 2.2 - smooth(13.4, 16, t) * 0.25) * exposureBoost;
      pipe.bloomWeight = baseBloom + impact * 0.9 + smooth(11, 13, t) * (t < 13 ? 0.25 : 0);
      if (film) pipe.chromaticAberration.aberrationAmount = 8 + impact * 70 + rumble * 14;

      core.visibility = 1;
      (core.material as BJS.StandardMaterial).alpha = smooth(1.5, 5, t) * (0.55 + Math.sin(time * 2) * 0.1 + rumble * 0.4) * (1 - smooth(14, 17, t));
      gather.emitRate = t < 12 ? (quality === "low" ? 120 : [180, 420, 850][tier]) : 40;

      // the chrome star spirals in from deep space, winds up one full turn, and lands square-on
      const arrive = clamp((t - 5) / 7);
      const e = 1 - Math.pow(1 - arrive, 4);
      const windup = Math.PI * 2 * Math.pow(clamp((t - 11.6) / 1.45), 3);
      starRoot.setEnabled(t > 5 && t < 13.15);
      starRoot.position.set(Math.sin(arrive * Math.PI * 1.5) * 6 * (1 - e), 0.5 + Math.sin(time * 0.9) * 0.08 + Math.cos(arrive * Math.PI * 1.5) * 2 * (1 - e), 60 * (1 - e));
      starRoot.rotation.set(
        Math.sin(t * 0.7) * 0.12 * (1 - e * 0.7),
        -3.2 * (1 - e) + Math.sin((t - 5) * 0.8) * 0.22 * (1 - smooth(11, 12.4, t)) + windup,
        (1 - e) * -0.9,
      );
      const fit = clamp(aspect * 1.45, 0.5, 1);
      starRoot.scaling.setAll(fit * (1 + smooth(12.3, 13.1, t) * 0.14));
      starMats.forEach((m) => { m.setFloat("fade", smooth(5, 6.5, t)); m.setFloat("heat", smooth(12.2, 13.1, t) * 0.85); });
      if (tier === 2) pipe.depthOfField.focusDistance = Math.max(1, starRoot.position.z - camera.position.z) * 1000;

      // the crystal halo forms around the star, then is blown outward by the impact
      const blast = smooth(13, 14.4, t);
      ring.forEach((c, i) => {
        const g = smooth(8.5 + i * 0.12, 10.5 + i * 0.12, t) * (1 - smooth(13.2, 14.4, t));
        c.setEnabled(g > 0.01);
        c.scaling.set(0.16 * g * fit, 0.8 * g * fit, 0.16 * g * fit);
        const a = (i / 16) * Math.PI * 2 + time * 0.12 + windup * 0.4;
        const rad = (4.7 + blast * 9) * fit;
        c.position.set(Math.cos(a) * rad, Math.sin(a) * rad + 0.5, 1 - blast * 4);
        c.rotation.z = a - Math.PI / 2 + blast * 3;
      });

      const k = clamp((t - 13) / 1.5);
      shock.setEnabled(motion && t >= 13 && k < 1);
      if (k < 1) {
        shock.scaling.setAll(1 + (1 - Math.pow(1 - k, 3)) * 34);
        shock.visibility = Math.pow(1 - k, 2);
      }
      if (t < 12) burstFired = false;
      else if (t >= 13 && !burstFired && motion) {
        burstFired = true;
        burst.manualEmitCount = burst.getCapacity();
        burst.start();
      }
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
