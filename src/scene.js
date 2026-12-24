// WebGL2 renderer: sky and frozen lake, morphing light particles, snow, fireworks, bloom.
import { GROUND } from "./shapes.js";

const CAMERA = `
uniform vec3 uEye, uR, uU, uF;
uniform vec2 uProj;
uniform float uShift, uTime;`;

const VERT = `#version 300 es
precision highp float;
${CAMERA}
uniform float uPx, uMirror;
out vec3 vCol;
const float G = ${GROUND.toFixed(2)};
vec4 project(vec3 p) {
  if (uMirror > .5) {
    p.y = 2. * G - p.y;
    p.x += sin(p.y * 9. + uTime * 1.4) * .035 * (G - p.y);
  }
  vec3 d = p - uEye;
  float z = dot(d, uF);
  return vec4(dot(d, uR) * uProj.x, dot(d, uU) * uProj.y + uShift * z, 0., z);
}
float pointSize(float s, float z) { return clamp(uPx * s / max(z, .1), 1., 90.); }
`;

const POINT_FRAG = `#version 300 es
precision highp float;
in vec3 vCol;
out vec4 o;
void main() {
  float d = length(gl_PointCoord - .5) * 2.;
  float a = smoothstep(1., 0., d);
  o = vec4(vCol * a * a * 1.6, 1.);
}`;

const LIGHTS = `${VERT}
in vec3 aA, aB, aCA, aCB;
in vec4 aS;
uniform float uMix, uRA, uRB, uSwirl, uGather, uWobble, uSize, uShake, uGain, uTwinkle;
uniform vec3 uCore;
vec3 ry(vec3 p, float a) { float c = cos(a), s = sin(a); return vec3(c*p.x + s*p.z, p.y, c*p.z - s*p.x); }
void main() {
  float t = clamp(uMix * 1.6 - aS.x * .6, 0., 1.);
  t = t * t * (3. - 2. * t);
  float arc = sin(t * 3.14159) * uSwirl;
  vec3 dir = normalize(sin(aS.wxy * vec3(91., 57., 73.)) + .001);
  vec3 p = mix(ry(aA, uRA), ry(aB, uRB), t);
  p = ry(p, arc * (1. + aS.y * 1.6)) + dir * arc * (.5 + aS.z * 1.3);
  p += dir.yzx * sin(uTime * (.4 + aS.z) + aS.w * 6.283) * uWobble;
  p.x += sin(uTime * 55. + aS.x * .6) * uShake;
  // Gathering: spiral into the core, each particle at its own moment
  float g = smoothstep(aS.x * .55, aS.x * .55 + .45, uGather);
  p = ry(p, g * (2. + aS.y * 3.));
  p = mix(p, uCore + dir * .25 * aS.z, g * g);
  gl_Position = project(p);
  float twinkle = 1. - uTwinkle + uTwinkle * sin(uTime * (1. + 3.5 * aS.z) + aS.w * 6.283);
  gl_PointSize = pointSize(uSize * (.7 + 1.9 * pow(aS.y, 9.)), gl_Position.w);
  vCol = mix(aCA, aCB, t) * twinkle * uGain * (1. + arc * .6) * (uMirror > .5 ? .3 : 1.);
  if (uMirror > .5 && p.y < G) vCol = vec3(0.);
}`;

const SNOW = `${VERT}
in vec4 aS;
void main() {
  float fall = .28 + aS.w * .4;
  vec3 p = vec3(aS.x * 14. - 7., 5.5 - mod(aS.y * 7.4 + uTime * fall, 7.4), aS.z * 13. - 5.);
  p.x += sin(uTime * .5 + aS.w * 40.) * .35;
  gl_Position = project(p);
  float z = gl_Position.w;
  gl_PointSize = pointSize(.02 + .03 * aS.w, z);
  vCol = vec3(.75, .85, 1.) * .42 * smoothstep(.4, 2.5, z) * smoothstep(G, G + .5, p.y);
}`;

const SPARKS = `${VERT}
in vec3 aO, aV, aC;
in vec4 aL; // birth, life, size, gravity
void main() {
  float t = uTime - aL.x;
  if (t < 0. || t > aL.y) { gl_Position = vec4(2., 2., 2., 1.); gl_PointSize = 1.; vCol = vec3(0.); return; }
  vec3 p = aO + aV * (1. - exp(-1.9 * t)) / 1.9;
  p.y -= aL.w * t * t;
  gl_Position = project(p);
  float k = 1. - t / aL.y;
  gl_PointSize = pointSize(aL.z * (.4 + .6 * k), gl_Position.w);
  float crackle = k < .45 ? .45 + .55 * sin(t * 40. + aO.x * 90. + aV.x * 60.) : 1.;
  vCol = (aC + smoothstep(.85, 1., k) * .8) * k * crackle * (uMirror > .5 ? .35 : 1.);
  if (uMirror > .5 && p.y < G) vCol = vec3(0.);
}`;

const QUAD = `#version 300 es
out vec2 uv;
void main() {
  uv = vec2((gl_VertexID << 1) & 2, gl_VertexID & 2);
  gl_Position = vec4(uv * 2. - 1., 0., 1.);
}`;

const SKY = `#version 300 es
precision highp float;
${CAMERA}
uniform float uAurora;
in vec2 uv;
out vec4 o;
float h1(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float noise(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  f = f * f * (3. - 2. * f);
  return mix(mix(h1(i), h1(i + vec2(1, 0)), f.x), mix(h1(i + vec2(0, 1)), h1(i + 1.), f.x), f.y);
}
float ridge(float x) { return .045 + .11 * noise(vec2(x * 3., 2.)) + .035 * noise(vec2(x * 11., 7.)) + .012 * noise(vec2(x * 45., 3.)); }
vec3 aurora(vec3 d) {
  vec3 sum = vec3(0.);
  for (int i = 0; i < 12; i++) {
    float fi = float(i) / 12.;
    vec2 q = d.xz / (d.y + .18) * (1. + fi * .55);
    q.x += sin(q.y * 1.1 + uTime * .09) * .5;
    float n = noise(q * vec2(1.1, .55) + vec2(uTime * .045, uTime * .02));
    float band = smoothstep(.13, 0., abs(n - .5));
    band *= .55 + .45 * noise(vec2(q.x * 9., uTime * .35));
    sum += band * mix(vec3(.06, .95, .5), vec3(.5, .16, .95), fi) * exp(-fi * 1.7);
  }
  return sum * .15 * smoothstep(.03, .3, d.y);
}
vec3 sky(vec3 d) {
  vec3 c = mix(vec3(.022, .05, .125), vec3(.004, .008, .032), smoothstep(0., .65, d.y));
  c += aurora(d) * uAurora;
  vec2 g = vec2(atan(d.x, -d.z), asin(clamp(d.y, -1., 1.))) * 62.;
  float r = h1(floor(g));
  if (r > .9) {
    vec2 off = vec2(h1(floor(g) + 7.), h1(floor(g) + 3.)) * .6 + .2;
    c += smoothstep(.13, 0., length(fract(g) - off)) * (r - .9) * 9. * (.6 + .4 * sin(uTime * 2. + r * 900.));
  }
  float a = atan(d.x, -d.z);
  float m = ridge(a);
  if (d.y < m) {
    float snowcap = smoothstep(m - .055, m, d.y) * noise(vec2(a * 70. + d.y * 60., d.y * 45. - a * 12.));
    c = vec3(.008, .016, .042) + vec3(.05, .09, .16) * snowcap * (.5 + uAurora * .5);
  }
  return c;
}
void main() {
  vec2 n = uv * 2. - 1.;
  vec3 d = normalize(uF + uR * n.x / uProj.x + uU * (n.y - uShift) / uProj.y);
  vec3 c;
  if (d.y >= 0.) c = sky(d);
  else {
    float dist = (uEye.y - (${GROUND.toFixed(2)})) / max(-d.y, .002);
    vec2 hit = uEye.xz + d.xz * dist;
    float ripple = (noise(hit * 2.5 + uTime * .1) - .5) * .06 / (1. + dist * .05);
    vec3 r = normalize(vec3(d.x + ripple, -d.y + abs(ripple), d.z));
    float crack = smoothstep(.022, 0., abs(noise(hit * .9) - .5)) * exp(-dist * .12);
    c = sky(r) * .6 + vec3(.05, .1, .17) * crack * (.25 + uAurora * .5);
    // Warm pool of light under whatever is glowing
    c += vec3(.17, .085, .03) * uAurora * exp(-dot(hit, hit) * .22);
  }
  o = vec4(c, 1.);
}`;

const BLUR = `#version 300 es
precision highp float;
uniform sampler2D uTex;
uniform vec2 uStep;
uniform float uCut;
in vec2 uv;
out vec4 o;
void main() {
  vec3 c = vec3(0.);
  float w[5] = float[](.227, .194, .121, .054, .016);
  for (int i = -4; i <= 4; i++) c += max(texture(uTex, uv + uStep * float(i)).rgb - uCut, 0.) * w[abs(i)];
  o = vec4(c, 1.);
}`;

const FINAL = `#version 300 es
precision highp float;
uniform sampler2D uTex, uGlow;
uniform float uTime;
in vec2 uv;
out vec4 o;
void main() {
  vec3 c = texture(uTex, uv).rgb + texture(uGlow, uv).rgb * .85;
  c = 1. - exp(-c * 1.5);
  c *= 1. - .5 * pow(length(uv - .5) * 1.25, 2.6);
  c += (fract(sin(dot(gl_FragCoord.xy, vec2(12.98, 78.23)) + uTime) * 43758.5) - .5) / 160.;
  o = vec4(c, 1.);
}`;

const TAN = 0.5; // tan(half vertical fov)
const MAX_SPARKS = 16000;
const FLOATS = 13;

export function createScene(canvas, count) {
  const gl = canvas.getContext("webgl2", { alpha: false, antialias: false, depth: false, powerPreference: "high-performance" });
  if (!gl) return null;
  const hdr = !!gl.getExtension("EXT_color_buffer_float") || !!gl.getExtension("EXT_color_buffer_half_float");

  const program = (vs, fs) => {
    const p = gl.createProgram();
    for (const [type, src] of [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]]) {
      const s = gl.createShader(type);
      gl.shaderSource(s, src);
      gl.compileShader(s);
      if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s));
      gl.attachShader(p, s);
    }
    gl.linkProgram(p);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p));
    const uniforms = {};
    for (let i = 0; i < gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS); i++) {
      const { name, type } = gl.getActiveUniform(p, i);
      uniforms[name] = { loc: gl.getUniformLocation(p, name), type };
    }
    return { p, uniforms };
  };
  const use = ({ p, uniforms }, values) => {
    gl.useProgram(p);
    for (const [name, { loc, type }] of Object.entries(uniforms)) {
      const v = values[name];
      if (type === gl.FLOAT) gl.uniform1f(loc, v);
      else if (type === gl.FLOAT_VEC2) gl.uniform2fv(loc, v);
      else if (type === gl.FLOAT_VEC3) gl.uniform3fv(loc, v);
      else gl.uniform1i(loc, v);
    }
  };
  const buffer = (data, usage = gl.STATIC_DRAW) => {
    const b = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, b);
    gl.bufferData(gl.ARRAY_BUFFER, data, usage);
    return b;
  };
  const attrib = (prog, name, buf, size, stride = 0, offset = 0) => {
    const loc = gl.getAttribLocation(prog.p, name);
    if (loc < 0) return;
    gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    gl.enableVertexAttribArray(loc);
    gl.vertexAttribPointer(loc, size, gl.FLOAT, false, stride * 4, offset * 4);
  };

  const pSky = program(QUAD, SKY);
  const pBlur = program(QUAD, BLUR);
  const pFinal = program(QUAD, FINAL);
  const pLights = program(LIGHTS, POINT_FRAG);
  const pSnow = program(SNOW, POINT_FRAG);
  const pSparks = program(SPARKS, POINT_FRAG);

  const random = (n) => Float32Array.from({ length: n }, Math.random);
  const seeds = buffer(random(count * 4));
  const empty = () => buffer(new Float32Array(count * 3), gl.DYNAMIC_DRAW);
  let from = { pos: empty(), col: empty() };
  let to = { pos: empty(), col: empty() };
  const snowCount = Math.round(count / 26);
  const snowSeeds = buffer(random(snowCount * 4));
  const sparkData = new Float32Array(MAX_SPARKS * FLOATS).fill(-1e6);
  const sparkBuf = buffer(sparkData, gl.DYNAMIC_DRAW);
  let sparkHead = 0;

  const emptyVao = gl.createVertexArray();
  const lightsVao = gl.createVertexArray();
  const bindLights = () => {
    gl.bindVertexArray(lightsVao);
    attrib(pLights, "aA", from.pos, 3);
    attrib(pLights, "aCA", from.col, 3);
    attrib(pLights, "aB", to.pos, 3);
    attrib(pLights, "aCB", to.col, 3);
    attrib(pLights, "aS", seeds, 4);
  };
  bindLights();
  const snowVao = gl.createVertexArray();
  gl.bindVertexArray(snowVao);
  attrib(pSnow, "aS", snowSeeds, 4);
  const sparkVao = gl.createVertexArray();
  gl.bindVertexArray(sparkVao);
  attrib(pSparks, "aO", sparkBuf, 3, FLOATS, 0);
  attrib(pSparks, "aV", sparkBuf, 3, FLOATS, 3);
  attrib(pSparks, "aC", sparkBuf, 3, FLOATS, 6);
  attrib(pSparks, "aL", sparkBuf, 4, FLOATS, 9);

  // Render targets
  let targets = [];
  const target = (w, h) => {
    const tex = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, tex);
    if (hdr) gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA16F, w, h, 0, gl.RGBA, gl.HALF_FLOAT, null);
    else gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
    for (const k of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) gl.texParameteri(gl.TEXTURE_2D, k, gl.LINEAR);
    for (const k of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D, k, gl.CLAMP_TO_EDGE);
    const fbo = gl.createFramebuffer();
    gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0);
    return { tex, fbo, w, h };
  };
  let quality = 1;
  const resize = () => {
    const dpr = Math.min(devicePixelRatio || 1, 2) * quality;
    const w = Math.max(2, Math.round(innerWidth * dpr));
    const h = Math.max(2, Math.round(innerHeight * dpr));
    canvas.width = w;
    canvas.height = h;
    for (const t of targets) {
      gl.deleteTexture(t.tex);
      gl.deleteFramebuffer(t.fbo);
    }
    const [bw, bh] = [Math.max(1, w >> 2), Math.max(1, h >> 2)];
    targets = [target(w, h), target(bw, bh), target(bw, bh)];
  };
  resize();
  addEventListener("resize", resize);

  const cam = { eye: [0, -1, 7], R: [1, 0, 0], U: [0, 1, 0], F: [0, 0, -1], proj: [1, 1], shift: 0 };
  const state = {
    time: 0, mix: 1, rotA: 0, rotB: 0, swirl: 1, gather: 0, wobble: 0.02, size: 0.03, gain: 1, shake: 0, twinkle: 0.38,
    aurora: 0.12, core: [0, 0.6, 0], halfW: 2, halfH: 2.2, dist: 8, shift: 0.14, px: 0, py: 0, targetY: 0.3,
  };

  function updateCamera(dt) {
    const aspect = innerWidth / innerHeight;
    const want = Math.max(state.halfH / (TAN * 0.72), state.halfW / (TAN * aspect * 0.94));
    state.dist += (want - state.dist) * (1 - Math.exp(-dt * 1.8));
    const eye = [state.px * 0.9, -1.05 + state.py * 0.35, state.dist];
    const d = [-eye[0], state.targetY - eye[1], -eye[2]];
    const len = Math.hypot(...d);
    const F = d.map((v) => v / len);
    const rl = Math.hypot(F[0], F[2]);
    const R = [-F[2] / rl, 0, F[0] / rl];
    const U = [R[1] * F[2] - R[2] * F[1], R[2] * F[0] - R[0] * F[2], R[0] * F[1] - R[1] * F[0]];
    Object.assign(cam, { eye, F, R, U, proj: [1 / (TAN * aspect), 1 / TAN], shift: state.shift });
  }

  const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  /** World point to CSS pixels. */
  function toScreen(p) {
    const d = p.map((v, i) => v - cam.eye[i]);
    const z = dot(d, cam.F);
    return {
      x: ((dot(d, cam.R) * cam.proj[0]) / z * 0.5 + 0.5) * innerWidth,
      y: (0.5 - ((dot(d, cam.U) * cam.proj[1]) / z + cam.shift) * 0.5) * innerHeight,
      z,
    };
  }
  /** CSS pixels to the world point at the given distance from the camera. */
  function toWorld(x, y, depth = cam.eye[2]) {
    const nx = ((x / innerWidth) * 2 - 1) / cam.proj[0];
    const ny = (1 - (y / innerHeight) * 2 - cam.shift) / cam.proj[1];
    return cam.eye.map((e, i) => e + (cam.F[i] + cam.R[i] * nx + cam.U[i] * ny) * depth);
  }

  function setShape(shape) {
    [from, to] = [to, from];
    for (const key of ["pos", "col"]) {
      gl.bindBuffer(gl.ARRAY_BUFFER, to[key]);
      gl.bufferSubData(gl.ARRAY_BUFFER, 0, shape[key]);
    }
    bindLights();
    state.mix = 0;
    state.rotA = state.rotB;
  }

  /** Each spark: [origin, velocity, colour, delay, life, size, gravity]. */
  function addSparks(list) {
    for (const [o, v, c, delay, life, size, gravity] of list) {
      const at = sparkHead * FLOATS;
      sparkData.set([...o, ...v, ...c, state.time + delay, life, size, gravity], at);
      sparkHead = (sparkHead + 1) % MAX_SPARKS;
    }
    gl.bindBuffer(gl.ARRAY_BUFFER, sparkBuf);
    gl.bufferSubData(gl.ARRAY_BUFFER, 0, sparkData);
  }

  function render(dt) {
    state.time += dt;
    updateCamera(dt);
    const [main, a, b] = targets;
    const common = {
      uEye: cam.eye, uR: cam.R, uU: cam.U, uF: cam.F, uProj: cam.proj, uShift: cam.shift, uTime: state.time,
      uPx: main.h / (2 * TAN), uAurora: state.aurora,
      uMix: state.mix, uRA: state.rotA, uRB: state.rotB, uSwirl: state.swirl, uGather: state.gather, uCore: state.core,
      uWobble: state.wobble, uSize: state.size, uShake: state.shake, uGain: state.gain, uTwinkle: state.twinkle,
    };
    const quad = (prog, dest, values) => {
      gl.bindFramebuffer(gl.FRAMEBUFFER, dest?.fbo ?? null);
      gl.viewport(0, 0, dest?.w ?? canvas.width, dest?.h ?? canvas.height);
      gl.bindVertexArray(emptyVao);
      use(prog, values);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    };
    gl.disable(gl.BLEND);
    quad(pSky, main, common);

    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE);
    for (const uMirror of [1, 0]) {
      gl.bindVertexArray(lightsVao);
      use(pLights, { ...common, uMirror });
      gl.drawArrays(gl.POINTS, 0, count);
      gl.bindVertexArray(sparkVao);
      use(pSparks, { ...common, uMirror });
      gl.drawArrays(gl.POINTS, 0, MAX_SPARKS);
    }
    gl.bindVertexArray(snowVao);
    use(pSnow, { ...common, uMirror: 0 });
    gl.drawArrays(gl.POINTS, 0, snowCount);

    gl.disable(gl.BLEND);
    gl.activeTexture(gl.TEXTURE0);
    let src = main;
    for (const [i, spread] of [1, 2.4].entries()) {
      gl.bindTexture(gl.TEXTURE_2D, src.tex);
      quad(pBlur, a, { uTex: 0, uStep: [spread / a.w, 0], uCut: i ? 0 : 0.22 });
      gl.bindTexture(gl.TEXTURE_2D, a.tex);
      quad(pBlur, b, { uTex: 0, uStep: [0, spread / a.h], uCut: 0 });
      src = b;
    }
    gl.bindTexture(gl.TEXTURE_2D, main.tex);
    gl.activeTexture(gl.TEXTURE1);
    gl.bindTexture(gl.TEXTURE_2D, b.tex);
    quad(pFinal, null, { uTex: 0, uGlow: 1, uTime: state.time % 10 });
    gl.activeTexture(gl.TEXTURE0);
  }

  return {
    state, render, setShape, addSparks, toScreen, toWorld,
    lowerQuality() {
      if (quality < 0.5) return;
      quality *= 0.75;
      resize();
    },
  };
}
