'use client';

import { useEffect, useRef, useState } from 'react';
import { useReducedMotion } from 'framer-motion';
import { Geometry, Mesh, Program, Renderer } from 'ogl';
import { NOVA_BLAST, NOVA_REQUEST, STAR_WAKE, shockPage, starState, type BlastDetail } from '@/lib/star';
import { boom, hold } from '@/lib/sound';

/*
 * The page's single fixed backdrop: the star of the Skills system, seen from
 * home. Two draw calls (ogl, so phones never download three.js):
 *
 *   body       one quad around the star — photosphere, prominences, corona. Same
 *              pattern and palette as SUN_FRAGMENT in bodyLayer.ts.
 *   particles  each particle has two homes: a place in the star's shell or ring,
 *              and a place in a parallax starfield. `uForm` moves it between them.
 *
 * Any element with `data-star-anchor` is a place where the star is formed: it is
 * drawn at the element's centre, sized to its box, and scrolls with the page.
 * Between anchors only the starfield is left, and frames are drawn only when
 * something moves, so the GPU is idle while the visitor reads.
 *
 * Two more things happen here, both steered from lib/star.ts:
 *   nova    hold the star and it charges, blows (a shock front crosses the whole
 *           page), and its particles write the site's logo before falling back.
 *   flight  the starfield becomes a tunnel flown through by scrolling, and fast
 *           scrolling anywhere draws the stars out into streaks.
 */

const MAX_BODY_PIXELS = 900 * 900;
const PARTICLES_DESKTOP = 9000;
const PARTICLES_MOBILE = 3200;
const STREAKS_DESKTOP = 700;
const STREAKS_MOBILE = 240;
/** What the particles spell after a nova. */
const WORD = '<CL />';
/** Seconds of holding until the star blows. */
const CHARGE_TIME = 1.15;
/** The nova, in seconds after the blast. */
const NOVA = { scatter: 0.75, gathered: 1.9, leave: 4.3, end: 6 };
/** The body quad reaches this many star radii from the centre. */
const BODY_EXTENT = 3.3;

const NOISE = /* glsl */ `
  float hash(vec3 p) {
    p = fract(p * vec3(0.1031, 0.1030, 0.0973));
    p += dot(p, p.yxz + 33.33);
    return fract((p.x + p.y) * p.z);
  }
  float vnoise(vec3 p) {
    vec3 i = floor(p), f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    return mix(
      mix(mix(hash(i), hash(i + vec3(1,0,0)), f.x), mix(hash(i + vec3(0,1,0)), hash(i + vec3(1,1,0)), f.x), f.y),
      mix(mix(hash(i + vec3(0,0,1)), hash(i + vec3(1,0,1)), f.x), mix(hash(i + vec3(0,1,1)), hash(i + vec3(1,1,1)), f.x), f.y),
      f.z);
  }
  float fbm(vec3 p) {
    return vnoise(p) * 0.55 + vnoise(p * 2.03 + 11.0) * 0.29 + vnoise(p * 4.1 + 23.0) * 0.16;
  }
`;

const BODY_VERTEX = /* glsl */ `
  attribute vec2 position;
  uniform vec2 uRes;
  uniform vec3 uStar; // centre x, y (CSS px from top-left), radius
  varying vec2 vP;
  void main() {
    vP = position * ${BODY_EXTENT.toFixed(1)};
    vec2 px = uStar.xy + vec2(vP.x, -vP.y) * uStar.z;
    gl_Position = vec4(px.x / uRes.x * 2.0 - 1.0, 1.0 - px.y / uRes.y * 2.0, 0.0, 1.0);
  }
`;

const BODY_FRAGMENT = /* glsl */ `
  precision highp float;
  uniform float uTime;
  uniform float uForm;
  uniform float uBody;   // how whole the body is (0 after a blast)
  uniform float uCharge;
  uniform vec3 uStar;
  uniform vec2 uTilt;
  varying vec2 vP;
  ${NOISE}
  void main() {
    float d = length(vP);
    if (d > ${BODY_EXTENT.toFixed(1)}) discard;
    float aa = 1.5 / uStar.z;
    float core = 1.0 - smoothstep(1.0 - aa, 1.0 + aa, d);
    vec3 rgb = vec3(0.0);

    if (d < 1.03) {
      float limb = sqrt(max(1.0 - d * d, 0.0));
      vec3 sp = vec3(vP, limb);
      float a = uTime * 0.06 + uTilt.x, b = uTilt.y;
      sp = vec3(sp.x, sp.y * cos(b) - sp.z * sin(b), sp.y * sin(b) + sp.z * cos(b));
      sp = vec3(sp.x * cos(a) - sp.z * sin(a), sp.y, sp.x * sin(a) + sp.z * cos(a));
      float cells = fbm(sp * 4.2 + vec3(0.0, uTime * 0.05, 0.0));
      float granule = 1.0 - abs(2.0 * vnoise(sp * 21.0 + cells * 2.2 + uTime * 0.1) - 1.0);
      float fine = 1.0 - abs(2.0 * vnoise(sp * 52.0 + uTime * 0.16) - 1.0);
      float belt = 1.0 - smoothstep(0.3, 0.75, abs(sp.y));
      float spotN = vnoise(sp * 4.6 + vec3(7.1, 1.3, 4.2));
      float penumbra = smoothstep(0.66, 0.76, spotN) * belt;
      float umbra = smoothstep(0.76, 0.84, spotN) * belt;
      // Darker towards the limb than the Skills star: this one is seen close up.
      vec3 col = mix(vec3(0.0, 0.20, 0.14), vec3(0.40, 1.0, 0.74), pow(limb, 1.1) * (0.3 + 1.05 * cells));
      col += vec3(0.5, 0.42, 0.44) * pow(smoothstep(0.45, 0.95, cells * (0.55 + 0.6 * granule)), 2.0) * limb * limb * 1.3;
      float light = (0.62 + 0.5 * granule) * (0.86 + 0.2 * fine);
      light *= 1.0 - 0.45 * penumbra - 0.45 * umbra;
      rgb = col * light * core;
    }

    float o = max(d - 1.0, 0.0);
    vec2 dir = vP / max(d, 1e-4);
    if (d > 0.97 && d < 1.7) {
      // Prominences: thin filaments combed outwards, only where the limb is active.
      float activity = smoothstep(0.46, 0.74, fbm(vec3(dir * 2.1, uTime * 0.07)));
      float bend = vnoise(vec3(dir * 3.0, o * 3.0 - uTime * 0.12)) - 0.5;
      vec2 bent = normalize(dir + vec2(-dir.y, dir.x) * bend * o * 2.4);
      float strand = vnoise(vec3(bent * 17.0, o * 3.2 - uTime * 0.35));
      strand = pow(1.0 - abs(2.0 * strand - 1.0), 3.0);
      float height = exp(-o * mix(26.0, 6.5, activity));
      rgb += vec3(0.24, 1.0, 0.62) * height * (0.18 + 0.95 * strand) * activity * (1.0 - core);
      rgb += vec3(0.55, 1.0, 0.8) * exp(-o * 55.0) * 0.5 * (1.0 - core);
    }
    float rays = vnoise(vec3(dir * 2.4, uTime * 0.12));
    float streamers = vnoise(vec3(dir * 7.0, uTime * 0.07 + 5.0));
    float corona = exp(-o * 6.0) * 0.5 + exp(-o * 1.7) * 0.42 * (0.4 + 0.6 * rays) * (0.5 + 0.9 * streamers) + exp(-o * 0.7) * 0.07;
    corona *= (1.0 - core) * (1.0 - smoothstep(1.9, 3.3, d));
    rgb += mix(vec3(0.08, 0.72, 0.48), vec3(0.62, 1.0, 0.84), exp(-o * 5.0)) * corona;

    float whole = min(uForm, uBody);
    // Charging: white heat wells up from the middle and the corona flares.
    rgb *= 1.0 + 0.9 * uCharge;
    rgb += vec3(0.75, 1.0, 0.9) * uCharge * uCharge * (core * (1.1 - 0.7 * d) + exp(-o * 3.0) * 0.5 * (1.0 - core));
    // Coming apart: the surface burns through from the thin places first, with a
    // bright edge, while the particles leave.
    float burn = fbm(vec3(vP * 2.6, 4.0)) * 0.8 + 0.1;
    float keep = smoothstep(burn - 0.02, burn + 0.1, whole * 1.15);
    float edge = keep * (1.0 - smoothstep(burn + 0.1, burn + 0.24, whole * 1.15));
    float glow = whole * whole; // the light around it simply dims
    rgb = rgb * mix(glow, keep * smoothstep(0.0, 0.5, whole), core) + vec3(0.3, 1.0, 0.68) * edge * core * 0.6;
    // Half a level of dither: 8-bit banding shows in a wide dark glow.
    rgb += (hash(vec3(gl_FragCoord.xy, 1.0)) - 0.5) / 255.0;
    gl_FragColor = vec4(max(rgb, 0.0), core * keep);
  }
`;

const FIELD_HOME = /* glsl */ `
  uniform float uFlight;
  uniform float uFlightZ;
  // A star's place on screen (CSS px) and its nearness 0..1. \`lag\` looks a
  // little into its past: streaks run from lag 0 to lag > 0.
  vec3 fieldHome(vec3 field, float lag) {
    float depth = field.z;
    vec2 flat2 = vec2(field.x, fract(field.y - uScroll * (0.04 + 0.22 * depth * depth))) * (uRes + 40.0) - 20.0;
    flat2.y += lag * (0.15 + depth * depth) * uRes.y;
    // In the tunnel, z runs from 1 (far) to 0 (at the visitor).
    float z = fract(field.z * 7.31 - uFlightZ) * 0.98 + 0.02;
    vec2 ray = (field.xy - 0.5) * 2.0;
    ray += normalize(ray + 0.001) * 0.16; // keep the axis clear
    float zl = z + abs(lag) * 0.9;
    vec2 tunnel = uRes * 0.5 + ray * max(uRes.x, uRes.y) * 0.24 / zl;
    return vec3(mix(flat2, tunnel, uFlight), mix(depth, (1.0 - z) * smoothstep(0.0, 0.12, z), uFlight));
  }
`;

const POINT_VERTEX = /* glsl */ `
  attribute vec3 position; // unit direction (shell) or angle / radius / height (ring)
  attribute vec4 seed;     // 0..1 randoms
  attribute vec3 field;    // starfield home: x, y in 0..1, depth 0..1
  attribute float ring;
  attribute vec2 glyph;    // place in the word, in half-widths
  uniform vec2 uRes;
  uniform vec3 uStar;
  uniform float uTime;
  uniform float uForm;
  uniform float uScroll;
  uniform float uDpr;
  uniform vec2 uTilt;
  uniform float uClear;   // CSS px: the ring thins out left of this line (the hero's text)
  uniform float uCharge;
  uniform float uBlast;   // how far the blast has thrown them, in star radii
  uniform float uWord;    // 0 star, 1 word
  uniform vec3 uWordAt;   // centre x, y, half-width
  uniform vec3 uPointer; // x, y (CSS px), strength
  varying float vAlpha;
  varying float vHeat;
  ${FIELD_HOME}

  vec3 turnX(vec3 p, float a) { return vec3(p.x, p.y * cos(a) - p.z * sin(a), p.y * sin(a) + p.z * cos(a)); }
  vec3 turnY(vec3 p, float a) { return vec3(p.x * cos(a) + p.z * sin(a), p.y, p.z * cos(a) - p.x * sin(a)); }
  vec3 turnZ(vec3 p, float a) { return vec3(p.x * cos(a) - p.y * sin(a), p.x * sin(a) + p.y * cos(a), p.z); }

  void main() {
    vec3 p;
    if (ring > 0.5) {
      // Kepler-ish: inner grains lap the outer ones.
      float a = position.x + uTime * 0.42 / pow(position.y, 1.5);
      p = vec3(cos(a) * position.y, position.z, sin(a) * position.y);
      p = turnZ(turnX(p, 0.36 + uTilt.y * 0.5), -0.34 + uTilt.x * 0.25);
    } else {
      // Grains rise off the surface, fade, and start again.
      float life = fract(seed.x + uTime * (0.03 + 0.05 * seed.y));
      float h = 1.0 + life * life * (0.25 + 1.1 * seed.z * seed.z);
      p = turnY(position, uTime * 0.12 + life * 0.6 + uTilt.x) * h;
      p = turnX(p, uTilt.y);
    }
    float persp = 5.0 / (5.0 - p.z);
    vec2 star = uStar.xy + vec2(p.x, -p.y) * uStar.z * persp;
    float hidden = p.z < 0.0 ? 1.0 - smoothstep(0.96, 1.02, length(p.xy)) : 0.0;

    // Charging pulls everything in, trembling. The blast throws it out.
    vec2 out2 = star - uStar.xy;
    out2 *= 1.0 - uCharge * (ring > 0.5 ? 0.42 : 0.12);
    out2 += (vec2(seed.y, seed.z) - 0.5) * uCharge * uCharge * uStar.z * 0.09 * sin(uTime * 60.0 + seed.x * 40.0);
    out2 += normalize(out2 + (seed.zw - 0.5) * uStar.z * 0.8) * uBlast * uStar.z * (0.6 + 3.6 * seed.z * seed.y + 1.2 * seed.w);
    star = uStar.xy + out2;
    float w = smoothstep(seed.w * 0.4, seed.w * 0.4 + 0.6, uWord);
    vec2 written = uWordAt.xy + glyph * uWordAt.z;
    written += vec2(sin(uTime * 1.7 + seed.x * 40.0), cos(uTime * 1.3 + seed.y * 40.0)) * uWordAt.z * 0.006;
    star = mix(star, written, w);
    hidden *= (1.0 - w) * (1.0 - min(uBlast, 1.0));

    // Starfield: near stars slide further than far ones as the page scrolls.
    vec3 place = fieldHome(field, 0.0);
    float depth = place.z;
    vec2 home = place.xy + uTilt * vec2(-14.0, 14.0) * depth;

    // Everyone leaves at a slightly different moment, on a curved path.
    float f = smoothstep(seed.w * 0.45, seed.w * 0.45 + 0.55, uForm);
    vec2 away = star - uStar.xy;
    vec2 swirl = vec2(-away.y, away.x) * 0.9 + away * 0.8;
    vec2 px = mix(home, star, f) + swirl * f * (1.0 - f) * 2.0;

    vec2 gap = px - uPointer.xy;
    float reach = max(90.0, uStar.z * 0.55);
    float push = exp(-dot(gap, gap) / (reach * reach)) * uPointer.z * f * (1.0 - 0.8 * w); // the word stays legible
    px += normalize(gap + 0.001) * push * reach * 0.42;

    float lifeFade = ring > 0.5 ? 0.45 + 0.55 * seed.x : sin(3.1416 * fract(seed.x + uTime * (0.03 + 0.05 * seed.y)));
    float starAlpha = lifeFade * (1.0 - hidden) * (0.35 + 0.35 * persp);
    starAlpha = mix(starAlpha, 0.5 + 0.4 * seed.x, max(w, min(uBlast, 1.0) * 0.6));
    starAlpha *= mix(mix(0.12, 1.0, max(w, min(uBlast, 1.0))), 1.0, smoothstep(uClear - 160.0, uClear + 80.0, px.x));
    // Only one particle in fourteen stays lit out in the field.
    float fieldAlpha = step(seed.y, mix(0.07, 0.4, uFlight)) * (0.18 + (0.6 + 0.6 * uFlight) * depth * depth);
    vAlpha = mix(fieldAlpha, starAlpha, f) + push * 0.5;
    vHeat = mix(0.75 * seed.z, 0.25 + 0.6 * seed.x, f);
    persp = mix(persp, 1.0, w);
    vHeat = mix(vHeat, 1.0, uCharge * 0.8 * f);
    float size = mix(0.9 + (1.5 + 1.8 * uFlight) * depth * depth, (0.9 + 1.5 * seed.z * seed.z) * persp, f);
    gl_PointSize = max(1.0, (size + push * 1.5) * uDpr * 1.5);
    gl_Position = vec4(px.x / uRes.x * 2.0 - 1.0, 1.0 - px.y / uRes.y * 2.0, 0.0, 1.0);
  }
`;

const POINT_FRAGMENT = /* glsl */ `
  precision highp float;
  varying float vAlpha;
  varying float vHeat;
  void main() {
    float d = length(gl_PointCoord - 0.5) * 2.0;
    float a = (1.0 - smoothstep(0.25, 1.0, d)) * vAlpha;
    vec3 col = mix(vec3(0.12, 0.78, 0.52), vec3(0.86, 1.0, 0.94), vHeat);
    gl_FragColor = vec4(col * a, 0.0);
  }
`;

const STREAK_VERTEX = /* glsl */ `
  attribute vec3 position; // starfield home, as in POINT_VERTEX
  attribute float tail;    // 0 at the star, 1 at the end of its streak
  uniform vec2 uRes;
  uniform float uScroll;
  uniform float uWarp;     // scroll speed, signed
  varying float vAlpha;
  ${FIELD_HOME}
  void main() {
    vec3 p = fieldHome(position, tail * uWarp);
    vAlpha = (1.0 - tail) * smoothstep(0.0, 0.12, abs(uWarp)) * (0.12 + 0.75 * p.z * p.z);
    gl_Position = vec4(p.x / uRes.x * 2.0 - 1.0, 1.0 - p.y / uRes.y * 2.0, 0.0, 1.0);
  }
`;

const STREAK_FRAGMENT = /* glsl */ `
  precision highp float;
  varying float vAlpha;
  void main() {
    gl_FragColor = vec4(vec3(0.5, 1.0, 0.8) * vAlpha, 0.0);
  }
`;

const WAVE_FRAGMENT = /* glsl */ `
  precision highp float;
  uniform vec3 uWave; // centre x, y (CSS px), radius
  uniform float uWaveFade;
  uniform vec2 uRes;
  varying vec2 vPx;
  void main() {
    float d = distance(vPx, uWave.xy) - uWave.z;
    // A hard front with a long wake behind it.
    float front = exp(-abs(d) / 5.0) + (d < 0.0 ? exp(d / 110.0) * 0.3 : 0.0);
    float flash = exp(-uWave.z / 260.0) * exp(-distance(vPx, uWave.xy) / 480.0);
    vec3 rgb = vec3(0.35, 1.0, 0.7) * front * uWaveFade + vec3(0.8, 1.0, 0.92) * flash;
    gl_FragColor = vec4(rgb, 0.0);
  }
`;

const WAVE_VERTEX = /* glsl */ `
  attribute vec2 position;
  uniform vec2 uRes;
  varying vec2 vPx;
  void main() {
    vPx = vec2(position.x + 1.0, 1.0 - position.y) * 0.5 * uRes;
    gl_Position = vec4(position, 0.0, 1.0);
  }
`;

/** Random points inside the letters of WORD; x spans -1..1. */
function sampleWord(count: number, rand: () => number) {
  const out = new Float32Array(count * 2);
  const canvas = document.createElement('canvas');
  const w = (canvas.width = 480);
  const h = (canvas.height = 150);
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) return out;
  ctx.font = `700 ${w / WORD.length / 0.62}px ${getComputedStyle(document.documentElement).getPropertyValue('--font-display') || 'monospace'}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(WORD, w / 2, h / 2, w);
  const pixels = ctx.getImageData(0, 0, w, h).data;
  const inside: number[] = [];
  for (let i = 0; i < w * h; i++) if (pixels[i * 4 + 3] > 128) inside.push(i);
  if (inside.length === 0) return out;
  for (let i = 0; i < count; i++) {
    const at = inside[Math.floor(rand() * inside.length)];
    out[i * 2] = (((at % w) + rand()) / w) * 2 - 1;
    out[i * 2 + 1] = ((Math.floor(at / w) + rand() - h / 2) / w) * 2;
  }
  return out;
}

/** Small seeded generator, so every visit draws the same star. */
function rng(seed: number) {
  let s = seed;
  return () => {
    s = (s + 0x6d2b79f5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function buildParticles(count: number) {
  const rand = rng(75);
  const position = new Float32Array(count * 3);
  const seed = new Float32Array(count * 4);
  const field = new Float32Array(count * 3);
  const ring = new Float32Array(count);
  for (let i = 0; i < count; i++) {
    const inRing = i % 5 < 3;
    ring[i] = inRing ? 1 : 0;
    if (inRing) {
      // Two bands with a gap between them.
      const outer = rand() < 0.42;
      position[i * 3] = rand() * Math.PI * 2;
      position[i * 3 + 1] = outer ? 2.12 + rand() * 0.34 : 1.5 + Math.sqrt(rand()) * 0.48;
      position[i * 3 + 2] = (rand() - 0.5) * 0.035;
    } else {
      const z = rand() * 2 - 1;
      const a = rand() * Math.PI * 2;
      const r = Math.sqrt(1 - z * z);
      position[i * 3] = r * Math.cos(a);
      position[i * 3 + 1] = z;
      position[i * 3 + 2] = r * Math.sin(a);
    }
    for (let k = 0; k < 4; k++) seed[i * 4 + k] = rand();
    for (let k = 0; k < 3; k++) field[i * 3 + k] = rand();
  }
  return { position, seed, field, ring, glyph: sampleWord(count, rand) };
}

const clamp01 = (v: number) => Math.min(1, Math.max(0, v));
const smooth = (a: number, b: number, v: number) => {
  const t = clamp01((v - a) / (b - a));
  return t * t * (3 - 2 * t);
};

export default function StarBackdrop() {
  const hostRef = useRef<HTMLDivElement>(null);
  const reduced = useReducedMotion();
  // Bumped after a restored WebGL context: rebuild everything from scratch.
  const [generation, setGeneration] = useState(0);

  useEffect(() => {
    const host = hostRef.current;
    if (!host) return;

    const phone = window.matchMedia('(max-width: 767px)').matches;
    let renderer: Renderer;
    try {
      renderer = new Renderer({ dpr: 1, alpha: true, antialias: false, premultipliedAlpha: true });
      if (!renderer.gl) return;
    } catch {
      return; // No WebGL: the page keeps its plain dark background.
    }
    const gl = renderer.gl;
    const canvas = gl.canvas as HTMLCanvasElement;
    Object.assign(canvas.style, { position: 'absolute', inset: '0', width: '100%', height: '100%' });
    host.appendChild(canvas);

    const uniforms = {
      uTime: { value: 8 },
      uForm: { value: 0 },
      uBody: { value: 1 },
      uCharge: { value: 0 },
      uBlast: { value: 0 },
      uWord: { value: 0 },
      uWordAt: { value: [0, 0, 1] },
      uWave: { value: [0, 0, 0] },
      uWaveFade: { value: 0 },
      uFlight: { value: 0 },
      uFlightZ: { value: 0 },
      uWarp: { value: 0 },
      uScroll: { value: 0 },
      uDpr: { value: 1 },
      uRes: { value: [1, 1] },
      uStar: { value: [0, 0, 1] },
      uTilt: { value: [0, 0] },
      uClear: { value: -9999 },
      uPointer: { value: [-9999, -9999, 0] },
    };
    const makeProgram = (vertex: string, fragment: string) => {
      const program = new Program(gl, {
        vertex, fragment, uniforms, transparent: true, depthTest: false, depthWrite: false, cullFace: false,
      });
      program.setBlendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
      return program;
    };
    const body = new Mesh(gl, {
      geometry: new Geometry(gl, {
        position: { size: 2, data: new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]) },
      }),
      program: makeProgram(BODY_VERTEX, BODY_FRAGMENT),
      mode: gl.TRIANGLE_STRIP,
      frustumCulled: false,
    });
    const data = buildParticles(phone ? PARTICLES_MOBILE : PARTICLES_DESKTOP);
    const points = new Mesh(gl, {
      geometry: new Geometry(gl, {
        position: { size: 3, data: data.position },
        seed: { size: 4, data: data.seed },
        field: { size: 3, data: data.field },
        ring: { size: 1, data: data.ring },
        glyph: { size: 2, data: data.glyph },
      }),
      program: makeProgram(POINT_VERTEX, POINT_FRAGMENT),
      mode: gl.POINTS,
      frustumCulled: false,
    });

    const streakCount = phone ? STREAKS_MOBILE : STREAKS_DESKTOP;
    const streakAt = new Float32Array(streakCount * 6);
    const streakTail = new Float32Array(streakCount * 2);
    const rand = rng(11);
    for (let i = 0; i < streakCount; i++) {
      const at = [rand(), rand(), rand()];
      streakAt.set(at, i * 6);
      streakAt.set(at, i * 6 + 3);
      streakTail[i * 2 + 1] = 1;
    }
    const streaks = new Mesh(gl, {
      geometry: new Geometry(gl, {
        position: { size: 3, data: streakAt },
        tail: { size: 1, data: streakTail },
      }),
      program: makeProgram(STREAK_VERTEX, STREAK_FRAGMENT),
      mode: gl.LINES,
      frustumCulled: false,
    });
    const wave = new Mesh(gl, {
      geometry: new Geometry(gl, {
        position: { size: 2, data: new Float32Array([-1, -1, 3, -1, -1, 3]) },
      }),
      program: makeProgram(WAVE_VERTEX, WAVE_FRAGMENT),
      frustumCulled: false,
    });

    let width = 1;
    let height = 1;
    let quality = 1;
    let raf = 0;
    let last = 0;
    let form = 0;
    let intro = reduced ? 1 : 0;
    let scroll = window.scrollY;
    let lastScroll = scroll;
    let charge = 0;
    let askedUntil = 0;
    let nova = -1; // seconds since the blast, -1 when there is none
    let flight = 0;
    let flightZ = starState.flightZ;
    let warp = 0;
    let anchor: HTMLElement | null = null;
    const tilt = [0, 0];
    const pointer = { x: -9999, y: -9999, nx: 0, ny: 0, strength: 0, target: 0 };
    let slowFrames = 0;
    let sampled = 0;

    const resize = () => {
      width = host.clientWidth || 1;
      height = host.clientHeight || 1;
      const device = Math.min(window.devicePixelRatio || 1, phone ? 2 : 1.5);
      renderer.dpr = device * quality;
      renderer.setSize(width, height);
      Object.assign(canvas.style, { width: '100%', height: '100%' });
      uniforms.uRes.value = [width, height];
      uniforms.uDpr.value = renderer.dpr;
      wake();
    };

    /** The anchor nearest to the middle of the screen, and how formed the star is there. */
    const readAnchor = () => {
      let best = 0;
      anchor = null;
      const wide = window.innerWidth >= 1024; // the lg: breakpoint, scrollbar included
      for (const el of document.querySelectorAll<HTMLElement>('[data-star-anchor]')) {
        const r = el.getBoundingClientRect();
        if (r.width === 0 || r.bottom < -height || r.top > height * 2) continue;
        const y = r.top + r.height / 2;
        // "home" is formed at the top of the page and comes apart on the way
        // down; any other anchor gathers the star as it rises into view.
        const f = el.dataset.starAnchor === 'home'
          ? // Beside the text there is time to watch it go; below the text (narrow
            // screens) it must be gone before the next section slides over it.
            1 - (wide ? smooth(0.06, 0.8, window.scrollY / height) : smooth(0.02, 0.32, window.scrollY / height))
          : 1 - smooth(0.45, 1.1, y / height);
        if (f < best || f === 0) continue;
        best = f;
        anchor = el;
        uniforms.uClear.value = wide && el.dataset.starAnchor === 'home' ? Math.max(r.left - r.width * 0.34, width * 0.58) : -9999;
        uniforms.uStar.value = [r.left + r.width / 2, y, Math.min(r.width, r.height) / 2];
      }
      return reduced && best > 0 ? 1 : best;
    };

    const blast = () => {
      if (reduced || nova >= 0 || form < 0.5) return;
      nova = 0;
      starState.holding = false;
      const [x, y] = uniforms.uStar.value;
      const detail: BlastDetail = { x, y, speed: Math.max(width, height) * 0.95 };
      window.dispatchEvent(new CustomEvent(NOVA_BLAST, { detail }));
      shockPage(detail);
      hold('charge', 0);
      boom();
      wake();
    };

    // Asked for from the console: the star may still be scrolling into view.
    const onRequest = () => {
      askedUntil = performance.now() + 5000;
      wake();
    };

    const frame = (now: number) => {
      raf = 0;
      const dtMs = last ? now - last : 16;
      last = now;
      const dt = Math.min(dtMs, 50) / 1000;
      const ease = reduced ? 1 : 1 - Math.exp(-dt * 7);

      const target = readAnchor();
      form += (target - form) * ease;
      if (Math.abs(target - form) < 0.002) form = target;
      scroll += (window.scrollY - scroll) * ease;
      if (Math.abs(window.scrollY - scroll) < 0.3) scroll = window.scrollY;
      if (intro < 1) intro = Math.min(1, intro + dt / 1.9);
      if (!reduced) uniforms.uTime.value += dt;
      const dx = pointer.nx * 0.35 - tilt[0];
      const dy = pointer.ny * 0.25 - tilt[1];
      tilt[0] += dx * ease * 0.5;
      tilt[1] += dy * ease * 0.5;
      pointer.strength += (pointer.target - pointer.strength) * ease;

      // Hold to charge; let go too early and it calms down.
      const chargeStep = starState.holding && nova < 0 && form > 0.5 ? dt / CHARGE_TIME : -dt * 2.2;
      charge = clamp01(charge + chargeStep);
      if (now < askedUntil && form > 0.92) {
        askedUntil = 0;
        blast();
      }
      if (nova < 0) hold('charge', charge);
      if (charge >= 1) blast();
      if (nova >= 0) {
        charge = Math.max(0, charge - dt * 9);
        nova += dt;
        if (nova > NOVA.end) nova = -1;
      }
      anchor?.style.setProperty('--charge', charge.toFixed(3));
      const t = nova;
      const on = t >= 0;
      uniforms.uCharge.value = charge;
      uniforms.uBlast.value = on ? (1 - Math.pow(1 - clamp01(t / NOVA.scatter), 3)) * (1 - smooth(NOVA.scatter, NOVA.gathered, t)) : 0;
      uniforms.uWord.value = on ? smooth(NOVA.scatter * 0.8, NOVA.gathered, t) * (1 - smooth(NOVA.leave, NOVA.end - 0.3, t)) : 0;
      uniforms.uBody.value = on ? smooth(NOVA.leave + 0.3, NOVA.end, t) : 1;
      const [sx, sy, sr] = uniforms.uStar.value;
      const wordWidth = Math.min(sr * 1.25, width * 0.42);
      uniforms.uWordAt.value = [sx, Math.min(sy, height - wordWidth * 0.3 - 16), wordWidth];
      uniforms.uWave.value = [sx, sy, sr * 0.6 + Math.max(0, t) * Math.max(width, height) * 0.95];
      uniforms.uWaveFade.value = on ? 1 - smooth(0.5, 1.5, t) : 0;

      flight += (starState.flight - flight) * ease * 0.6;
      if (Math.abs(starState.flight - flight) < 0.003) flight = starState.flight;
      const flown = (starState.flightZ - flightZ) * ease;
      flightZ += flown;
      uniforms.uFlight.value = flight;
      uniforms.uFlightZ.value = flightZ;
      // Streak length: how fast the sky is moving right now.
      const speed = flight > 0.5 ? (flown / dt) * 0.16 : ((scroll - lastScroll) / height / dt) * 0.02;
      lastScroll = scroll;
      warp += (Math.max(-0.5, Math.min(0.5, speed)) - warp) * Math.min(1, ease * 1.6);
      if (reduced || Math.abs(warp) < 0.0015) warp = 0;
      uniforms.uWarp.value = warp;

      const shown = form * (1 - Math.pow(1 - intro, 3));
      uniforms.uForm.value = shown;
      uniforms.uScroll.value = reduced ? 0 : scroll / height;
      uniforms.uTilt.value = tilt;
      uniforms.uPointer.value = [pointer.x, pointer.y, pointer.strength];

      gl.clearColor(0, 0, 0, 0);
      gl.clear(gl.COLOR_BUFFER_BIT);
      renderer.autoClear = false;
      if (warp !== 0) renderer.render({ scene: streaks });
      if (shown > 0.01 && uniforms.uBody.value > 0) renderer.render({ scene: body });
      renderer.render({ scene: points });
      if (on && t < 1.6) renderer.render({ scene: wave });

      // One-way fallback for slow GPUs: drop the resolution, twice at most.
      if (shown > 0.9 && dtMs < 200 && quality > 0.5) {
        sampled++;
        if (dtMs > 24) slowFrames++;
        if (sampled === 60) {
          const slow = slowFrames > 30;
          sampled = 0;
          slowFrames = 0;
          if (slow) {
            quality *= 0.7;
            resize();
          }
        }
      }

      const moving =
        !reduced &&
        (form > 0 || target > 0 || charge > 0 || nova >= 0 || warp !== 0 ||
          flight !== starState.flight || Math.abs(starState.flightZ - flightZ) > 0.0005 || scroll !== window.scrollY || Math.abs(dx) + Math.abs(dy) > 0.004);
      if (moving) wake();
      else last = 0;
    };

    function wake() {
      if (raf === 0 && document.visibilityState === 'visible') raf = requestAnimationFrame(frame);
    }

    const onPointer = (event: PointerEvent) => {
      if (event.pointerType !== 'mouse' || reduced) return;
      pointer.x = event.clientX;
      pointer.y = event.clientY;
      pointer.nx = (event.clientX / width) * 2 - 1;
      pointer.ny = (event.clientY / height) * 2 - 1;
      pointer.target = 1;
      wake();
    };
    const onLeave = () => {
      pointer.target = 0;
    };
    const onVisibility = () => {
      last = 0;
      if (document.visibilityState === 'visible') wake();
      else if (raf > 0) {
        cancelAnimationFrame(raf);
        raf = 0;
      }
    };
    const onLost = (event: Event) => {
      event.preventDefault();
      if (raf) cancelAnimationFrame(raf);
      raf = -1; // blocks wake() until the context is back
    };
    const onRestored = () => setGeneration((g) => g + 1);

    // The largest star sets the cost of the body quad; keep it inside a budget.
    quality = Math.min(1, Math.sqrt(MAX_BODY_PIXELS / Math.max(1, host.clientWidth * host.clientHeight)) * 1.25);
    resize();
    const ro = new ResizeObserver(resize);
    ro.observe(host);
    window.addEventListener('scroll', wake, { passive: true });
    window.addEventListener(STAR_WAKE, wake);
    window.addEventListener(NOVA_REQUEST, onRequest);
    window.addEventListener('pointermove', onPointer, { passive: true });
    document.documentElement.addEventListener('pointerleave', onLeave);
    document.addEventListener('visibilitychange', onVisibility);
    canvas.addEventListener('webglcontextlost', onLost);
    canvas.addEventListener('webglcontextrestored', onRestored);

    return () => {
      if (raf > 0) cancelAnimationFrame(raf);
      ro.disconnect();
      window.removeEventListener('scroll', wake);
      window.removeEventListener(STAR_WAKE, wake);
      window.removeEventListener(NOVA_REQUEST, onRequest);
      window.removeEventListener('pointermove', onPointer);
      document.documentElement.removeEventListener('pointerleave', onLeave);
      document.removeEventListener('visibilitychange', onVisibility);
      canvas.removeEventListener('webglcontextlost', onLost);
      canvas.removeEventListener('webglcontextrestored', onRestored);
      canvas.remove();
      gl.getExtension('WEBGL_lose_context')?.loseContext();
    };
  }, [reduced, generation]);

  return <div ref={hostRef} className="absolute inset-0" />;
}
