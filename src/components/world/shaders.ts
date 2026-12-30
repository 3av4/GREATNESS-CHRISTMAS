// Custom sky (volumetric aurora curtains, milky way, twinkling stars) and chrome-sweep shaders,
// in WGSL (WebGPU) and GLSL (WebGL 2). Both versions must stay visually identical.

export const GLSL = {
  skyVertex: `precision highp float;
attribute vec3 position;
uniform mat4 worldViewProjection;
varying vec3 vDir;
void main(){ vDir = position; gl_Position = worldViewProjection * vec4(position,1.0); }`,
  skyFragment: `precision highp float;
varying vec3 vDir;
uniform float time;
uniform float power;
float hash(vec3 p){ p = fract(p*0.3183099+vec3(0.1,0.2,0.3)); p *= 17.0; return fract(p.x*p.y*p.z*(p.x+p.y+p.z)); }
float h2(vec2 p){ return fract(sin(dot(p, vec2(127.1,311.7)))*43758.5453); }
float n2(vec2 p){
  vec2 i = floor(p); vec2 f = fract(p); vec2 u = f*f*(3.0-2.0*f);
  return mix(mix(h2(i), h2(i+vec2(1.0,0.0)), u.x), mix(h2(i+vec2(0.0,1.0)), h2(i+vec2(1.0,1.0)), u.x), u.y);
}
float fbm(vec2 p){
  float v = 0.0; float a = 0.5;
  for (int i = 0; i < 4; i++) { v += a*n2(p); p = p*2.03 + vec2(1.7,9.2); a *= 0.5; }
  return v;
}
void main(){
  vec3 d = normalize(vDir);
  float x = atan(d.x, d.z);
  float h = d.y;
  vec3 col = mix(vec3(0.035,0.10,0.19), vec3(0.006,0.016,0.05), smoothstep(-0.05,0.6,h));
  col += vec3(0.02,0.15,0.38) * exp(-abs(h-0.02)*9.0) * 0.7;

  float band = exp(-pow((d.y*0.8 + d.x*0.55 - 0.35)*3.2, 2.0)) * smoothstep(-0.02,0.15,h);
  float dust = fbm(vec2(x*6.0, h*14.0));
  col += vec3(0.10,0.14,0.24) * band * (0.35 + 0.65*dust) * 0.55;
  col -= vec3(0.012,0.016,0.022) * band * smoothstep(0.6,0.85,fbm(vec2(x*11.0, h*22.0) + 3.0));

  vec3 aurora = vec3(0.0);
  for (int i = 0; i < 3; i++) {
    float fi = float(i);
    float w = fbm(vec2(x*1.6 + fi*3.1 + time*0.035, fi + time*0.02))*0.22 - 0.11 + sin(x*2.0 + time*0.12 + fi)*0.05;
    float y = h - (0.16 + fi*0.09) - w;
    float curtain = smoothstep(-0.004,0.014,y) * exp(-max(y,0.0)*(5.0 + fi*2.0));
    curtain += exp(-pow(y*34.0, 2.0)) * 0.7;
    float streak = fbm(vec2(x*38.0 + w*20.0 + time*0.15, fi*7.0));
    streak = 0.3 + 1.1*streak*streak;
    vec3 c = mix(vec3(0.08,0.95,0.92), vec3(0.08,0.32,1.0), clamp(y*4.0, 0.0, 1.0));
    aurora += c * curtain * streak * (0.6 - fi*0.14);
  }
  col += aurora * power * 0.8;
  col += vec3(0.0,0.25,0.5) * aurora.g * power * 0.12;

  vec3 c = floor(d*190.0);
  float r = hash(c);
  if (r > 0.994 - band*0.007) {
    float dist = length(fract(d*190.0)-0.5);
    float tw = 0.55 + 0.45*sin(time*(1.5 + r*3.0) + r*900.0);
    vec3 tint = mix(vec3(0.72,0.84,1.0), vec3(1.0,0.95,0.86), fract(r*731.0));
    col += tint * smoothstep(0.42,0.0,dist) * tw * (1.1 + step(0.9993, r)*2.2) * (1.0 - clamp(length(aurora)*0.8, 0.0, 0.7));
  }
  col += (hash(d*917.0) - 0.5) / 255.0;
  gl_FragColor = vec4(col,1.0);
}`,
  chromeVertex: `precision highp float;
attribute vec3 position;
attribute vec2 uv;
uniform mat4 worldViewProjection;
varying vec2 vUV;
void main(){ vUV = uv; gl_Position = worldViewProjection * vec4(position,1.0); }`,
  chromeFragment: `precision highp float;
varying vec2 vUV;
uniform sampler2D textureSampler;
uniform float time;
uniform float tint;
uniform float fade;
uniform float heat;
void main(){
  vec4 t = texture2D(textureSampler, vUV);
  if (t.a < 0.04) discard;
  float sweep = pow(max(0.0, sin((vUV.x + vUV.y)*3.2 - time*1.7)), 14.0);
  float sweep2 = pow(max(0.0, sin((vUV.x - vUV.y)*2.1 + time*0.9)), 22.0);
  float ring = exp(-pow((length(vUV-0.5) - fract(time*0.28)*0.8)*16.0, 2.0));
  float edge = smoothstep(0.9, 0.2, t.a);
  vec3 col = t.rgb * tint;
  col += vec3(0.25,0.65,1.0) * sweep * 0.85 * tint;
  col += vec3(0.85,0.95,1.0) * sweep2 * 0.5 * tint;
  col += vec3(0.45,0.9,1.0) * ring * 0.45;
  col += vec3(0.0,0.12,0.4) * (1.0 - t.r) * 0.35;
  col += vec3(0.3,0.8,1.0) * edge * 0.6 * tint;
  col = mix(col, vec3(0.85,0.97,1.0) * (1.2 + t.r), heat);
  gl_FragColor = vec4(col, t.a*fade);
}`,
};

export const WGSL = {
  skyVertex: `attribute position : vec3<f32>;
uniform worldViewProjection : mat4x4<f32>;
varying vDir : vec3<f32>;
@vertex
fn main(input : VertexInputs) -> FragmentInputs {
  vertexOutputs.vDir = vertexInputs.position;
  vertexOutputs.position = uniforms.worldViewProjection * vec4<f32>(vertexInputs.position, 1.0);
}`,
  skyFragment: `varying vDir : vec3<f32>;
uniform time : f32;
uniform power : f32;
fn hash(q : vec3<f32>) -> f32 {
  var p = fract(q*0.3183099 + vec3<f32>(0.1,0.2,0.3));
  p = p*17.0;
  return fract(p.x*p.y*p.z*(p.x+p.y+p.z));
}
fn h2(p : vec2<f32>) -> f32 { return fract(sin(dot(p, vec2<f32>(127.1,311.7)))*43758.5453); }
fn n2(p : vec2<f32>) -> f32 {
  let i = floor(p);
  let f = fract(p);
  let u = f*f*(vec2<f32>(3.0) - 2.0*f);
  return mix(mix(h2(i), h2(i + vec2<f32>(1.0,0.0)), u.x), mix(h2(i + vec2<f32>(0.0,1.0)), h2(i + vec2<f32>(1.0,1.0)), u.x), u.y);
}
fn fbm(q : vec2<f32>) -> f32 {
  var p = q;
  var v = 0.0;
  var a = 0.5;
  for (var i = 0; i < 4; i++) { v += a*n2(p); p = p*2.03 + vec2<f32>(1.7,9.2); a *= 0.5; }
  return v;
}
@fragment
fn main(input : FragmentInputs) -> FragmentOutputs {
  let d = normalize(fragmentInputs.vDir);
  let x = atan2(d.x, d.z);
  let h = d.y;
  let t = uniforms.time;
  var col = mix(vec3<f32>(0.035,0.10,0.19), vec3<f32>(0.006,0.016,0.05), smoothstep(-0.05,0.6,h));
  col += vec3<f32>(0.02,0.15,0.38) * exp(-abs(h-0.02)*9.0) * 0.7;

  let bq = (d.y*0.8 + d.x*0.55 - 0.35)*3.2;
  let band = exp(-bq*bq) * smoothstep(-0.02,0.15,h);
  let dust = fbm(vec2<f32>(x*6.0, h*14.0));
  col += vec3<f32>(0.10,0.14,0.24) * band * (0.35 + 0.65*dust) * 0.55;
  col -= vec3<f32>(0.012,0.016,0.022) * band * smoothstep(0.6,0.85,fbm(vec2<f32>(x*11.0, h*22.0) + vec2<f32>(3.0)));

  var aurora = vec3<f32>(0.0);
  for (var i = 0; i < 3; i++) {
    let fi = f32(i);
    let w = fbm(vec2<f32>(x*1.6 + fi*3.1 + t*0.035, fi + t*0.02))*0.22 - 0.11 + sin(x*2.0 + t*0.12 + fi)*0.05;
    let y = h - (0.16 + fi*0.09) - w;
    let ey = y*34.0;
    let curtain = smoothstep(-0.004,0.014,y) * exp(-max(y,0.0)*(5.0 + fi*2.0)) + exp(-ey*ey) * 0.7;
    let s = fbm(vec2<f32>(x*38.0 + w*20.0 + t*0.15, fi*7.0));
    let streak = 0.3 + 1.1*s*s;
    let c = mix(vec3<f32>(0.08,0.95,0.92), vec3<f32>(0.08,0.32,1.0), clamp(y*4.0, 0.0, 1.0));
    aurora += c * curtain * streak * (0.6 - fi*0.14);
  }
  col += aurora * uniforms.power * 0.8;
  col += vec3<f32>(0.0,0.25,0.5) * aurora.g * uniforms.power * 0.12;

  let r = hash(floor(d*190.0));
  if (r > 0.994 - band*0.007) {
    let dist = length(fract(d*190.0) - vec3<f32>(0.5));
    let tw = 0.55 + 0.45*sin(t*(1.5 + r*3.0) + r*900.0);
    let tint = mix(vec3<f32>(0.72,0.84,1.0), vec3<f32>(1.0,0.95,0.86), fract(r*731.0));
    col += tint * (1.0 - smoothstep(0.0,0.42,dist)) * tw * (1.1 + step(0.9993, r)*2.2) * (1.0 - clamp(length(aurora)*0.8, 0.0, 0.7));
  }
  col += vec3<f32>((hash(d*917.0) - 0.5) / 255.0);
  fragmentOutputs.color = vec4<f32>(col, 1.0);
}`,
  chromeVertex: `attribute position : vec3<f32>;
attribute uv : vec2<f32>;
uniform worldViewProjection : mat4x4<f32>;
varying vUV : vec2<f32>;
@vertex
fn main(input : VertexInputs) -> FragmentInputs {
  vertexOutputs.vUV = vertexInputs.uv;
  vertexOutputs.position = uniforms.worldViewProjection * vec4<f32>(vertexInputs.position, 1.0);
}`,
  chromeFragment: `varying vUV : vec2<f32>;
var textureSamplerSampler : sampler;
var textureSampler : texture_2d<f32>;
uniform time : f32;
uniform tint : f32;
uniform fade : f32;
uniform heat : f32;
@fragment
fn main(input : FragmentInputs) -> FragmentOutputs {
  let uv = fragmentInputs.vUV;
  let tx = textureSample(textureSampler, textureSamplerSampler, uv);
  if (tx.a < 0.04) { discard; }
  let sweep = pow(max(0.0, sin((uv.x + uv.y)*3.2 - uniforms.time*1.7)), 14.0);
  let sweep2 = pow(max(0.0, sin((uv.x - uv.y)*2.1 + uniforms.time*0.9)), 22.0);
  let k = (length(uv - vec2<f32>(0.5)) - fract(uniforms.time*0.28)*0.8)*16.0;
  let ring = exp(-k*k);
  let edge = smoothstep(0.9, 0.2, tx.a);
  var col = tx.rgb * uniforms.tint;
  col += vec3<f32>(0.25,0.65,1.0) * sweep * 0.85 * uniforms.tint;
  col += vec3<f32>(0.85,0.95,1.0) * sweep2 * 0.5 * uniforms.tint;
  col += vec3<f32>(0.45,0.9,1.0) * ring * 0.45;
  col += vec3<f32>(0.0,0.12,0.4) * (1.0 - tx.r) * 0.35;
  col += vec3<f32>(0.3,0.8,1.0) * edge * 0.6 * uniforms.tint;
  col = mix(col, vec3<f32>(0.85,0.97,1.0) * (1.2 + tx.r), uniforms.heat);
  fragmentOutputs.color = vec4<f32>(col, tx.a*uniforms.fade);
}`,
};
