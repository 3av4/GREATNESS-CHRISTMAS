// Custom sky (aurora + silver stars) and chrome-sweep shaders, in WGSL (WebGPU) and GLSL (WebGL 2).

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
void main(){
  vec3 d = normalize(vDir);
  float x = atan(d.x, d.z);
  float h = d.y;
  vec3 col = mix(vec3(0.027,0.09,0.176), vec3(0.012,0.031,0.09), smoothstep(-0.05,0.55,h));
  col += vec3(0.0,0.12,0.35) * exp(-abs(h-0.02)*7.0) * 0.6;
  float wave = sin(x*3.0+time*0.18)*0.09 + sin(x*7.0-time*0.31)*0.05 + sin(x*17.0+time*0.22)*0.014;
  float b1 = exp(-pow((h-0.22-wave)*11.0,2.0)) + 0.5*exp(-max(h-0.22-wave,0.0)*7.0)*step(0.22+wave,h);
  float b2 = exp(-pow((h-0.38-wave*1.7)*9.0,2.0));
  float rays = 0.78 + 0.22*sin(x*31.0 + h*9.0 + sin(x*9.0+time*0.45)*5.0);
  col += vec3(0.02,0.72,0.95) * b1 * rays * 0.42 * power;
  col += vec3(0.0,0.2,1.0) * b2 * (0.6+0.4*rays) * 0.45 * power;
  vec3 c = floor(d*190.0);
  float r = hash(c);
  if (r > 0.994) {
    float dist = length(fract(d*190.0)-0.5);
    float tw = 0.65 + 0.35*sin(time*2.0 + r*900.0);
    col += vec3(0.78,0.86,0.95) * smoothstep(0.42,0.0,dist) * tw * 1.3;
  }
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
void main(){
  vec4 t = texture2D(textureSampler, vUV);
  if (t.a < 0.04) discard;
  float sweep = pow(max(0.0, sin((vUV.x + vUV.y)*3.2 - time*1.7)), 14.0);
  float ring = exp(-pow((length(vUV-0.5) - fract(time*0.28)*0.8)*16.0, 2.0));
  vec3 col = t.rgb * tint;
  col += vec3(0.25,0.65,1.0) * sweep * 0.75 * tint;
  col += vec3(0.45,0.9,1.0) * ring * 0.45;
  col += vec3(0.0,0.12,0.4) * (1.0 - t.r) * 0.35;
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
@fragment
fn main(input : FragmentInputs) -> FragmentOutputs {
  let d = normalize(fragmentInputs.vDir);
  let x = atan2(d.x, d.z);
  let h = d.y;
  let t = uniforms.time;
  var col = mix(vec3<f32>(0.027,0.09,0.176), vec3<f32>(0.012,0.031,0.09), smoothstep(-0.05,0.55,h));
  col += vec3<f32>(0.0,0.12,0.35) * exp(-abs(h-0.02)*7.0) * 0.6;
  let wave = sin(x*3.0+t*0.18)*0.09 + sin(x*7.0-t*0.31)*0.05 + sin(x*17.0+t*0.22)*0.014;
  let a = (h-0.22-wave)*11.0;
  let b1 = exp(-a*a) + 0.5*exp(-max(h-0.22-wave,0.0)*7.0)*step(0.22+wave,h);
  let q = (h-0.38-wave*1.7)*9.0;
  let b2 = exp(-q*q);
  let rays = 0.78 + 0.22*sin(x*31.0 + h*9.0 + sin(x*9.0+t*0.45)*5.0);
  col += vec3<f32>(0.02,0.72,0.95) * b1 * rays * 0.42 * uniforms.power;
  col += vec3<f32>(0.0,0.2,1.0) * b2 * (0.6+0.4*rays) * 0.45 * uniforms.power;
  let r = hash(floor(d*190.0));
  if (r > 0.994) {
    let dist = length(fract(d*190.0) - vec3<f32>(0.5));
    let tw = 0.65 + 0.35*sin(t*2.0 + r*900.0);
    col += vec3<f32>(0.78,0.86,0.95) * (1.0 - smoothstep(0.0,0.42,dist)) * tw * 1.3;
  }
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
@fragment
fn main(input : FragmentInputs) -> FragmentOutputs {
  let uv = fragmentInputs.vUV;
  let tx = textureSample(textureSampler, textureSamplerSampler, uv);
  if (tx.a < 0.04) { discard; }
  let sweep = pow(max(0.0, sin((uv.x + uv.y)*3.2 - uniforms.time*1.7)), 14.0);
  let k = (length(uv - vec2<f32>(0.5)) - fract(uniforms.time*0.28)*0.8)*16.0;
  let ring = exp(-k*k);
  var col = tx.rgb * uniforms.tint;
  col += vec3<f32>(0.25,0.65,1.0) * sweep * 0.75 * uniforms.tint;
  col += vec3<f32>(0.45,0.9,1.0) * ring * 0.45;
  col += vec3<f32>(0.0,0.12,0.4) * (1.0 - tx.r) * 0.35;
  fragmentOutputs.color = vec4<f32>(col, tx.a*uniforms.fade);
}`,
};
