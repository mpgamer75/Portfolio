'use client';

import { useCallback, useEffect, useId, useRef, useState } from 'react';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { AnimatePresence } from 'framer-motion';
import { Gamepad2, Minus, Pause, Play, Plus, Rocket, Route, Sun } from 'lucide-react';
import * as THREE from 'three';
import {
  CLUSTERS,
  CLUSTER_COUNT,
  CLUSTER_COUNTS,
  CLUSTER_HUB,
  CLUSTER_OF,
  CLUSTER_SKILLS,
  DOCK_SECONDS,
  IS_HUB,
  LANES,
  NODES,
  NODE_COUNT,
  NODE_POSITIONS,
  NODE_RADIUS,
  PARK_RADII,
  SATELLITES,
  SAT_COUNT,
  SHIPS,
  SHIP_COUNT,
} from './constellationData';
import { FOCAL_F, FOG_FAR, FOG_FLOOR, FOG_NEAR, FOV, HOME_Z, SHARED, depthFade } from './sceneShared';
import {
  BIG_COUNT,
  BIG_DEPTH,
  BODY_MESHES,
  GLOW_UNIFORMS,
  MOON_SLOT,
  NEAR_FADE_BIG,
  NEAR_FADE_SMALL,
  PLANET_COVER,
  SAT_BASE,
  SHIP_BASE,
  SHIP_MIN_PX,
  SMALL_BEHIND,
  SMALL_DEPTH,
  SUN_RADIUS,
  bodyTexturesSettled,
  disposeBodyTextures,
  loadBodyTextures,
  requestPlanetDetail,
  setBigState,
  setGlow,
  setPlanetMoon,
  setPlanetPosition,
  setPlanetSpin,
  setSmallHeading,
  setSmallPosition,
  setSmallState,
  updateBodyTextures,
  uploadBodies,
} from './bodyLayer';
import {
  LINE_COUNT,
  LINE_MESH,
  ORBIT_BASE,
  PLANET_ORBIT_BASE,
  PLANET_TRAIL_BASE,
  ROUTE_BASE,
  TRAIL_OF_NODE,
  WAKE_BASE,
  flushLines,
  setClusterOrigin,
  setLineIntensity,
  setLineRange,
  setLineSkirt,
  setShipCurve,
} from './lineLayer';
import {
  DUST_LINES,
  NEBULA_MESH,
  STAR_DRIFT,
  STAR_LOOK,
  STAR_POINTS,
  disposeNebulaTexture,
  loadNebula,
  setFarStars,
  updateDust,
  updateNebula,
} from './starLayer';
import {
  AU_KM,
  AU_PER_UNIT,
  FLIGHT_DOCKED,
  FLIGHT_LABELS,
  HELIO,
  HELIO_WARP,
  MOON_WARP,
  PLANET_PHYSICS,
  SHIP_THRUST_G,
  flightAt,
  formatDuration,
  formatKm,
  formatSpeed,
  helioSpeed,
  helioState,
  lightSeconds,
  lorentzLag,
  meanMotion,
  orbitRadius,
  orbitalPeriod,
  solveKepler,
  transitPeakKmS,
  transitSceneSeconds,
  transitSeconds,
  visViva,
  type FlightState,
} from './orbitalMechanics';
import { getSkillMeta } from './skillsMeta';
import ClusterGlyph from './ClusterGlyph';
import PilotHud from './PilotHud';
import SkillSearch, { type SearchEntry } from './SkillSearch';
import { PILOT, drawHud, flyTo, releaseControls, scanTarget, startPilot, stepPilot, stopPilot, type Bodies } from './pilot';
import { projects } from '@/components/sections/projectsData';
import { useProjectModal } from '@/components/ui/ProjectModalProvider';
import SkillDetailCard, { setLiveReadout, type SkillCardData } from '@/components/ui/SkillDetailCard';
import { socialLinks } from '@/lib/links';
import { SKILLS_COMMAND, takeSkillsCommand } from '@/lib/site';

/*
 * Client-only (the gate imports it with `ssr:false`), so module-scope `document`
 * access and the shared scene buffers/objects are safe — the star system is a
 * singleton. Render only reads these; `useFrame` and the pointer handlers mutate
 * them, which keeps render pure and avoids tripping react-hooks/immutability
 * (the rule forbids mutating hook-returned values or props, not module scope).
 *
 * The scene is fourteen draw calls, all hand-written shaders:
 *   starLayer  — nebula plate + seeded parallax starfield (2 draws), and the
 *                dust that streaks past a moving camera (1)
 *   lineLayer  — instanced ribbons: orbits, lanes, moon trails, ship wakes (1 draw)
 *   bodyLayer  — domain glows (1), the star and the four planets (5, back to
 *                front), and the moons and the craft behind / in front of them (4)
 *
 * The star is the owner's profile; the skill domains are planets around it;
 * each skill is a moon on one of its planet's two orbits; every highlighted
 * project is a ship flying a lane between the two domains it draws on.
 *
 * What moves is worked out, not keyframed (see orbitalMechanics.ts): planets
 * ride Kepler ellipses round the star (their perihelion advancing as general
 * relativity has it), moons and satellites ride theirs round the planets,
 * planets turn at their own day length, and ships fly constant-thrust
 * transits aimed at where their destination will be (burn, flip at the
 * midpoint, brake, park). The figures in the detail panel come out of the
 * same equations.
 */

/**
 * Pickable things: every node (planet or moon), then every ship, then the
 * star. A "pick index" below NODE_COUNT is a node; NODE_COUNT + s is ship s;
 * STAR_PICK is the star.
 */
const STAR_PICK = NODE_COUNT + SHIP_COUNT;
const PICK_COUNT = STAR_PICK + 1;

/**
 * What a pilot can fly to: every pickable, then the orbital station (which has
 * no label and no card: it is there to be found).
 */
const STATION_BODY = PICK_COUNT;
const STATION_INDEX = SATELLITES.findIndex((sat) => sat.station);
const BODY_COUNT = PICK_COUNT + 1;
const BODIES: Bodies = {
  count: BODY_COUNT,
  world: new Float32Array(BODY_COUNT * 3),
  radius: new Float32Array(BODY_COUNT),
  solid: new Uint8Array(BODY_COUNT),
};
for (let i = 0; i < NODE_COUNT; i++) {
  BODIES.radius[i] = NODE_RADIUS[i];
  BODIES.solid[i] = IS_HUB[i];
}
SHIPS.forEach((ship, s) => {
  BODIES.radius[NODE_COUNT + s] = ship.size;
});
BODIES.radius[STAR_PICK] = SUN_RADIUS;
BODIES.solid[STAR_PICK] = 1;
BODIES.radius[STATION_BODY] = 0.2;
const STATION_POS = [0, 0, 0];
const STATION_SCREEN = { x: 0, y: 0, r: 0, on: false };
const bodyName = (i: number) =>
  i === STATION_BODY
    ? 'Unregistered station'
    : i === STAR_PICK
      ? 'Charles Lantigua Jorge'
      : i >= NODE_COUNT
        ? SHIPS[i - NODE_COUNT].label
        : NODES[i].label;
/** The cockpit lens, against the overview's long one. */
const PILOT_FOV = 58;
/** The planet a pilot is near enough to for its moons to be named, or -1. */
const NEAR = { cluster: -1 };
const NEAR_RANGE = 7.5;
/** The camera last frame, to tell how fast it travels. */
const TRAVEL = { x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, seen: false };
const MAP_COLORS = CLUSTERS.map((c) => c.color);
const MAP_ORBITS = CLUSTERS.map((c) => PLANET_PHYSICS[c.planet].orbitScene);

const restIntensity = (i: number) => (IS_HUB[i] ? 0.95 : 0.6);
/** Eased per-node glow and selection (0 none · 0.6 hovered · 1 pinned), fed to the body layer. */
const GLOW = new Float32Array(NODE_COUNT);
const SELECT = new Float32Array(NODE_COUNT);
for (let i = 0; i < NODE_COUNT; i++) GLOW[i] = restIntensity(i);
/** Eased per-line brightness, fed to the line layer. */
const LINE_INT = new Float32Array(LINE_COUNT);
/** Eased glow strength per domain (+ the backdrop in the last slot). */
const ATMOS = new Float32Array(CLUSTER_COUNT + 1);
/** Eased brightness and selection of the star, then of the ships. */
const SUN = { glow: 1, select: 0 };
const SHIP_GLOW = new Float32Array(SHIP_COUNT).fill(1);
const SHIP_SELECT = new Float32Array(SHIP_COUNT);

/**
 * The simulation clock. `warp` is the visitor's time control (0 = paused),
 * `eased` follows it so a change of speed is never a jolt, and `t` is the
 * running time (scene seconds) for whatever has no clock of its own.
 */
const SIM = { warp: 1, eased: 1, t: 0 };
/** The speeds the time control steps through. */
const WARP_STEPS = [1, 4, 10];
/** A system in focus runs in slow motion, so its moons can be caught and read. */
const FOCUS_RATE = 0.4;
/**
 * Everything slows a little while something is open, and a lot while the
 * pointer is on a body, so a moving target can be caught. It is the whole
 * simulation that slows (never one body), so a ship still meets its planet.
 */
const PINNED_RATE = 0.7;
const HOVER_RATE = 0.3;
/** Heliocentric time, scene seconds: what the planets and the ships run on. */
const HELIO_CLOCK = { t: 0 };
/** Each planet's eccentric anomaly round the star this frame. */
const PLANET_E = new Float64Array(CLUSTER_COUNT);
/** Length of a planet's trail, in turns of its orbit. */
const PLANET_TRAIL = 0.05;

/**
 * Orbital clocks. Each domain has its own, so a system can drop into slow
 * motion while it is in focus without the others slowing down. Ships likewise
 * ease off while hovered, so they can be caught.
 */
const CLUSTER_TIME = new Float64Array(CLUSTER_COUNT);
const CLUSTER_RATE = new Float32Array(CLUSTER_COUNT).fill(1);
/** Live ship positions (system-local), for the chase camera. */
const SHIP_POS = new Float32Array(SHIP_COUNT * 3);
/** Each ship's flight state, and how far through its leg it is. */
const FLIGHT: FlightState[] = SHIPS.map(() => ({ progress: 0, speed: 0, mode: FLIGHT_DOCKED, turn: 0, thrust: 0 }));
const SHIP_TAU = new Float32Array(SHIP_COUNT);
/**
 * A ship is either parked (on a low circular orbit round `SHIP_AT`, at angle
 * `SHIP_PARK`, with `SHIP_TIMER` seconds before it may leave) or in transit
 * to `SHIP_TO` along the cubic Bezier in `SHIP_CURVE` (P0 P1 P2 P3), having
 * left at heliocentric time `SHIP_T0` for a leg `SHIP_LEG` seconds long.
 */
const PARKED = 0;
const TRANSIT = 1;
const SHIP_STATE = new Uint8Array(SHIP_COUNT);
const SHIP_AT = new Uint8Array(SHIP_COUNT);
const SHIP_TO = new Uint8Array(SHIP_COUNT);
const SHIP_PARK = new Float64Array(SHIP_COUNT);
const SHIP_ARRIVE = new Float32Array(SHIP_COUNT);
const SHIP_TIMER = new Float32Array(SHIP_COUNT);
const SHIP_T0 = new Float64Array(SHIP_COUNT);
const SHIP_LEG = new Float32Array(SHIP_COUNT);
/** Length of the current leg (scene units), and the ship's clock lag over it so far (seconds). */
const SHIP_DIST = new Float32Array(SHIP_COUNT);
const SHIP_LAG = new Float64Array(SHIP_COUNT);
const SHIP_CURVE = new Float32Array(SHIP_COUNT * 12);
/** Eased heading, so a change of attitude is a turn and never a snap. */
const SHIP_HEAD = new Float32Array(SHIP_COUNT * 3);
SHIPS.forEach((ship, i) => {
  const lane = LANES[ship.lane];
  SHIP_AT[i] = ship.home ? lane.b : lane.a;
  SHIP_TO[i] = ship.home ? lane.a : lane.b;
  SHIP_TIMER[i] = ship.wait;
  SHIP_PARK[i] = i * 1.7;
  SHIP_HEAD[i * 3] = 1;
});
/**
 * Each planet's parking orbit: its radius in planet radii (the ringed giant's
 * lies outside its rings), its angular speed (radians per scene second) and
 * its speed in km/s.
 */
const PARK_AT = CLUSTERS.map((c) => (c.planet === 'gas' ? 2.04 : PARK_RADII));
const PARK_MOTION = CLUSTERS.map((c, i) => meanMotion(PLANET_PHYSICS[c.planet], PARK_AT[i]));
const PARK_KMS = CLUSTERS.map((c, i) => visViva(PLANET_PHYSICS[c.planet], PARK_AT[i], PARK_AT[i]));
/** A route keeps at least this far from the star (scene units). */
const STAR_KEEP = 2.3;
const PLAN = [0, 0, 0];

/** Position on a ship's curve at parameter t, into PLAN. */
function curveAt(o: number, t: number): void {
  const k = 1 - t;
  const a = k * k * k;
  const b = 3 * k * k * t;
  const c = 3 * k * t * t;
  const d = t * t * t;
  for (let i = 0; i < 3; i++) {
    PLAN[i] = a * SHIP_CURVE[o + i] + b * SHIP_CURVE[o + 3 + i] + c * SHIP_CURVE[o + 6 + i] + d * SHIP_CURVE[o + 9 + i];
  }
}

/**
 * Plans a transit for ship `s` from where it is (position p, heading h) to a
 * parking orbit round planet `target`.
 *
 * The destination is moving, so the ship aims at where it WILL be: the leg's
 * length sets its duration (constant thrust, so t goes as the root of the
 * distance), and the duration sets where the planet will be. A few rounds of
 * that settle on the intercept. The path leaves along the ship's own orbit,
 * arrives along the parking orbit it will join, and swings wide of the star.
 */
function planTransit(s: number, target: number, px: number, py: number, pz: number, hx: number, hy: number, hz: number) {
  const c = CLUSTERS[target];
  const physics = PLANET_PHYSICS[c.planet];
  const r = c.radius * PARK_AT[target];
  const o = s * 12;
  let leg = SHIP_LEG[s] > 0 ? SHIP_LEG[s] : 20;
  let length = 1;
  let angle = 0;
  for (let round = 0; round < 6; round++) {
    helioState(physics, HELIO_CLOCK.t + leg, PLAN);
    // Join the parking orbit on the side the ship is coming from.
    const dx = px - PLAN[0];
    const dy = py - PLAN[1];
    const dz = pz - PLAN[2];
    angle = Math.atan2(dx * c.v[0] + dy * c.v[1] + dz * c.v[2], dx * c.u[0] + dy * c.u[1] + dz * c.u[2]);
    const cs = Math.cos(angle);
    const sn = Math.sin(angle);
    const ex = PLAN[0] + (c.u[0] * cs + c.v[0] * sn) * r;
    const ey = PLAN[1] + (c.u[1] * cs + c.v[1] * sn) * r;
    const ez = PLAN[2] + (c.u[2] * cs + c.v[2] * sn) * r;
    const handle = Math.hypot(ex - px, ey - py, ez - pz) * 0.3;
    SHIP_CURVE.set(
      [
        px, py, pz,
        px + hx * handle, py + hy * handle, pz + hz * handle,
        ex - (-c.u[0] * sn + c.v[0] * cs) * handle,
        ey - (-c.u[1] * sn + c.v[1] * cs) * handle,
        ez - (-c.u[2] * sn + c.v[2] * cs) * handle,
        ex, ey, ez,
      ],
      o,
    );
    // Too close to the star at its nearest? Push the middle of the path outwards.
    curveAt(o, 0.5);
    const near = Math.hypot(PLAN[0], PLAN[1], PLAN[2]);
    if (near < STAR_KEEP) {
      // Straight through the star: there is no "outwards", so go round in the ecliptic.
      const ox = near > 0.05 ? PLAN[0] / near : -(ez - pz);
      const oz = near > 0.05 ? PLAN[2] / near : ex - px;
      const ol = Math.hypot(ox, oz) || 1;
      // Moving both handles by d moves the midpoint by 0.75*d.
      const push = (STAR_KEEP - near) / 0.75;
      for (const k of [3, 6]) {
        SHIP_CURVE[o + k] += (ox / ol) * push;
        SHIP_CURVE[o + k + 2] += (oz / ol) * push;
      }
    }
    // Length of the path, by walking it.
    length = 0;
    let lx = px;
    let ly = py;
    let lz = pz;
    for (let step = 1; step <= 16; step++) {
      curveAt(o, step / 16);
      length += Math.hypot(PLAN[0] - lx, PLAN[1] - ly, PLAN[2] - lz);
      lx = PLAN[0];
      ly = PLAN[1];
      lz = PLAN[2];
    }
    if (round < 5) leg = transitSceneSeconds(length);
  }
  SHIP_STATE[s] = TRANSIT;
  SHIP_TO[s] = target;
  SHIP_ARRIVE[s] = angle;
  SHIP_T0[s] = HELIO_CLOCK.t;
  SHIP_LEG[s] = leg;
  SHIP_DIST[s] = length;
  SHIP_LAG[s] = 0;
  setShipCurve(s, SHIP_CURVE, o, o + 3, o + 6, o + 9);
}
/** How far each planet has turned on its axis (radians). */
const DAY = new Float64Array(CLUSTER_COUNT);
/** Each moon's eccentric anomaly this frame, and its slot among its planet's moons. */
const MOON_E = new Float64Array(NODE_COUNT);
const MOON_INDEX = new Int8Array(NODE_COUNT);
{
  const next = new Int8Array(CLUSTER_COUNT);
  for (let i = 0; i < NODE_COUNT; i++) if (!IS_HUB[i]) MOON_INDEX[i] = next[CLUSTER_OF[i]]++;
}
/** Seconds since the live readouts were last written (they update a few times a second). */
const READOUT = { t: 0 };
const READOUT_INTERVAL = 0.12;
/**
 * The visitor's own turn of each planet's globe (radians) and its inertia.
 * `AXIS_UP` is +1 when a planet's north pole points up on screen, so a drag to
 * the right always carries the surface to the right.
 */
const SPIN = new Float32Array(CLUSTER_COUNT);
const SPIN_VEL = new Float32Array(CLUSTER_COUNT);
const AXIS_UP = new Float32Array(CLUSTER_COUNT).fill(1);
const SPIN_RATE = 0.0075; // rad per px
/** Length of a moon's trail in turns, and of a ship's wake as a share of its route. */
const MOON_TRAIL = 0.075;
const WAKE_LENGTH = 0.2;
const TAU = Math.PI * 2;

/**
 * Screen-space projection of every pickable, refreshed each frame by the scene:
 * [x px, y px, pickable 0|1]. Read by the pointer picker and the label layer —
 * both live in CSS pixels, so hit-testing here is exact regardless of DPR, zoom
 * or the orbit/parallax transforms.
 */
const SCREEN = new Float32Array(PICK_COUNT * 3);
/** View-space depth of every pickable (distance in front of the camera, scene units). */
const PICK_DEPTH = new Float32Array(PICK_COUNT);
/** On-screen radius of every pickable in CSS px. */
const PICK_RPX = new Float32Array(PICK_COUNT);
/** Minimum pick radius in CSS px — planets get a bigger, higher-priority target. */
const PICK_RADIUS_HUB = 26;
const PICK_RADIUS_LEAF = 15;
const PICK_RADIUS_SHIP = 20;

/** Label DOM nodes, one per pickable; filled by ref callbacks, positioned by useFrame. */
const LABEL_ELS: (HTMLElement | null)[] = new Array(PICK_COUNT).fill(null);
/**
 * Last values written to each label's style, so a frame in which nothing moved
 * writes nothing: opacity in 1/100 steps, pointer-events flag, anchor mode and
 * position. -1 = unknown (forces the next write).
 */
const LBL_Q = new Int16Array(PICK_COUNT).fill(-1);
const LBL_PE = new Int8Array(PICK_COUNT).fill(-1);
const LBL_MODE = new Int8Array(PICK_COUNT).fill(-1);
const LBL_X = new Float32Array(PICK_COUNT);
const LBL_Y = new Float32Array(PICK_COUNT);
/** Label widths in CSS px (measured on mount and again once the web font is in). */
const LBL_W = new Float32Array(PICK_COUNT);
/** A planet's label sits this many planet radii above its centre (the reticle is at 1.32). */
const HUB_LABEL_CLEAR = 1.42;
const HUB_LABEL_H = 29;
const LEAF_LABEL_H = 22;
/** Stable ref callbacks (one per label) — they also reset that label's write cache. */
const LABEL_REFS = Array.from({ length: PICK_COUNT }, (_, i) => (el: HTMLElement | null) => {
  LABEL_ELS[i] = el;
  LBL_Q[i] = -1;
  LBL_PE[i] = -1;
  LBL_MODE[i] = -1;
  if (el) LBL_W[i] = el.offsetWidth;
});
function measureLabels() {
  for (let i = 0; i < PICK_COUNT; i++) {
    const el = LABEL_ELS[i];
    if (el) LBL_W[i] = el.offsetWidth;
  }
}
/** Anchor modes: how a label hangs off its body. */
const ANCHOR_ABOVE = 0;
const ANCHOR_RIGHT = 1;
const ANCHOR_LEFT = 2;
const ANCHOR_BELOW = 3;
/** The position IS the box's top-left corner (labels that glide to their place). */
const ANCHOR_CORNER = 4;
const ANCHORS = [
  'translate(-50%, -100%)',
  'translate(0, -50%)',
  'translate(-100%, -50%)',
  'translate(-50%, 0)',
  'translate(0, 0)',
];

/** Left edge / top edge of a label's box for an anchor mode and anchor point. */
const labelLeft = (mode: number, x: number, w: number) =>
  mode === ANCHOR_RIGHT || mode === ANCHOR_CORNER ? x : mode === ANCHOR_LEFT ? x - w : x - w / 2;
const labelTop = (mode: number, y: number, h: number) =>
  mode === ANCHOR_BELOW || mode === ANCHOR_CORNER ? y : mode === ANCHOR_ABOVE ? y - h : y - h / 2;

/**
 * The pinned detail card's box in stage px (labels underneath it are hidden).
 * Measured from layout on pin, so it costs nothing per frame.
 */
const CARD = { on: false, left: 0, top: 0, right: 0, bottom: 0 };
/** The boxes of the planet names placed so far this frame: left, right, top, bottom. */
const HUB_BOX = new Float32Array(CLUSTER_COUNT * 4);
/** How far each planet's name currently sits from its usual place above the globe (px, eased). */
const HUB_SHIFT = new Float32Array(CLUSTER_COUNT);
/** The boxes of the ship names placed so far this frame, and how far each sits from its usual place (px, eased). */
const SHIP_BOX = new Float32Array(SHIP_COUNT * 4);
const SHIP_SHIFT = new Float32Array(SHIP_COUNT);
/** How far the star's name currently sits from its usual place above the star (px, eased). */
const STAR_SHIFT = { v: 0 };
/** The star's disc on screen this frame, with a margin (radius 0 while it is out of sight). */
const STAR_DISC = { x: 0, y: 0, r: 0 };

/** Would a planet's name, centred on x with its bottom edge at y, land on the star, its name, or an earlier planet's name? */
function nameBlocked(x: number, half: number, y: number, placed: number): boolean {
  const top = y - HUB_LABEL_H;
  if (STAR_DISC.r > 0 && x - half < STAR_DISC.x + STAR_DISC.r && x + half > STAR_DISC.x - STAR_DISC.r && top < STAR_DISC.y + STAR_DISC.r && y > STAR_DISC.y - STAR_DISC.r) {
    return true;
  }
  if (STAR_LABEL.on && x - half < STAR_LABEL.right && x + half > STAR_LABEL.left && top < STAR_LABEL.bottom && y > STAR_LABEL.top) {
    return true;
  }
  for (let b = 0; b < placed; b++) {
    if (x - half < HUB_BOX[b * 4 + 1] && x + half > HUB_BOX[b * 4] && top < HUB_BOX[b * 4 + 3] && y > HUB_BOX[b * 4 + 2]) return true;
  }
  return false;
}
/** The box of the star's own label this frame (other names keep clear of it). */
const STAR_LABEL = { on: false, left: 0, top: 0, right: 0, bottom: 0 };

/**
 * Scratch for the moon-label collision pass: the focused system's visible moon
 * labels (at most 9), nudged apart vertically so they never sit on each other.
 */
const SWEEP_MAX = 12;
const SW_I = new Int16Array(SWEEP_MAX);
const SW_MODE = new Int8Array(SWEEP_MAX);
const SW_X = new Float32Array(SWEEP_MAX);
const SW_TOP = new Float32Array(SWEEP_MAX);
const SW_OP = new Float32Array(SWEEP_MAX);
const SW_ORDER = new Int8Array(SWEEP_MAX);
/** 1 = the label sits above its planet (pushed up), 0 = below (pushed down). */
const SW_UP = new Int8Array(SWEEP_MAX);
/** Planet labels of the systems out of focus, held back until the moon-label pass has run. */
const HUB_WAIT_I = new Int16Array(CLUSTER_COUNT);
const HUB_WAIT_OP = new Float32Array(CLUSTER_COUNT);
const HUB_WAIT_X = new Float32Array(CLUSTER_COUNT);
const HUB_WAIT_Y = new Float32Array(CLUSTER_COUNT);
const LABEL_GAP = 3;
/** Labels keep this far (CSS px) from the left and right edges of the stage. */
const STAGE_PAD = 6;
/** Height (CSS px) of the strip at the bottom of the stage that the legend occupies. */
const LEGEND_BAND = 58;
/** Height (CSS px) of the strip at the top of the stage where the scene fades into the page. */
const TOP_BAND = 78;

/** Writes a label's opacity / hit-testing / transform, skipping anything unchanged. */
function writeLabel(i: number, opacity: number, interactive: boolean, mode: number, x: number, y: number) {
  const el = LABEL_ELS[i];
  if (!el) return;
  // The cockpit's sights name what they are on.
  if (PILOT.on && i === PILOT.target) opacity = 0;
  const q = Math.round(opacity * 100);
  if (q !== LBL_Q[i]) {
    // Promote to its own layer only while it is actually on screen.
    if ((q === 0) !== (LBL_Q[i] <= 0)) el.style.willChange = q === 0 ? '' : 'transform';
    el.style.opacity = (q / 100).toFixed(2);
    LBL_Q[i] = q;
  }
  const pe = q > 0 && interactive ? 1 : 0;
  if (pe !== LBL_PE[i]) {
    el.style.pointerEvents = pe ? 'auto' : 'none';
    LBL_PE[i] = pe;
  }
  if (q === 0) return;
  if (mode !== LBL_MODE[i] || Math.abs(x - LBL_X[i]) >= 0.25 || Math.abs(y - LBL_Y[i]) >= 0.25) {
    el.style.transform = `${ANCHORS[mode]} translate(${x.toFixed(1)}px, ${y.toFixed(1)}px)`;
    LBL_MODE[i] = mode;
    LBL_X[i] = x;
    LBL_Y[i] = y;
  }
}

/**
 * Narrow stages: the outermost orbit, with its planet's moons, reaches about
 * this far from the star, so below a ~2:1 aspect the home camera backs off
 * just enough to keep it in frame.
 */
const HALF_SPAN_X = 17.6;
/** Headroom kept round the outer orbit when it is the stage's height that limits the view. */
const SPAN_FIT = 1.08;
/** View depth at which the fog ramp is "clear": what the camera frames is kept this side of it. */
const CLEAR_DEPTH = HOME_Z - 17;
/**
 * The ecliptic is tipped towards the viewer by this much (radians) at rest:
 * a planetary system seen from a little above its plane.
 */
const ECLIPTIC_TILT = 0.35;
/**
 * The home camera sits a little below the star's level, which lifts the star
 * above the middle of the stage: the near half of the system (larger, and
 * lower on screen) needs more room than the far half.
 */
const HOME_DROP = 2.3;
/** How far right of the middle the overview sits, as a share of the half-width. */
const HOME_ASIDE = 0.13;

/** Stage C4 switch: domain glows + backdrop (extra instances of the body draw). */
const ATMOS_ENABLED = true;

const PROJ_VEC = new THREE.Vector3();
const CAM_TARGET = new THREE.Vector3(0, 0, HOME_Z);
/** Camera spring velocity (critically damped — eases in and out, never snaps). */
const CAM_VEL = new THREE.Vector3();
/** What the camera framed last frame, and where it was (world space): see the framing block. */
const FOLLOW = { key: -2, x: 0, y: 0, z: 0 };
const CAM_TIME_IN = 0.6; // s, towards a pinned target
const CAM_TIME_OUT = 0.7; // s, back home
const CAM_TIME_ENTER = 1.2; // s, the entrance push-in
const CAM_TIME_ZOOM = 0.26; // s, while the visitor is zooming
/** The camera starts this far back and pushes in while the system assembles. */
const ENTER_DOLLY = 18;
/** Camera distance from the framed point: a whole system, a single moon, a ship. */
const ZOOM_DIST_SYSTEM = 10.0;
const ZOOM_DIST_MOON = 8.0;
const ZOOM_DIST_SHIP = 6.0;
const ZOOM_DIST_STAR = 15;
/**
 * How close the visitor's zoom can bring the camera to what is pinned: a planet
 * (in planet radii, so every globe ends up the same size on screen), a moon
 * and a ship (scene units).
 */
const CLOSE_PLANET = 4.65;
const CLOSE_MOON = 1.8;
const CLOSE_SHIP = 2.3;
const CLOSE_STAR = 5.6;
/** Click shockwave progress (0 = idle) and the last pinned target, to detect a new pin. */
const PING = { t: 0, last: -1 };
const PING_SECONDS = 0.8;

/**
 * Visitor zoom: a multiplier on how close the camera sits (buttons, +/- keys,
 * Ctrl/⌘ + wheel, trackpad pinch). `nx`/`ny` remember where the pointer was, so
 * the overview zooms towards it; `kick` shortens the camera spring while the
 * visitor is actively zooming so it tracks the gesture.
 */
const ZOOM = { target: 1, max: 2.2, nx: 0, ny: 0, kick: 0 };
const ZOOM_MIN = 1;
/** Zoom limit of the overview; a pin has its own (see zoomMaxFor). */
const ZOOM_MAX_FREE = 3.2;
const ZOOM_STEP = 1.3;
/** 0 at a pin's normal framing, 1 at its closest: how far into a close-up the camera is. */
const CLOSE = { k: 0 };
/** The planet the pointer has grabbed (a drag then turns its globe), or -1. */
const GRAB = { cluster: -1 };

/**
 * Screen-space footprint of the five large bodies (the star, then each planet):
 * centre and the radius out to which it covers what is behind it. A small body
 * inside that footprint and farther away is drawn before the large bodies.
 */
const BIG_X = new Float32Array(BIG_COUNT);
const BIG_Y = new Float32Array(BIG_COUNT);
const BIG_R = new Float32Array(BIG_COUNT);
function coveredByBig(sx: number, sy: number, depth: number, rPx: number): number {
  for (let b = 0; b < BIG_COUNT; b++) {
    if (depth > BIG_DEPTH[b] && Math.hypot(sx - BIG_X[b], sy - BIG_Y[b]) < BIG_R[b] + rPx * 1.2) return 1;
  }
  return 0;
}

/** Model-view matrix of the system group, and the scratch a projection writes to. */
const MODEL_VIEW = new THREE.Matrix4();
const PROJ = { x: 0, y: 0, depth: 0, front: 0 };
const VIEW = { w: 1, h: 1, p0: 1, p5: 1, p8: 0, p9: 0 };
/** Projects a system-local point to stage px + view depth (allocation-free). */
function project(x: number, y: number, z: number) {
  const e = MODEL_VIEW.elements;
  const vx = e[0] * x + e[4] * y + e[8] * z + e[12];
  const vy = e[1] * x + e[5] * y + e[9] * z + e[13];
  const vz = e[2] * x + e[6] * y + e[10] * z + e[14];
  const depth = -vz;
  PROJ.depth = depth;
  if (depth <= 0.2) {
    PROJ.front = 0;
    return;
  }
  PROJ.front = 1;
  PROJ.x = (((VIEW.p0 * vx + VIEW.p8 * vz) / depth) * 0.5 + 0.5) * VIEW.w;
  PROJ.y = ((-(VIEW.p5 * vy + VIEW.p9 * vz) / depth) * 0.5 + 0.5) * VIEW.h;
}

/**
 * Critically damped spring step for one camera axis (Unity-style SmoothDamp):
 * allocation-free, frame-rate independent, interruptible without a jump.
 */
function springAxis(axis: 'x' | 'y' | 'z', pos: THREE.Vector3, target: number, time: number, dt: number) {
  const omega = 2 / time;
  const x = omega * dt;
  const decay = 1 / (1 + x + 0.48 * x * x + 0.235 * x * x * x);
  const change = pos[axis] - target;
  const temp = (CAM_VEL[axis] + omega * change) * dt;
  CAM_VEL[axis] = (CAM_VEL[axis] - omega * temp) * decay;
  pos[axis] = target + (change + temp) * decay;
}
/** Eased offset of the fog ramp, so whatever the camera frames stays clear of the fog. */
const FOG = { shift: 0 };

/**
 * One-shot entrance: `t` runs 0 → 1 over ENTER_SECONDS the first time the stage
 * is properly on screen. The star ignites, the planets pop, their orbits draw,
 * the moons bloom along them, then the lanes and the craft arrive (all in the
 * shaders, keyed off the shared `uEnter` uniform).
 */
const ENTER = { t: 0, done: false };
const ENTER_SECONDS = 2.0;
/**
 * Shader warm-up. Programs are compiled off-screen on mount (the frameloop is
 * 'never' until the stage is in view), and the entrance waits for them so the
 * compile hitch never lands on the reveal. `wait` is a safety net: if the
 * compile promise never settles, the entrance starts anyway.
 */
const WARM = { ready: false, compiled: false, wait: 0 };
const WARM_MAX_WAIT = 2.4; // s

/**
 * Frame-time governor. One-way quality tiers kept in module scope so a remount
 * starts at the last known-good tier: a 45-frame window of raw frame deltas,
 * and when its median says "under 50 fps" the tier steps down (never back up —
 * resizing the drawing buffer back and forth would itself cause hitches).
 *
 *   tier 0 — DPR ≤ 2.0, everything on
 *   tier 1 — DPR ≤ 1.5
 *   tier 2 — DPR ≤ 1.25, domain glows off
 *   tier 3 — DPR ≤ 1.0, far star layer and line glow skirt off as well
 */
const TIER_DPR = [2, 1.5, 1.25, 1.0];
const MAX_TIER = TIER_DPR.length - 1;
const GOV_WINDOW = 45;
const GOV_SKIP = 30; // frames ignored after (re)activation
const GOV_SLOW = 0.02; // s — median frame time that triggers a step down
const GOV_GAP = 0.1; // s — a delta this long is a one-off hitch, not a slow frame: ignored
const GOV_PAUSE = 0.5; // s — a delta this long means the loop was paused: restart the window
const GOV_COOLDOWN = 2; // s between steps
/**
 * This many frames in a row between GOV_GAP and GOV_PAUSE long (2 to 10 fps)
 * are not hitches: the GPU is overloaded. Step down at once — such frames are
 * never sampled, so the window below would never fill. (Frames longer than
 * GOV_PAUSE do not count: a covered or background window is throttled to
 * about 1 fps, which says nothing about the GPU.)
 */
const GOV_CRAWL_FRAMES = 5;
/** Above this many device pixels the canvas starts one DPR step lower. */
const GOV_MAX_PIXELS = 4.6e6;
const GOV = {
  tier: 0,
  n: 0,
  skip: GOV_SKIP,
  sinceStep: GOV_COOLDOWN,
  /** Consecutive frames between GOV_GAP and GOV_PAUSE long. */
  crawl: 0,
  /** Fastest frame seen (s) — approximates the display refresh interval. */
  fast: Infinity,
  buf: new Float32Array(GOV_WINDOW),
  sorted: new Float32Array(GOV_WINDOW),
};

/** Orbit state — pointer drag with inertia; the idle sway resumes after a pause. */
const ORBIT = {
  yaw: 0,
  pitch: 0,
  vYaw: 0,
  vPitch: 0,
  dragging: false,
  moved: false,
  lastX: 0,
  lastY: 0,
  lastT: 0,
  idle: 10,
};
/**
 * Idle motion is a bounded sway, not a free spin: the system rocks +/-SWAY_AMP
 * about its home view and never turns edge-on. `t` only advances while the sway
 * is blended in, so it freezes (rather than jumps) on a drag or a pin.
 */
const SWAY = { t: 0, v: 0 };
const SWAY_AMP = 0.3; // rad
const SWAY_RATE = 0.1; // rad/s (phase)
/** Soft limit on the total yaw (user + sway); past it the drag rubber-bands. */
/** The system turns freely round the ecliptic's axis; this stays only as a far backstop. */
const YAW_LIMIT = 1e6; // rad
/** How far the visitor can tip the view, either side of the resting tilt. */
const PITCH_MIN = -0.12; // rad: low over the plane, never edge-on
const PITCH_MAX = 0.85; // rad: almost from above
const clampPitch = (v: number) => (v < PITCH_MIN ? PITCH_MIN : v > PITCH_MAX ? PITCH_MAX : v);
const DRAG_YAW = 0.0055; // rad per px
const DRAG_PITCH = 0.0038;
const DRAG_THRESHOLD = 4; // px before a press becomes a drag (so clicks still click)

/** Restores the interactive state a remount should not inherit (the entrance is kept). */
function resetSceneState() {
  ORBIT.yaw = 0;
  ORBIT.pitch = 0;
  ORBIT.vYaw = 0;
  ORBIT.vPitch = 0;
  ORBIT.dragging = false;
  ORBIT.moved = false;
  ORBIT.idle = 10;
  SWAY.t = 0;
  SWAY.v = 0;
  FOG.shift = 0;
  CAM_VEL.set(0, 0, 0);
  PING.t = 0;
  PING.last = -1;
  SHARED.uPing.value.w = 0;
  CARD.on = false;
  WARM.ready = false;
  WARM.compiled = false;
  WARM.wait = 0;
  GOV.n = 0;
  GOV.skip = GOV_SKIP;
  GOV.crawl = 0;
  ZOOM.target = 1;
  ZOOM.max = ZOOM_MAX_FREE;
  ZOOM.nx = 0;
  ZOOM.ny = 0;
  ZOOM.kick = 0;
  CLOSE.k = 0;
  GRAB.cluster = -1;
  SPIN_VEL.fill(0);
  SIM.warp = 1;
  SIM.eased = 1;
  stopPilot();
  PILOT.k = 0;
  PILOT.yaw = 0;
  PILOT.pitch = 0;
  PILOT.roll = 0;
  NEAR.cluster = -1;
  TRAVEL.seen = false;
}

type Sel =
  | { kind: 'node'; i: number }
  | { kind: 'cluster'; i: number }
  | { kind: 'ship'; i: number }
  | { kind: 'star' }
  | { kind: 'fleet' };
/** What can be pinned open: a planet, a moon, a domain from the legend, a ship, or the star. */
type Pin = Extract<Sel, { kind: 'node' | 'cluster' | 'ship' | 'star' }>;

/** How far the visitor can zoom with this pinned (1 = no closer than its normal framing). */
function zoomMaxFor(pin: Pin | null): number {
  if (!pin) return ZOOM_MAX_FREE;
  if (pin.kind === 'star') return ZOOM_DIST_STAR / CLOSE_STAR;
  if (pin.kind === 'ship') return ZOOM_DIST_SHIP / CLOSE_SHIP;
  if (pin.kind === 'node' && !IS_HUB[pin.i]) return ZOOM_DIST_MOON / CLOSE_MOON;
  const c = pin.kind === 'cluster' ? pin.i : CLUSTER_OF[pin.i];
  return ZOOM_DIST_SYSTEM / (CLUSTERS[c].radius * CLOSE_PLANET);
}

/** Seconds the guided tour spends at each stop. */
const TOUR_SECONDS = 6;
/** What the derelict station broadcasts. */
const STATION_LOG = atob('Q0x7bm90X2V2ZXJ5X21vb25faXNfYV9tb29ufQ==');

/** Everything the search box (and the console) can fly to. */
const SEARCH: (SearchEntry & { body: number })[] = [
  ...NODES.map((node, i) => ({
    label: node.label,
    group: node.isHub ? 'Domain' : CLUSTERS[node.cluster].title,
    color: CLUSTERS[node.cluster].color,
    body: i,
  })),
  ...SHIPS.map((ship, s) => ({ label: ship.label, group: 'Shipped project', color: '#34D399', body: NODE_COUNT + s })),
  { label: 'Charles Lantigua Jorge', group: 'Profile', color: '#ECFDF5', body: STAR_PICK },
];
const plain = (text: string) => text.toLowerCase().replace(/[^a-z0-9#+]/g, '');
function findEntry(name: string) {
  const want = plain(name);
  if (!want) return undefined;
  return (
    SEARCH.find((entry) => plain(entry.label) === want) ??
    SEARCH.find((entry) => plain(entry.label).startsWith(want)) ??
    SEARCH.find((entry) => plain(entry.label).includes(want))
  );
}

const CRAFT_CLASS = ['Courier', 'Freighter', 'Explorer'];
const LEAF_TOTAL = NODE_COUNT - CLUSTER_COUNT;
/** What the figures in a moon system's readout are. */
const ORBIT_NOTE = `Kepler orbit, from the planet's mass. Orbits are to scale with the planet; round a planet, time runs ${MOON_WARP}× faster.`;

function buildDomainCard(c: number): SkillCardData {
  const cluster = CLUSTERS[c];
  const p = PLANET_PHYSICS[cluster.planet];
  return {
    kind: 'domain',
    title: cluster.title,
    domainLabel: `Domain · ${p.type}`,
    color: cluster.color,
    glyph: cluster.glyph,
    blurb: `${CLUSTER_COUNTS[c]} skills I work with across this domain, one moon each. Drag the globe to turn it.`,
    domainSkills: CLUSTER_SKILLS[c],
    facts: [
      { label: 'Radius', value: formatKm(p.radiusKm) },
      { label: 'Surface gravity', value: `${p.gravityG.toFixed(2)} g` },
      { label: 'Year', value: `${formatDuration(p.yearDays * 86_400)} · ${p.orbitAU} AU` },
      { label: 'Day', value: formatDuration(p.dayHours * 3600) },
      { label: 'From the star', value: '…', live: 'planet-distance' },
      { label: 'Orbital speed', value: '…', live: 'planet-speed' },
      { label: 'Sunlight takes', value: '…', live: 'planet-light' },
      { label: 'Perihelion advance', value: `${p.precessionArcsecCentury.toFixed(1)}″ / century` },
    ],
    factsNote: `Kepler orbit round the star, shown ${HELIO_WARP.toLocaleString('en-US')}× faster; the perihelion advance is general relativity's, and so is the ${p.clockLagMicrosDay.toFixed(0)} µs a day its gravity takes off a clock on the surface.`,
  };
}

function buildSkillCard(i: number): SkillCardData {
  const node = NODES[i];
  const cluster = CLUSTERS[node.cluster];
  const p = PLANET_PHYSICS[cluster.planet];
  const meta = getSkillMeta(node.label);
  const radii = node.orbitRadius / cluster.radius;
  return {
    kind: 'skill',
    title: node.label,
    domainLabel: cluster.title,
    color: cluster.color,
    glyph: cluster.glyph,
    blurb: meta.blurb,
    usedIn: meta.usedIn,
    facts: [
      { label: 'Orbit', value: formatKm(radii * p.radiusKm) },
      { label: 'Period', value: formatDuration(orbitalPeriod(p, radii)) },
      { label: 'Altitude', value: '…', live: 'moon-altitude' },
      { label: 'Speed', value: '…', live: 'moon-speed' },
      { label: 'Eccentricity', value: cluster.ecc[node.orbit].toFixed(2) },
      { label: 'Light', value: '…', live: 'moon-light' },
    ],
    factsNote: ORBIT_NOTE,
  };
}

function buildShipCard(s: number): SkillCardData {
  const ship = SHIPS[s];
  const project = projects[ship.project];
  const lane = LANES[ship.lane];
  return {
    kind: 'project',
    title: project.title,
    domainLabel: `Shipped project · ${CRAFT_CLASS[ship.craft]}`,
    color: '#34D399',
    glyph: 'circle',
    blurb: project.description,
    tech: project.tech,
    route: [CLUSTERS[lane.a].title, CLUSTERS[lane.b].title],
    facts: [
      { label: 'Status', value: '…', live: 'ship-status' },
      { label: 'Heading to', value: '…', live: 'ship-to' },
      { label: 'Speed', value: '…', live: 'ship-speed' },
      { label: 'Arrives in', value: '…', live: 'ship-eta' },
      { label: 'To go', value: '…', live: 'ship-togo' },
      { label: 'Clock lag', value: '…', live: 'ship-lag' },
    ],
    factsNote: `Constant ${SHIP_THRUST_G} g, aimed at where the planet will be: burn, flip at the midpoint, brake. Clock lag is special relativity's. Shown ${HELIO_WARP.toLocaleString('en-US')}× faster.`,
    links: [
      ...(project.demo ? [{ label: 'Live site', href: project.demo, kind: 'external' as const }] : []),
      ...(project.github ? [{ label: 'Source', href: project.github, kind: 'external' as const }] : []),
    ],
  };
}

function buildProfileCard(): SkillCardData {
  return {
    kind: 'profile',
    title: 'Charles Lantigua Jorge',
    domainLabel: 'Profile · the star of this system',
    color: '#34D399',
    glyph: 'circle',
    blurb:
      'Cybersecurity consultant at HeadMind Partners in Paris and Computer Science & Cybersecurity Engineering graduate of ECE Paris. I specialize in offensive security, tool development and threat analysis.',
    detail: 'Four domains of skills orbit this star; the projects I shipped fly between them.',
    facts: [
      { label: 'Role', value: 'Cybersecurity Consultant' },
      { label: 'Company', value: 'HeadMind Partners' },
      { label: 'Based in', value: 'Paris, France' },
      { label: 'Education', value: 'ECE Paris' },
      { label: 'Languages', value: 'French, Spanish, English' },
      { label: 'In orbit', value: `${CLUSTER_COUNT} domains · ${LEAF_TOTAL} skills · ${SHIP_COUNT} ships` },
    ],
    links: [
      { label: 'Download CV', href: '/cv.pdf', kind: 'download' },
      { label: 'Contact', href: '#contact', kind: 'anchor' },
      ...socialLinks
        .filter((link) => link.href.startsWith('http'))
        .map((link) => ({ label: link.label, href: link.href, kind: 'external' as const })),
    ],
  };
}

/**
 * Nearest pickable to a CSS-pixel point inside the stage, using the per-frame
 * screen projections. Distance is normalised by each target's pick radius, so a
 * planet (bigger radius) wins over a moon that happens to sit on top of it.
 */
function pickAtPoint(px: number, py: number): number {
  let best = -1;
  let bestScore = 1;
  for (let i = 0; i < PICK_COUNT; i++) {
    if (SCREEN[i * 3 + 2] < 0.5) continue;
    const dx = px - SCREEN[i * 3];
    const dy = py - SCREEN[i * 3 + 1];
    const r =
      i === STAR_PICK
        ? Math.max(PICK_RADIUS_HUB, PICK_RPX[i] + 2)
        : i >= NODE_COUNT
          ? Math.max(PICK_RADIUS_SHIP, PICK_RPX[i] + 8)
          : IS_HUB[i]
          ? Math.max(PICK_RADIUS_HUB, PICK_RPX[i] + 2)
          : Math.max(PICK_RADIUS_LEAF, PICK_RPX[i] + 6);
    const score = Math.sqrt(dx * dx + dy * dy) / r;
    if (score < bestScore) {
      bestScore = score;
      best = i;
    }
  }
  return best;
}

const clamp01 = (v: number) => (v < 0 ? 0 : v > 1 ? 1 : v);
/** smoothstep over a [gone, fully there] pair of view depths (mirrors the shaders' near fade). */
const nearFade = (range: [number, number], depth: number) => {
  const t = clamp01((depth - range[0]) / (range[1] - range[0]));
  return t * t * (3 - 2 * t);
};
const easeOut = (v: number) => 1 - Math.pow(1 - clamp01(v), 3);

interface SceneProps {
  focusCluster: number | null;
  activeNode: number | null;
  /** Hovered / keyboard-focused ship, and whether the whole fleet is highlighted. */
  activeShip: number | null;
  fleet: boolean;
  zoomTarget: number | null;
  zoomDist: number;
  pinned: boolean;
  pinnedNode: number | null;
  /** The ship the camera is flying alongside, if one is pinned. */
  chaseShip: number | null;
  /** The star is hovered or open, and whether it is open. */
  starActive: boolean;
  starPinned: boolean;
  /** The pointer (or the keyboard) is on a body: time slows so it can be caught. */
  hovering: boolean;
  /** One-shot: the stage has been properly visible, so the entrance may start. */
  entered: boolean;
  /** Current quality tier (React copy of GOV.tier, so the DPR cap can follow it). */
  tier: number;
  /** Governor → parent: step to a lower tier. */
  onTier: (tier: number) => void;
  /** Scene → parent: the DPR cap for this canvas size and tier. */
  onDprCap: (cap: number) => void;
  /** First frame has been drawn — the canvas can fade in. */
  onShown: () => void;
  /** Unrecoverable GPU failure (context lost and not restored) → cards. */
  onFail: () => void;
  /** Pilot: a scan finished, and the planet the ship is near changed (-1 = none). */
  onScanned: (body: number) => void;
  onNear: (cluster: number) => void;
  /** Bodies scanned so far (for the map). */
  scanned: ReadonlySet<number>;
}

function Scene({
  focusCluster,
  activeNode,
  activeShip,
  fleet,
  zoomTarget,
  zoomDist,
  pinned,
  pinnedNode,
  chaseShip,
  starActive,
  starPinned,
  hovering,
  entered,
  tier,
  onTier,
  onDprCap,
  onShown,
  onFail,
  onScanned,
  onNear,
  scanned,
}: SceneProps) {
  const gl = useThree((s) => s.gl);
  const scene = useThree((s) => s.scene);
  const camera = useThree((s) => s.camera);
  const size = useThree((s) => s.size);
  const dpr = useThree((s) => s.viewport.dpr);
  const parallax = useRef<THREE.Group>(null);
  const spin = useRef<THREE.Group>(null);
  const shown = useRef(false);

  // Follows the live DPR and stage size (browser zoom, monitor change, quality governor).
  useEffect(() => {
    SHARED.uDpr.value = dpr;
    SHARED.uResolution.value.set(size.width, size.height);
  }, [dpr, size.width, size.height]);

  // Warm-up: compile every program now, while the stage is still off-screen, and
  // start decoding the nebula plate and the surface maps. (No invalidate(): it
  // is a no-op while the frameloop is 'never'.)
  useEffect(() => {
    let alive = true;
    const done = () => {
      if (alive) WARM.compiled = true;
    };
    loadNebula();
    loadBodyTextures(gl.capabilities.getMaxAnisotropy());
    gl.compileAsync(scene, camera).then(done, done);
    return () => {
      alive = false;
    };
  }, [gl, scene, camera]);

  // Context loss: give the browser a moment to restore it, otherwise hand over
  // to the cards. Everything here re-uploads by itself, so a restored context just works.
  useEffect(() => {
    const el = gl.domElement;
    let timer: number | undefined;
    let lost = false;
    // Browsers do not restore a context while the tab is hidden, so the grace
    // period only runs while the page is visible; otherwise a GPU reset in a
    // background tab would strand the section on the cards until reload.
    const arm = () => {
      window.clearTimeout(timer);
      timer = undefined;
      if (lost && !document.hidden) timer = window.setTimeout(onFail, 1500);
    };
    const onLost = (e: Event) => {
      e.preventDefault();
      lost = true;
      arm();
    };
    const onRestored = () => {
      lost = false;
      arm();
    };
    el.addEventListener('webglcontextlost', onLost);
    el.addEventListener('webglcontextrestored', onRestored);
    document.addEventListener('visibilitychange', arm);
    return () => {
      el.removeEventListener('webglcontextlost', onLost);
      el.removeEventListener('webglcontextrestored', onRestored);
      document.removeEventListener('visibilitychange', arm);
      window.clearTimeout(timer);
      // Release this renderer's GPU caches for the shared module-scope objects;
      // they re-upload on next use, so a later remount starts clean.
      for (const obj of [NEBULA_MESH, STAR_POINTS, DUST_LINES, LINE_MESH, ...BODY_MESHES]) {
        obj.geometry.dispose();
        (obj.material as THREE.Material).dispose();
      }
      disposeNebulaTexture();
      disposeBodyTextures();
      resetSceneState();
    };
  }, [gl, onFail]);

  // DPR cap for this tier — one step lower again on very large canvases, where
  // the top DPR would mean more pixels than an integrated GPU fills at 60 fps.
  useEffect(() => {
    let cap = TIER_DPR[tier];
    if (tier < MAX_TIER && size.width * size.height * cap * cap > GOV_MAX_PIXELS) cap = TIER_DPR[tier + 1];
    onDprCap(cap);
  }, [tier, size.width, size.height, onDprCap]);

  // The planet that is open (or whose moon is) gets its 4K surface map.
  const detailCluster = pinned && zoomTarget !== null ? CLUSTER_OF[zoomTarget] : null;
  useEffect(() => {
    requestPlanetDetail(detailCluster);
  }, [detailCluster]);

  // Effect tiers: the lowest tier also drops the far star layer and the line glow skirt.
  useEffect(() => {
    setFarStars(tier < MAX_TIER);
    setLineSkirt(tier < MAX_TIER);
  }, [tier]);

  useFrame((state, delta) => {
    const dt = Math.min(delta, 0.05);
    SHARED.uTime.value += dt;

    if (!shown.current) {
      shown.current = true;
      onShown();
      // Entrance dolly: until the entrance has played, the camera waits further back.
      if (ENTER.t === 0) state.camera.position.setZ(HOME_Z + ENTER_DOLLY);
    }

    // ── Quality governor (raw delta: the clamp above would hide slow frames) ──
    GOV.sinceStep += delta;
    GOV.crawl = delta > GOV_GAP && delta <= GOV_PAUSE ? GOV.crawl + 1 : 0;
    if (GOV.crawl >= GOV_CRAWL_FRAMES && GOV.tier < MAX_TIER) {
      // Crawling: drop a tier without waiting for a window.
      GOV.crawl = 0;
      GOV.n = 0;
      GOV.skip = GOV_SKIP;
      GOV.tier++;
      GOV.sinceStep = 0;
      onTier(GOV.tier);
    } else if (delta > GOV_PAUSE) {
      // The loop was paused (scrolled away / tab hidden): start a fresh window.
      GOV.n = 0;
      GOV.skip = GOV_SKIP;
    } else if (delta > GOV_GAP) {
      // A one-off hitch (GC, another section mounting) says nothing about fill rate.
    } else if (GOV.skip > 0) {
      GOV.skip--;
    } else if (GOV.tier < MAX_TIER) {
      GOV.buf[GOV.n++] = delta;
      if (GOV.n === GOV_WINDOW) {
        GOV.n = 0;
        GOV.sorted.set(GOV.buf);
        GOV.sorted.sort();
        // "Slow" is relative to the display: a 30/40/48 Hz panel (or a capped
        // power mode) runs every frame above GOV_SLOW without being overloaded.
        if (GOV.sorted[0] > 0.002) GOV.fast = Math.min(GOV.fast, GOV.sorted[0]);
        const slow = Math.max(GOV_SLOW, GOV.fast * 1.4);
        if (GOV.sorted[GOV_WINDOW >> 1] > slow && GOV.sinceStep >= GOV_COOLDOWN) {
          GOV.tier++;
          GOV.sinceStep = 0;
          GOV.skip = GOV_SKIP;
          onTier(GOV.tier);
        }
      }
    }

    // ── Entrance (waits for the stage to be properly visible and shaders warm) ──
    if (!ENTER.done && entered && !WARM.ready) {
      WARM.wait += dt;
      if ((WARM.compiled && bodyTexturesSettled()) || WARM.wait > WARM_MAX_WAIT) WARM.ready = true;
    }
    updateBodyTextures(dt);
    if (!ENTER.done && entered && WARM.ready) {
      ENTER.t = Math.min(1, ENTER.t + dt / ENTER_SECONDS);
      if (ENTER.t >= 1) ENTER.done = true;
    }
    SHARED.uEnter.value = ENTER.t;
    const enterHub = easeOut((ENTER.t - 0.1) / 0.3);
    const enterLeaf = easeOut((ENTER.t - 0.5) / 0.4);
    const enterCraft = easeOut((ENTER.t - 0.7) / 0.3);

    // ── Orbit: drag inertia + a gentle idle sway round the star ──
    ORBIT.idle += dt;
    const flying = PILOT.on;
    const still = pinned || flying;
    const autoBlend = still ? 0 : clamp01((ORBIT.idle - 1.5) / 1.5);
    SWAY.t += dt * autoBlend;
    SWAY.v = SWAY_AMP * Math.sin(SWAY.t * SWAY_RATE);
    if (!ORBIT.dragging) {
      ORBIT.yaw += ORBIT.vYaw * dt;
      ORBIT.pitch = clampPitch(ORBIT.pitch + ORBIT.vPitch * dt);
      const damp = Math.exp(-dt * 2.4);
      ORBIT.vYaw *= damp;
      ORBIT.vPitch *= damp;
      // Past the soft limit: kill the inertia and spring back inside it.
      const total = ORBIT.yaw + SWAY.v;
      const over = total > YAW_LIMIT ? total - YAW_LIMIT : total < -YAW_LIMIT ? total + YAW_LIMIT : 0;
      if (over !== 0) {
        ORBIT.vYaw = 0;
        ORBIT.yaw -= over * (1 - Math.exp(-dt * 5));
      }
      // While idle the view eases back to its resting tilt. The turn round
      // the star stays where the visitor left it: every angle is a good one.
      if (ORBIT.idle > 2.5) ORBIT.pitch *= Math.exp(-dt * 0.6);
    }
    const yaw = ORBIT.yaw + SWAY.v;
    if (spin.current) spin.current.rotation.y = yaw;
    let tiltX = 0;
    let tiltY = 0;
    if (parallax.current) {
      const tx = ECLIPTIC_TILT + (still ? 0 : -state.pointer.y * 0.08) + ORBIT.pitch;
      const ty = still ? 0 : state.pointer.x * 0.1;
      const k = 1 - Math.exp(-dt * (pinned || ORBIT.dragging ? 8 : 2.5));
      parallax.current.rotation.x += (tx - parallax.current.rotation.x) * k;
      parallax.current.rotation.y += (ty - parallax.current.rotation.y) * k;
      tiltX = parallax.current.rotation.x;
      tiltY = parallax.current.rotation.y;
    }

    // ── Time: the visitor's control (pause / faster) is eased in ──
    const pace = SIM.warp * (hovering ? HOVER_RATE : pinned ? PINNED_RATE : 1);
    SIM.eased += (pace - SIM.eased) * (1 - Math.exp(-dt * 8));
    if (SIM.warp === 0 && SIM.eased < 0.01) SIM.eased = 0;
    const sim = dt * SIM.eased;
    SIM.t += sim;
    HELIO_CLOCK.t += sim;

    // ── Planets: each one's place on its ellipse round the star, from Kepler's
    // equation (with the relativistic turn of the ellipse itself). Everything
    // that hangs off a planet reads its centre from here on ──
    for (let c = 0; c < CLUSTER_COUNT; c++) {
      const cluster = CLUSTERS[c];
      helioState(PLANET_PHYSICS[cluster.planet], HELIO_CLOCK.t, cluster.center);
      PLANET_E[c] = HELIO.E;
      const [x, y, z] = cluster.center;
      const hub = CLUSTER_HUB[c] * 3;
      NODE_POSITIONS[hub] = x;
      NODE_POSITIONS[hub + 1] = y;
      NODE_POSITIONS[hub + 2] = z;
      setPlanetPosition(c, x, y, z);
      setClusterOrigin(c, x, y, z);
      const turn = PLANET_E[c] / TAU;
      setLineRange(PLANET_TRAIL_BASE + c, turn - PLANET_TRAIL * Math.min(1.5, SIM.eased), turn);
    }

    // ── Orbital motion: each system runs on its own clock, in slow motion
    // while it is in focus; each planet turns at its own day length ──
    for (let c = 0; c < CLUSTER_COUNT; c++) {
      const rate = focusCluster === c ? FOCUS_RATE : 1;
      CLUSTER_RATE[c] += (rate - CLUSTER_RATE[c]) * (1 - Math.exp(-dt * 3.5));
      CLUSTER_TIME[c] += sim * CLUSTER_RATE[c];
      DAY[c] += sim * PLANET_PHYSICS[CLUSTERS[c].planet].spinRate;
      // A globe the visitor has spun coasts to a stop.
      if (GRAB.cluster !== c) {
        SPIN[c] += SPIN_VEL[c] * dt;
        SPIN_VEL[c] *= Math.exp(-dt * 1.8);
      }
      setPlanetSpin(c, DAY[c] + SPIN[c]);
    }
    // Moons: Kepler's equation gives each one its place on its ellipse (the
    // planet at a focus), so it sweeps equal areas in equal times — quick at
    // periapsis, slow at apoapsis.
    for (let i = 0; i < NODE_COUNT; i++) {
      if (IS_HUB[i]) continue;
      const node = NODES[i];
      const c = CLUSTERS[node.cluster];
      const ring = node.orbit;
      const e = c.ecc[ring];
      const a = node.orbitRadius;
      const E = solveKepler(node.meanAnomaly + node.meanMotion * CLUSTER_TIME[node.cluster], e);
      MOON_E[i] = E;
      const along = a * (Math.cos(E) - e);
      const across = a * Math.sqrt(1 - e * e) * Math.sin(E);
      const p = c.periapsis[ring];
      const q = c.quarter[ring];
      const rx = p[0] * along + q[0] * across;
      const ry = p[1] * along + q[1] * across;
      const rz = p[2] * along + q[2] * across;
      const x = c.center[0] + rx;
      const y = c.center[1] + ry;
      const z = c.center[2] + rz;
      NODE_POSITIONS[i * 3] = x;
      NODE_POSITIONS[i * 3 + 1] = y;
      NODE_POSITIONS[i * 3 + 2] = z;
      setSmallPosition(MOON_SLOT[i], x, y, z);
      // The way to its planet: the moon keeps one face turned to it, and can
      // tell when it is in its shadow. The planet in turn knows where the moon
      // is, to carry its shadow.
      setSmallHeading(MOON_SLOT[i], -rx, -ry, -rz);
      setPlanetMoon(node.cluster, MOON_INDEX[i], rx / c.radius, ry / c.radius, rz / c.radius, NODE_RADIUS[i] / c.radius);
      // The trail is the arc the moon has just covered; it shortens as its
      // system slows down, and is gone while time is paused.
      const turn = E / TAU;
      const moonPace = Math.min(1.5, CLUSTER_RATE[node.cluster] * SIM.eased);
      setLineRange(TRAIL_OF_NODE[i], turn - MOON_TRAIL * moonPace * Math.sign(node.meanMotion), turn);
    }

    // ── Node glow + selection — active node white-hot, focused system lit, the
    // rest dimmed (harder when something is pinned, for a spotlight feel) ──
    const fNode = 1 - Math.exp(-dt * 9);
    const fSelect = 1 - Math.exp(-dt * 12);
    const dimTarget = pinned ? 0.26 : 0.2;
    for (let i = 0; i < NODE_COUNT; i++) {
      let target: number;
      if (activeNode === i) target = 1.65;
      else if (focusCluster === null) target = restIntensity(i) * (starPinned ? 0.5 : 1);
      else if (CLUSTER_OF[i] === focusCluster) target = IS_HUB[i] ? 1.1 : 0.9;
      else target = dimTarget;
      GLOW[i] += (target - GLOW[i]) * fNode;
      const select = activeNode === i ? (pinnedNode === i ? 1 : 0.6) : 0;
      SELECT[i] += (select - SELECT[i]) * fSelect;
      if (IS_HUB[i]) setBigState(1 + CLUSTER_OF[i], GLOW[i], SELECT[i]);
      else setSmallState(MOON_SLOT[i], GLOW[i], SELECT[i]);
    }

    // ── Satellites and the station ride with their planet's focus state ──
    for (let s = 0; s < SAT_COUNT; s++) {
      const sat = SATELLITES[s];
      const c = CLUSTERS[sat.cluster];
      const ang = sat.phase + sat.speed * SIM.t;
      const cs = Math.cos(ang);
      const sn = Math.sin(ang);
      const r = sat.radius;
      const dir = sat.speed < 0 ? -1 : 1;
      if (s === STATION_INDEX) {
        for (let k = 0; k < 3; k++) STATION_POS[k] = c.center[k] + (sat.u[k] * cs + sat.v[k] * sn) * r;
      }
      setSmallPosition(
        SAT_BASE + s,
        c.center[0] + (sat.u[0] * cs + sat.v[0] * sn) * r,
        c.center[1] + (sat.u[1] * cs + sat.v[1] * sn) * r,
        c.center[2] + (sat.u[2] * cs + sat.v[2] * sn) * r,
      );
      setSmallHeading(
        SAT_BASE + s,
        (sat.v[0] * cs - sat.u[0] * sn) * dir,
        (sat.v[1] * cs - sat.u[1] * sn) * dir,
        (sat.v[2] * cs - sat.u[2] * sn) * dir,
      );
      setSmallState(SAT_BASE + s, Math.min(GLOW[CLUSTER_HUB[sat.cluster]], 1), 0);
    }

    // ── Ships. Parked, a ship rides a low circular orbit round its planet.
    // When its window opens it plans a constant-thrust transit to where the
    // other planet WILL be, then flies it: burn, flip end over end at the
    // midpoint, brake, and slip into parking orbit there ──
    const fShip = 1 - Math.exp(-dt * 6);
    const fHead = 1 - Math.exp(-dt * 7);
    for (let s = 0; s < SHIP_COUNT; s++) {
      const ship = SHIPS[s];
      const chased = chaseShip === s;
      const active = activeShip === s || chased;
      const flight = FLIGHT[s];
      const o = s * 12;
      let px: number;
      let py: number;
      let pz: number;
      let hx: number;
      let hy: number;
      let hz: number;
      let curveT = 1;

      if (SHIP_STATE[s] === TRANSIT && HELIO_CLOCK.t - SHIP_T0[s] >= SHIP_LEG[s]) {
        // Arrived: the planet is where the plan said it would be.
        SHIP_STATE[s] = PARKED;
        SHIP_AT[s] = SHIP_TO[s];
        SHIP_PARK[s] = SHIP_ARRIVE[s];
        SHIP_TIMER[s] = DOCK_SECONDS;
      }

      if (SHIP_STATE[s] === PARKED) {
        const at = SHIP_AT[s];
        const c = CLUSTERS[at];
        SHIP_PARK[s] += sim * PARK_MOTION[at];
        const r = c.radius * PARK_AT[at];
        const cs = Math.cos(SHIP_PARK[s]);
        const sn = Math.sin(SHIP_PARK[s]);
        px = c.center[0] + (c.u[0] * cs + c.v[0] * sn) * r;
        py = c.center[1] + (c.u[1] * cs + c.v[1] * sn) * r;
        pz = c.center[2] + (c.u[2] * cs + c.v[2] * sn) * r;
        hx = -c.u[0] * sn + c.v[0] * cs;
        hy = -c.u[1] * sn + c.v[1] * cs;
        hz = -c.u[2] * sn + c.v[2] * cs;
        flight.progress = 1;
        flight.speed = 0;
        flight.mode = FLIGHT_DOCKED;
        flight.turn = 0;
        flight.thrust = 0;
        SHIP_TAU[s] = 1;
        SHIP_TIMER[s] -= sim;
        if (SHIP_TIMER[s] <= 0 && ENTER.done) {
          // Departure window: leave when the orbit is carrying the ship
          // towards its destination (or after a long wait, whatever the angle).
          const lane = LANES[ship.lane];
          const target = at === lane.a ? lane.b : lane.a;
          const tc = CLUSTERS[target].center;
          const dx = tc[0] - px;
          const dy = tc[1] - py;
          const dz = tc[2] - pz;
          const facing = (hx * dx + hy * dy + hz * dz) / (Math.hypot(dx, dy, dz) || 1);
          if (facing > 0.45 || SHIP_TIMER[s] < -40) planTransit(s, target, px, py, pz, hx, hy, hz);
        }
      } else {
        const tau = (HELIO_CLOCK.t - SHIP_T0[s]) / SHIP_LEG[s];
        flightAt(tau, flight);
        SHIP_TAU[s] = tau;
        const t = flight.progress;
        curveT = t;
        const k = 1 - t;
        const wa = k * k * k;
        const wb = 3 * k * k * t;
        const wc = 3 * k * t * t;
        const wd = t * t * t;
        px = wa * SHIP_CURVE[o] + wb * SHIP_CURVE[o + 3] + wc * SHIP_CURVE[o + 6] + wd * SHIP_CURVE[o + 9];
        py = wa * SHIP_CURVE[o + 1] + wb * SHIP_CURVE[o + 4] + wc * SHIP_CURVE[o + 7] + wd * SHIP_CURVE[o + 10];
        pz = wa * SHIP_CURVE[o + 2] + wb * SHIP_CURVE[o + 5] + wc * SHIP_CURVE[o + 8] + wd * SHIP_CURVE[o + 11];
        // Direction of travel = the curve's tangent.
        const da = 3 * k * k;
        const db = 6 * k * t;
        const dc = 3 * t * t;
        let tx = da * (SHIP_CURVE[o + 3] - SHIP_CURVE[o]) + db * (SHIP_CURVE[o + 6] - SHIP_CURVE[o + 3]) + dc * (SHIP_CURVE[o + 9] - SHIP_CURVE[o + 6]);
        let ty = da * (SHIP_CURVE[o + 4] - SHIP_CURVE[o + 1]) + db * (SHIP_CURVE[o + 7] - SHIP_CURVE[o + 4]) + dc * (SHIP_CURVE[o + 10] - SHIP_CURVE[o + 7]);
        let tz = da * (SHIP_CURVE[o + 5] - SHIP_CURVE[o + 2]) + db * (SHIP_CURVE[o + 8] - SHIP_CURVE[o + 5]) + dc * (SHIP_CURVE[o + 11] - SHIP_CURVE[o + 8]);
        const tl = Math.hypot(tx, ty, tz) || 1;
        tx /= tl;
        ty /= tl;
        tz /= tl;
        // The nose points along it while accelerating and against it while
        // braking (the engines always push against the motion they must shed);
        // in between the ship turns end over end, in the plane of the ecliptic.
        const turn = flight.turn * Math.PI;
        const ct = Math.cos(turn);
        const st = Math.sin(turn);
        const flat = Math.hypot(tx, tz) || 1;
        hx = tx * ct + (tz / flat) * st;
        hy = ty * ct;
        hz = tz * ct - (tx / flat) * st;
        // Special relativity: the ship's clock falls behind by 1 - sqrt(1 - v²/c²).
        SHIP_LAG[s] += lorentzLag(flight.speed * transitPeakKmS(SHIP_DIST[s])) * sim * HELIO_WARP;
      }

      SHIP_POS[s * 3] = px;
      SHIP_POS[s * 3 + 1] = py;
      SHIP_POS[s * 3 + 2] = pz;
      setSmallPosition(SHIP_BASE + s, px, py, pz);
      // The hull turns to its new attitude; it never snaps.
      const h = s * 3;
      let ex = SHIP_HEAD[h] + (hx - SHIP_HEAD[h]) * fHead;
      let ey = SHIP_HEAD[h + 1] + (hy - SHIP_HEAD[h + 1]) * fHead;
      let ez = SHIP_HEAD[h + 2] + (hz - SHIP_HEAD[h + 2]) * fHead;
      const el = Math.hypot(ex, ey, ez);
      if (el < 1e-3) {
        ex = hx;
        ey = hy;
        ez = hz;
      } else {
        ex /= el;
        ey /= el;
        ez /= el;
      }
      SHIP_HEAD[h] = ex;
      SHIP_HEAD[h + 1] = ey;
      SHIP_HEAD[h + 2] = ez;
      setSmallHeading(SHIP_BASE + s, ex, ey, ez);

      const glowTarget = active || fleet ? 1.5 : pinned ? 0.3 : focusCluster !== null ? 0.6 : 1;
      SHIP_GLOW[s] += (glowTarget - SHIP_GLOW[s]) * fShip;
      SHIP_SELECT[s] += ((chased ? 1 : active ? 0.7 : 0) - SHIP_SELECT[s]) * fSelect;
      setSmallState(SHIP_BASE + s, SHIP_GLOW[s], SHIP_SELECT[s], flight.thrust);

      // In transit: the route still to fly, dashed, and the wake just flown
      // (as long as the ship is fast). Parked: neither.
      const flying = SHIP_STATE[s] === TRANSIT ? 1 : 0;
      setLineRange(ROUTE_BASE + s, curveT, 1);
      setLineRange(WAKE_BASE + s, Math.max(0, curveT - WAKE_LENGTH * flight.speed), curveT);
      setLineIntensity(WAKE_BASE + s, 0.95 * Math.sqrt(flight.speed) * Math.min(SHIP_GLOW[s], 1.2) * enterCraft * flying);
      const routeTarget = flying * (active || fleet ? 0.8 : pinned || focusCluster !== null ? 0.12 : 0.4);
      LINE_INT[ROUTE_BASE + s] += (routeTarget - LINE_INT[ROUTE_BASE + s]) * fShip;
      setLineIntensity(ROUTE_BASE + s, LINE_INT[ROUTE_BASE + s] * enterCraft);
    }

    // ── The star flares while it is hovered or open, and dims a little while
    // something else is in focus ──
    const sunTarget = starActive ? 1.55 : pinned ? 0.4 : focusCluster !== null ? 0.7 : 1;
    SUN.glow += (sunTarget - SUN.glow) * (1 - Math.exp(-dt * 4));
    SUN.select += ((starPinned ? 1 : starActive ? 0.6 : 0) - SUN.select) * fSelect;
    setBigState(0, SUN.glow, SUN.select);

    // ── Domain glows follow the focus; switched off from tier 2 down ──
    const atmosOn = ATMOS_ENABLED && GOV.tier < 2 ? 1 : 0;
    GLOW_UNIFORMS.uAtmos.value += (atmosOn - GLOW_UNIFORMS.uAtmos.value) * (1 - Math.exp(-dt * 3));
    for (let c = 0; c <= CLUSTER_COUNT; c++) {
      let target: number;
      if (c === CLUSTER_COUNT) target = focusCluster === null ? 0.16 : 0.1;
      else if (focusCluster === null) target = 0.12;
      else target = focusCluster === c ? 0.26 : 0.03;
      ATMOS[c] += (target - ATMOS[c]) * (1 - Math.exp(-dt * 4));
      setGlow(c, ATMOS[c]);
    }

    // ── Line brightness mirrors the focus state ──
    const fLine = 1 - Math.exp(-dt * 8);
    const lineDim = pinned ? 0.03 : 0.06;
    for (let c = 0; c < CLUSTER_COUNT; c++) {
      for (let o = 0; o < 2; o++) {
        const line = ORBIT_BASE + c * 2 + o;
        let target: number;
        if (activeNode !== null && !IS_HUB[activeNode] && CLUSTER_OF[activeNode] === c && NODES[activeNode].orbit === o)
          target = 0.95;
        else if (focusCluster === null) target = 0.36;
        else target = focusCluster === c ? 0.62 : lineDim;
        LINE_INT[line] += (target - LINE_INT[line]) * fLine;
        setLineIntensity(line, LINE_INT[line]);
      }
    }
    for (let i = 0; i < NODE_COUNT; i++) {
      if (IS_HUB[i]) continue;
      setLineIntensity(TRAIL_OF_NODE[i], 0.7 * Math.min(GLOW[i], 1.2) * CLUSTER_RATE[CLUSTER_OF[i]] * enterLeaf);
    }
    // The planets' own orbits round the star, and the trails they leave on them.
    for (let c = 0; c < CLUSTER_COUNT; c++) {
      const line = PLANET_ORBIT_BASE + c;
      const target = starActive ? 0.5 : focusCluster === null ? 0.24 : focusCluster === c ? 0.42 : lineDim * 2;
      LINE_INT[line] += (target - LINE_INT[line]) * fLine;
      setLineIntensity(line, LINE_INT[line]);
      setLineIntensity(PLANET_TRAIL_BASE + c, 0.85 * Math.min(GLOW[CLUSTER_HUB[c]], 1.2) * enterHub);
    }

    // ── Camera: frame the pinned target in the left-centre third (the detail
    // card docks on the right); otherwise return home. The visitor's zoom
    // multiplies how close it sits in both cases ──
    const cam = state.camera as THREE.PerspectiveCamera;
    const aspect = size.width / size.height;
    const zoom = ZOOM.target;
    ZOOM.kick = Math.max(0, ZOOM.kick - dt);
    CLOSE.k = pinned && ZOOM.max > 1.01 ? clamp01((zoom - 1) / (ZOOM.max - 1)) : 0;
    // The outer orbit has to fit across the stage, and (the more the system is
    // tipped up towards a plan view, the taller it stands) down it as well.
    // Wide stages leave the left edge to the title and the controls: the
    // system stands a little right of the middle, and back enough to fit.
    const aside = aspect > 1.25 ? HOME_ASIDE : 0;
    const homeZ = Math.max(
      HOME_Z,
      (HALF_SPAN_X * FOCAL_F) / (aspect * (1 - aside)),
      HALF_SPAN_X * Math.sin(Math.min(Math.abs(tiltX), Math.PI / 2)) * FOCAL_F * SPAN_FIT,
    );
    let fogShift = homeZ / zoom - HOME_Z;
    // How far the camera was carried along with what it frames: not travel.
    let carryX = 0;
    let carryY = 0;
    let carryZ = 0;
    const framing = !flying && (zoomTarget !== null || chaseShip !== null || starPinned);
    if (flying && spin.current) {
      // ── Pilot: the camera is the ship ──
      FOLLOW.key = -2;
      spin.current.updateWorldMatrix(true, false);
      const toWorld = (i: number, x: number, y: number, z: number) => {
        PROJ_VEC.set(x, y, z).applyMatrix4(spin.current!.matrixWorld);
        BODIES.world[i * 3] = PROJ_VEC.x;
        BODIES.world[i * 3 + 1] = PROJ_VEC.y;
        BODIES.world[i * 3 + 2] = PROJ_VEC.z;
      };
      for (let i = 0; i < NODE_COUNT; i++) toWorld(i, NODE_POSITIONS[i * 3], NODE_POSITIONS[i * 3 + 1], NODE_POSITIONS[i * 3 + 2]);
      for (let s = 0; s < SHIP_COUNT; s++) toWorld(NODE_COUNT + s, SHIP_POS[s * 3], SHIP_POS[s * 3 + 1], SHIP_POS[s * 3 + 2]);
      toWorld(STAR_PICK, 0, 0, 0);
      toWorld(STATION_BODY, STATION_POS[0], STATION_POS[1], STATION_POS[2]);
      stepPilot(dt, BODIES, { onScanned });
      cam.position.set(PILOT.x, PILOT.y, PILOT.z);
      CAM_VEL.set(0, 0, 0);
      fogShift = -7;
      // Near a planet, its moons are named and its neighbours step back.
      let near = -1;
      let nearest = NEAR_RANGE;
      for (let c = 0; c < CLUSTER_COUNT; c++) {
        const h = CLUSTER_HUB[c] * 3;
        const d = Math.hypot(BODIES.world[h] - PILOT.x, BODIES.world[h + 1] - PILOT.y, BODIES.world[h + 2] - PILOT.z);
        // A planet already near has to be clearly left before it is dropped.
        if (d < nearest * (NEAR.cluster === c ? 1.15 : 1)) {
          near = c;
          nearest = d;
        }
      }
      if (near !== NEAR.cluster) {
        NEAR.cluster = near;
        onNear(near);
      }
    } else if (framing && spin.current) {
      if (starPinned) {
        PROJ_VEC.set(0, 0, 0);
      } else if (chaseShip !== null) {
        PROJ_VEC.set(SHIP_POS[chaseShip * 3], SHIP_POS[chaseShip * 3 + 1], SHIP_POS[chaseShip * 3 + 2]);
      } else {
        const i = zoomTarget as number;
        // Frame a moon part-way towards its planet so the system stays in shot
        // (a moon at the edge of its orbit would otherwise push the rest
        // off-stage); a close-up centres on the moon itself.
        const h = CLUSTER_HUB[CLUSTER_OF[i]];
        const w = IS_HUB[i] ? 1 : 0.62 + 0.38 * CLOSE.k;
        PROJ_VEC.set(
          NODE_POSITIONS[i * 3] * w + NODE_POSITIONS[h * 3] * (1 - w),
          NODE_POSITIONS[i * 3 + 1] * w + NODE_POSITIONS[h * 3 + 1] * (1 - w),
          NODE_POSITIONS[i * 3 + 2] * w + NODE_POSITIONS[h * 3 + 2] * (1 - w),
        );
      }
      spin.current.updateWorldMatrix(true, false);
      spin.current.localToWorld(PROJ_VEC);
      // Everything here moves. The camera is carried along with whatever it
      // frames, and the spring only has to close the distance that is left: on
      // its own it would trail a moving target by its speed times its own time
      // constant, and a ship at full burn would slide out of the frame.
      const followKey = starPinned ? STAR_PICK : chaseShip !== null ? NODE_COUNT + chaseShip : (zoomTarget as number);
      if (FOLLOW.key === followKey) {
        carryX = PROJ_VEC.x - FOLLOW.x;
        carryY = PROJ_VEC.y - FOLLOW.y;
        carryZ = PROJ_VEC.z - FOLLOW.z;
        cam.position.x += carryX;
        cam.position.y += carryY;
        cam.position.z += carryZ;
      }
      FOLLOW.key = followKey;
      FOLLOW.x = PROJ_VEC.x;
      FOLLOW.y = PROJ_VEC.y;
      FOLLOW.z = PROJ_VEC.z;
      const nx = -0.28;
      const ny = 0.04 * (1 - CLOSE.k);
      // Narrow stages keep a little more distance so the system clears the card.
      const dist = (zoomDist * Math.min(1.35, Math.max(1, 1.6 / aspect))) / zoom;
      CAM_TARGET.set(
        PROJ_VEC.x - (nx * dist * aspect) / FOCAL_F,
        PROJ_VEC.y - (ny * dist) / FOCAL_F,
        PROJ_VEC.z + dist,
      );
      fogShift = dist - CLEAR_DEPTH;
    } else {
      FOLLOW.key = -2;
      // Before the entrance the camera holds further back, then pushes in with it.
      const z = homeZ / zoom + (ENTER.t > 0 ? 0 : ENTER_DOLLY);
      // Zooming keeps the point under the pointer where it was.
      const travel = homeZ - homeZ / zoom;
      CAM_TARGET.set(
        (ZOOM.nx * aspect * travel - aside * aspect * z) / FOCAL_F,
        (ZOOM.ny * travel) / FOCAL_F - (HOME_DROP * z) / homeZ,
        z,
      );
      // Hovering a far system lifts the fog off it (last frame's depth is plenty).
      if (focusCluster !== null) {
        fogShift = Math.max(fogShift, PICK_DEPTH[CLUSTER_HUB[focusCluster]] - CLEAR_DEPTH);
      }
    }
    const camTime =
      ZOOM.kick > 0
        ? CAM_TIME_ZOOM
        : framing
          ? CAM_TIME_IN
          : ENTER.done
            ? CAM_TIME_OUT
            : CAM_TIME_ENTER;
    if (!flying) {
      springAxis('x', cam.position, CAM_TARGET.x, camTime, dt);
      springAxis('y', cam.position, CAM_TARGET.y, camTime, dt);
      springAxis('z', cam.position, CAM_TARGET.z, camTime, dt);
      // Out of the seat, the view straightens up again (the short way round).
      const level = Math.PI * 2 * Math.round(PILOT.yaw / (Math.PI * 2));
      const ease = 1 - Math.exp(-dt * 3.2);
      PILOT.yaw += (level - PILOT.yaw) * ease;
      PILOT.pitch -= PILOT.pitch * ease;
      PILOT.roll -= PILOT.roll * ease;
    }
    // Between the overview's long lens and the cockpit's wide one.
    PILOT.k += ((flying ? 1 : 0) - PILOT.k) * (1 - Math.exp(-dt * 2.6));
    if (!flying && PILOT.k < 0.002) PILOT.k = 0;
    cam.rotation.set(PILOT.pitch, PILOT.yaw, PILOT.roll, 'YXZ');
    const fov = FOV + (PILOT_FOV - FOV) * PILOT.k;
    if (Math.abs(fov - cam.fov) > 1e-3) {
      cam.fov = fov;
      cam.updateProjectionMatrix();
    }
    // ── Dust streaks past whenever the camera really travels: a pilot at
    // speed, or the jump from one body to the next ──
    if (TRAVEL.seen && ENTER.done && dt > 0) {
      const f = 1 - Math.exp(-dt * 14);
      TRAVEL.vx += ((cam.position.x - TRAVEL.x - carryX) / dt - TRAVEL.vx) * f;
      TRAVEL.vy += ((cam.position.y - TRAVEL.y - carryY) / dt - TRAVEL.vy) * f;
      TRAVEL.vz += ((cam.position.z - TRAVEL.z - carryZ) / dt - TRAVEL.vz) * f;
    }
    TRAVEL.seen = true;
    TRAVEL.x = cam.position.x;
    TRAVEL.y = cam.position.y;
    TRAVEL.z = cam.position.z;
    updateDust(cam.position, TRAVEL.vx, TRAVEL.vy, TRAVEL.vz, 0.34 * PILOT.k);

    // ── Click shockwave: a new pin sends one ripple out through the system ──
    const pinKey = starPinned ? STAR_PICK : chaseShip !== null ? -1 : (zoomTarget ?? -1);
    if (pinKey !== PING.last) {
      PING.last = pinKey;
      if (pinKey === STAR_PICK) {
        SHARED.uPing.value.set(0, 0, 0, 0);
        PING.t = 0.001;
      } else if (pinKey >= 0) {
        SHARED.uPing.value.set(
          NODE_POSITIONS[pinKey * 3],
          NODE_POSITIONS[pinKey * 3 + 1],
          NODE_POSITIONS[pinKey * 3 + 2],
          0,
        );
        PING.t = 0.001;
      }
    }
    if (PING.t > 0) {
      PING.t += dt / PING_SECONDS;
      if (PING.t >= 1) PING.t = 0;
      SHARED.uPing.value.w = PING.t;
    }
    // Refresh matrixWorld(+Inverse) now: the projection below must use this
    // frame's camera, not the one from the previous render.
    cam.updateMatrixWorld();

    // ── Depth: the fog ramp follows what the camera frames; stars drift with
    // the orbit, the tilt and the camera so the planes separate ──
    FOG.shift += (fogShift - FOG.shift) * (1 - Math.exp(-dt * 4));
    SHARED.uFogNear.value = FOG_NEAR + FOG.shift;
    SHARED.uFogFar.value = FOG_FAR + FOG.shift;
    STAR_DRIFT.set(
      yaw * 0.16 + tiltY * 0.3 + cam.position.x * 0.02,
      -tiltX * 0.3 + cam.position.y * 0.02,
      (homeZ - cam.position.z) * 0.012,
    );
    const lookX = Math.tan(((PILOT_FOV / 2) * Math.PI) / 180) * aspect;
    STAR_LOOK.set(-PILOT.yaw / lookX, (PILOT.pitch / lookX) * aspect);
    updateNebula(dt, pinned && !flying ? 0.6 : 0.95, 1 - PILOT.k);

    // ── Project everything to CSS px (feeds the picker, the labels and the
    // draw order), then place the labels. Planets are always labelled; moons
    // only while their system is focused (or the moon itself is active), so the
    // field stays legible ──
    if (!spin.current) return;
    spin.current.updateWorldMatrix(true, false);
    MODEL_VIEW.multiplyMatrices(cam.matrixWorldInverse, spin.current.matrixWorld);
    const pe = cam.projectionMatrix.elements;
    VIEW.w = size.width;
    VIEW.h = size.height;
    VIEW.p0 = pe[0];
    VIEW.p5 = pe[5];
    VIEW.p8 = pe[8];
    VIEW.p9 = pe[9];
    const pxPerUnit = pe[5] * size.height * 0.5;
    const interactive = !ORBIT.dragging;

    // The star lights everything: hand its view-space position to the shaders.
    const mve = MODEL_VIEW.elements;
    SHARED.uSunView.value.set(mve[12], mve[13], mve[14]);

    // Large bodies first: their footprints decide which small bodies they cover.
    project(0, 0, 0);
    BIG_DEPTH[0] = PROJ.depth;
    BIG_X[0] = PROJ.x;
    BIG_Y[0] = PROJ.y;
    BIG_R[0] = PROJ.front ? (SUN_RADIUS * pxPerUnit) / PROJ.depth : 0;
    {
      const nearK = PROJ.front ? nearFade(NEAR_FADE_BIG, PROJ.depth) : 0;
      SCREEN[STAR_PICK * 3] = PROJ.x;
      SCREEN[STAR_PICK * 3 + 1] = PROJ.y;
      SCREEN[STAR_PICK * 3 + 2] = PROJ.front && nearK > 0.5 && enterHub > 0.5 ? 1 : 0;
      PICK_DEPTH[STAR_PICK] = PROJ.depth;
      PICK_RPX[STAR_PICK] = BIG_R[0];
      // Its label: the name, above the corona's bright skirt and its reticle.
      let opacity = !PROJ.front ? 0 : ORBIT.dragging ? 0.5 : starActive ? 1 : focusCluster !== null || pinned ? 0.3 : 0.92;
      opacity *= enterHub * nearK;
      const half = LBL_W[STAR_PICK] / 2;
      const ax = Math.max(STAGE_PAD + half, Math.min(size.width - STAGE_PAD - half, PROJ.x));
      let ay = PROJ.y - BIG_R[0] * 1.5 - 8;
      // Its name follows the star off the top of the stage, unless it is the star that is open.
      if (starPinned) ay = Math.max(ay, HUB_LABEL_H + 14);
      else if (ay - HUB_LABEL_H < TOP_BAND - 12 || PROJ.x < 0 || PROJ.x > size.width) opacity = 0;
      // In the overview a planet passing behind the name would tangle with it:
      // the name hangs below the star until the planet has moved on (the
      // planets' places on screen are last frame's, which is near enough).
      const usual = ay;
      if (focusCluster === null && !pinned) {
        const onPlanet = (y: number) => {
          for (let b = 1; b <= CLUSTER_COUNT; b++) {
            const r = BIG_R[b];
            if (ax - half < BIG_X[b] + r && ax + half > BIG_X[b] - r && y - HUB_LABEL_H < BIG_Y[b] + r && y > BIG_Y[b] - r) return true;
          }
          return false;
        };
        const below = PROJ.y + BIG_R[0] * 1.5 + 8 + HUB_LABEL_H;
        if (onPlanet(ay)) {
          if (!onPlanet(below)) ay = below;
          else {
            // Planets on both sides: step above the highest one in the way (and
            // the room its own name takes), or go unnamed if that is off stage.
            let top = ay;
            for (let b = 1; b <= CLUSTER_COUNT; b++) {
              const r = BIG_R[b];
              if (ax - half < BIG_X[b] + r && ax + half > BIG_X[b] - r && BIG_Y[b] < PROJ.y) {
                top = Math.min(top, BIG_Y[b] - r * HUB_LABEL_CLEAR - HUB_LABEL_H - 14);
              }
            }
            if (top - HUB_LABEL_H >= TOP_BAND - 12 && !onPlanet(top)) ay = top;
            else opacity = 0;
          }
        }
      }
      const starShift = ay - usual;
      STAR_SHIFT.v = opacity > 0 ? STAR_SHIFT.v + (starShift - STAR_SHIFT.v) * (1 - Math.exp(-dt * 9)) : starShift;
      if (ay > size.height - LEGEND_BAND) opacity = 0;
      STAR_DISC.x = PROJ.x;
      STAR_DISC.y = PROJ.y;
      STAR_DISC.r = PROJ.front && nearK > 0.5 ? BIG_R[0] * 1.12 : 0;
      STAR_LABEL.on = opacity > 0;
      STAR_LABEL.left = ax - half - LABEL_GAP;
      STAR_LABEL.right = ax + half + LABEL_GAP;
      STAR_LABEL.top = ay - HUB_LABEL_H - LABEL_GAP;
      STAR_LABEL.bottom = ay + LABEL_GAP;
      if (opacity > 0 && CARD.on) {
        const left = ax - half;
        const top = ay - HUB_LABEL_H;
        if (left < CARD.right && left + LBL_W[STAR_PICK] > CARD.left && top < CARD.bottom && ay > CARD.top) opacity = 0;
      }
      writeLabel(STAR_PICK, opacity, interactive, ANCHOR_ABOVE, ax, usual + STAR_SHIFT.v);
    }
    for (let c = 0; c < CLUSTER_COUNT; c++) {
      const cluster = CLUSTERS[c];
      project(cluster.center[0], cluster.center[1], cluster.center[2]);
      BIG_DEPTH[1 + c] = PROJ.depth;
      BIG_X[1 + c] = PROJ.x;
      BIG_Y[1 + c] = PROJ.y;
      // A planet the camera is flying through has faded out: it covers nothing.
      BIG_R[1 + c] =
        PROJ.front && PROJ.depth > NEAR_FADE_BIG[0]
          ? (cluster.radius * PLANET_COVER[cluster.planet] * pxPerUnit) / PROJ.depth
          : 0;
      AXIS_UP[c] = mve[1] * cluster.axis[0] + mve[5] * cluster.axis[1] + mve[9] * cluster.axis[2] < 0 ? -1 : 1;
    }

    for (let s = 0; s < SAT_COUNT; s++) {
      const sat = SATELLITES[s];
      const c = CLUSTERS[sat.cluster];
      const ang = sat.phase + sat.speed * SIM.t;
      const cs = Math.cos(ang) * sat.radius;
      const sn = Math.sin(ang) * sat.radius;
      project(
        c.center[0] + sat.u[0] * cs + sat.v[0] * sn,
        c.center[1] + sat.u[1] * cs + sat.v[1] * sn,
        c.center[2] + sat.u[2] * cs + sat.v[2] * sn,
      );
      SMALL_DEPTH[SAT_BASE + s] = PROJ.depth;
      SMALL_BEHIND[SAT_BASE + s] = PROJ.front ? coveredByBig(PROJ.x, PROJ.y, PROJ.depth, 2) : 0;
      if (s === STATION_INDEX) {
        STATION_SCREEN.x = PROJ.x;
        STATION_SCREEN.y = PROJ.y;
        STATION_SCREEN.r = PROJ.front ? (0.2 * pxPerUnit) / PROJ.depth : 0;
        STATION_SCREEN.on = PROJ.front === 1;
      }
    }

    let sweep = 0;
    let waiting = 0;
    let hubBoxes = 0;
    const fName = 1 - Math.exp(-dt * 9);
    for (let i = 0; i < NODE_COUNT; i++) {
      project(NODE_POSITIONS[i * 3], NODE_POSITIONS[i * 3 + 1], NODE_POSITIONS[i * 3 + 2]);
      const depth = PROJ.depth;
      const inFront = PROJ.front === 1;
      const sx = PROJ.x;
      const sy = PROJ.y;
      const rPx = inFront ? (NODE_RADIUS[i] * pxPerUnit) / depth : 0;
      const isHub = IS_HUB[i] === 1;
      // How much of the body is left this close to the camera (1 = all of it).
      const nearK = inFront ? nearFade(isHub ? NEAR_FADE_BIG : NEAR_FADE_SMALL, depth) : 0;
      // A moon behind its planet's disc cannot be picked (planets precede their
      // moons in NODES, so the planet's projection is already fresh here).
      let pickable = inFront && nearK > 0.5;
      let eclipsed = false;
      if (pickable && !isHub) {
        const h = CLUSTER_HUB[CLUSTER_OF[i]];
        if (depth > PICK_DEPTH[h] && Math.hypot(sx - SCREEN[h * 3], sy - SCREEN[h * 3 + 1]) < PICK_RPX[h]) {
          pickable = false;
          eclipsed = true;
        }
      }
      SCREEN[i * 3] = sx;
      SCREEN[i * 3 + 1] = sy;
      SCREEN[i * 3 + 2] = pickable ? 1 : 0;
      PICK_DEPTH[i] = depth;
      PICK_RPX[i] = rPx;
      if (!isHub) {
        SMALL_DEPTH[MOON_SLOT[i]] = depth;
        SMALL_BEHIND[MOON_SLOT[i]] = inFront ? coveredByBig(sx, sy, depth, rPx) : 0;
      }

      if (!LABEL_ELS[i]) continue;
      const onStage = sx > -rPx && sx < size.width + rPx && sy > -rPx && sy < size.height + rPx;
      const inFocus = focusCluster === null || CLUSTER_OF[i] === focusCluster;
      let opacity: number;
      if (!inFront || ORBIT.dragging) opacity = isHub && inFront ? 0.5 : 0;
      else if (i === activeNode) opacity = 1;
      else if (isHub) opacity = inFocus ? 0.95 : 0.3;
      else opacity = focusCluster !== null && inFocus ? 0.9 : 0;
      opacity *= (isHub ? enterHub : enterLeaf) * nearK;
      // A moon behind its planet takes its name with it (it would float on the globe).
      if (eclipsed && i !== activeNode) opacity = 0;
      // So does a body that has left the stage.
      if (!onStage && i !== activeNode) opacity = 0;
      // Depth cue: labels on the far side recede with their bodies — but never the
      // active one, nor the focused system's (those must stay fully legible).
      if (i !== activeNode && opacity > 0 && CLUSTER_OF[i] !== focusCluster) {
        const near = (depthFade(depth) - FOG_FLOOR) / (1 - FOG_FLOOR);
        opacity *= (isHub ? 0.62 : 0.55) + (isHub ? 0.38 : 0.45) * near;
      }

      // Anchor: planets carry their label above the globe, hugging it at every
      // zoom. Moons hang theirs on their outward side (away from the planet), so
      // labels fan out around the system instead of piling up. Both always sit
      // clear of the selection reticle, selected or not: a label that stepped
      // aside on hover would slide out from under the pointer.
      let mode = ANCHOR_ABOVE;
      let ax = sx;
      let ay = sy;
      if (isHub) {
        const c = CLUSTER_OF[i];
        ay = sy - rPx * HUB_LABEL_CLEAR - 6;
        // In a close-up the globe in focus outgrows the stage: its label stays
        // on it. Any other planet whose label would leave the top goes unnamed.
        if (c === focusCluster) ay = Math.max(ay, HUB_LABEL_H + 14);
        else if (ay - HUB_LABEL_H < TOP_BAND - 12) opacity = 0;
        const usual = ay;
        const half = LBL_W[i] / 2 + LABEL_GAP;
        // In the overview the planets pass in front of the star and of each
        // other. A name that would land on the star, on its name or on another
        // planet's hangs below its own planet instead...
        if (focusCluster === null && !pinned && nameBlocked(sx, half, ay, hubBoxes)) {
          const below = sy + rPx * HUB_LABEL_CLEAR + 6 + HUB_LABEL_H;
          if (!nameBlocked(sx, half, below, hubBoxes)) ay = below;
        }
        // ...and failing that, steps above the earlier planet's name.
        for (let b = 0; b < hubBoxes; b++) {
          if (sx - half < HUB_BOX[b * 4 + 1] && sx + half > HUB_BOX[b * 4] && ay - HUB_LABEL_H < HUB_BOX[b * 4 + 3] && ay > HUB_BOX[b * 4 + 2]) {
            ay = HUB_BOX[b * 4 + 2] - LABEL_GAP;
          }
        }
        if (opacity > 0) {
          HUB_BOX[hubBoxes * 4] = sx - half;
          HUB_BOX[hubBoxes * 4 + 1] = sx + half;
          HUB_BOX[hubBoxes * 4 + 2] = ay - HUB_LABEL_H;
          HUB_BOX[hubBoxes * 4 + 3] = ay;
          hubBoxes++;
        }
        // It glides to its new place; it does not jump there.
        const shift = ay - usual;
        HUB_SHIFT[c] = opacity > 0 ? HUB_SHIFT[c] + (shift - HUB_SHIFT[c]) * fName : shift;
        ay = usual + HUB_SHIFT[c];
      } else {
        const h = CLUSTER_HUB[CLUSTER_OF[i]] * 3;
        const dx = sx - SCREEN[h];
        const dy = sy - SCREEN[h + 1];
        // A selected moon carries a reticle at 2.3 radii.
        const gap = rPx * 2.6 + 6;
        if (Math.abs(dx) >= Math.abs(dy)) {
          mode = dx >= 0 ? ANCHOR_RIGHT : ANCHOR_LEFT;
          ax = dx >= 0 ? sx + gap : sx - gap;
        } else {
          mode = dy >= 0 ? ANCHOR_BELOW : ANCHOR_ABOVE;
          ay = dy >= 0 ? sy + gap : sy - gap;
        }
        // A moon low in a close-up would hang its label in the legend's band,
        // where it has to be hidden: carry it on the moon's side instead, so a
        // focused system never shows an unnamed moon.
        if (mode === ANCHOR_BELOW && ay + LEAF_LABEL_H > size.height - LEGEND_BAND) {
          mode = dx >= 0 ? ANCHOR_RIGHT : ANCHOR_LEFT;
          ax = dx >= 0 ? sx + gap : sx - gap;
          ay = sy;
        }
      }

      const w = LBL_W[i];
      const hgt = isHub ? HUB_LABEL_H : LEAF_LABEL_H;
      // Keep the whole label on the stage (a close-up pushes outer moons to its edge).
      if (opacity > 0) {
        const left = labelLeft(mode, ax, w);
        if (left < STAGE_PAD) ax += STAGE_PAD - left;
        else if (left + w > size.width - STAGE_PAD) ax -= left + w - (size.width - STAGE_PAD);
      }
      // A label that drifts into the legend's band (a close-up can push a
      // neighbouring system down there) would ghost behind the chips: hide it.
      if (i !== activeNode && labelTop(mode, ay, hgt) + hgt > size.height - LEGEND_BAND) opacity = 0;
      // So would one in the strip at the top, where the scene has faded out.
      if (!isHub && i !== activeNode && labelTop(mode, ay, hgt) < TOP_BAND) opacity = 0;
      // Anything that would sit under the pinned detail card is hidden.
      if (opacity > 0 && CARD.on) {
        const left = labelLeft(mode, ax, w);
        const top = labelTop(mode, ay, hgt);
        if (left < CARD.right && left + w > CARD.left && top < CARD.bottom && top + hgt > CARD.top) {
          opacity = 0;
        }
      }
      // A planet's name out of focus gives way to the star's.
      if (isHub && opacity > 0 && STAR_LABEL.on && i !== activeNode && CLUSTER_OF[i] !== focusCluster) {
        const left = labelLeft(mode, ax, w);
        const top = labelTop(mode, ay, hgt);
        if (left < STAR_LABEL.right && left + w > STAR_LABEL.left && top < STAR_LABEL.bottom && top + hgt > STAR_LABEL.top) {
          opacity = 0;
        }
      }
      // The focused system's moon labels go through the collision pass below.
      if (!isHub && opacity > 0 && CLUSTER_OF[i] === focusCluster && sweep < SWEEP_MAX) {
        SW_I[sweep] = i;
        SW_MODE[sweep] = mode;
        SW_X[sweep] = ax;
        SW_TOP[sweep] = labelTop(mode, ay, hgt);
        SW_OP[sweep] = opacity;
        SW_ORDER[sweep] = sweep;
        sweep++;
        continue;
      }
      // Another system's planet label is written after that pass: it gives way
      // to the focused moons' labels instead of ghosting underneath them.
      if (isHub && opacity > 0 && focusCluster !== null && CLUSTER_OF[i] !== focusCluster && i !== activeNode) {
        HUB_WAIT_I[waiting] = i;
        HUB_WAIT_OP[waiting] = opacity;
        HUB_WAIT_X[waiting] = ax;
        HUB_WAIT_Y[waiting] = ay;
        waiting++;
        continue;
      }
      writeLabel(i, opacity, interactive, mode, ax, ay);
    }

    let shipBoxes = 0;
    // ── Ships: projection, pick target and the label that names the project ──
    for (let s = 0; s < SHIP_COUNT; s++) {
      const ship = SHIPS[s];
      project(SHIP_POS[s * 3], SHIP_POS[s * 3 + 1], SHIP_POS[s * 3 + 2]);
      const p = NODE_COUNT + s;
      const inFront = PROJ.front === 1;
      // On-screen half-length of the hull.
      const rPx = inFront ? Math.max(SHIP_MIN_PX, (ship.size * pxPerUnit) / PROJ.depth) : 0;
      const nearK = inFront ? nearFade(NEAR_FADE_SMALL, PROJ.depth) : 0;
      SCREEN[p * 3] = PROJ.x;
      SCREEN[p * 3 + 1] = PROJ.y;
      SCREEN[p * 3 + 2] = inFront && nearK > 0.5 && enterCraft > 0.5 ? 1 : 0;
      PICK_DEPTH[p] = PROJ.depth;
      PICK_RPX[p] = rPx;
      SMALL_DEPTH[SHIP_BASE + s] = PROJ.depth;
      SMALL_BEHIND[SHIP_BASE + s] = inFront ? coveredByBig(PROJ.x, PROJ.y, PROJ.depth, rPx) : 0;

      let opacity = !inFront || ORBIT.dragging ? 0 : activeShip === s || chaseShip === s ? 1 : fleet ? 0.92 : 0;
      opacity *= nearK;
      // Above the hull, clear of its reticle (1.55 half-lengths)...
      const usual = PROJ.y - rPx * 1.7 - 6;
      let ay = usual;
      const half = LBL_W[p] / 2;
      const ax = Math.max(STAGE_PAD + half, Math.min(size.width - STAGE_PAD - half, PROJ.x));
      // ...unless that lands on the star, on a planet's name or on another
      // ship's (a parked ship sits right by its planet, and the fleet is named
      // all at once): then below the hull, then further out either way.
      const reach = half + LABEL_GAP;
      const taken = (y: number) => {
        if (nameBlocked(ax, reach, y, hubBoxes)) return true;
        for (let b = 0; b < shipBoxes; b++) {
          if (ax - reach < SHIP_BOX[b * 4 + 1] && ax + reach > SHIP_BOX[b * 4] && y - LEAF_LABEL_H < SHIP_BOX[b * 4 + 3] && y > SHIP_BOX[b * 4 + 2]) {
            return true;
          }
        }
        return false;
      };
      if (taken(ay)) {
        const step = LEAF_LABEL_H + LABEL_GAP;
        const below = PROJ.y + rPx * 1.7 + 6 + LEAF_LABEL_H;
        for (let k = 0; k < 5; k++) {
          if (!taken(below + k * step)) {
            ay = below + k * step;
            break;
          }
          if (!taken(usual - (k + 1) * step)) {
            ay = usual - (k + 1) * step;
            break;
          }
        }
      }
      if (opacity > 0) {
        SHIP_BOX[shipBoxes * 4] = ax - reach;
        SHIP_BOX[shipBoxes * 4 + 1] = ax + reach;
        SHIP_BOX[shipBoxes * 4 + 2] = ay - LEAF_LABEL_H;
        SHIP_BOX[shipBoxes * 4 + 3] = ay;
        shipBoxes++;
      }
      // The name glides to its new place.
      const shift = ay - usual;
      SHIP_SHIFT[s] = opacity > 0 ? SHIP_SHIFT[s] + (shift - SHIP_SHIFT[s]) * fName : shift;
      ay = usual + SHIP_SHIFT[s];
      if (opacity > 0 && CARD.on) {
        const left = ax - half;
        const top = ay - LEAF_LABEL_H;
        if (left < CARD.right && left + LBL_W[p] > CARD.left && top < CARD.bottom && ay > CARD.top) opacity = 0;
      }
      writeLabel(p, opacity * enterCraft, interactive, ANCHOR_ABOVE, ax, ay);
    }

    // ── Moon-label collision pass (focused system only, ≤ 9 labels) ──
    // Labels above the planet are pushed further up (the planet's own label is
    // their first obstacle), labels below it further down — always away from it.
    if (sweep > 0 && focusCluster !== null) {
      const labelEase = 1 - Math.exp(-dt * 14);
      const step = LEAF_LABEL_H + LABEL_GAP;
      const hub = CLUSTER_HUB[focusCluster];
      const hubY = SCREEN[hub * 3 + 1];
      const hubOn = LBL_Q[hub] > 0;
      const hLeft = labelLeft(LBL_MODE[hub], LBL_X[hub], LBL_W[hub]) - LABEL_GAP;
      const hRight = hLeft + LBL_W[hub] + LABEL_GAP * 2;
      const hTop = labelTop(LBL_MODE[hub], LBL_Y[hub], HUB_LABEL_H);
      // Order top-to-bottom (insertion sort — no allocation, n ≤ 9).
      for (let a = 0; a < sweep; a++) SW_UP[a] = SW_TOP[a] + LEAF_LABEL_H / 2 < hubY ? 1 : 0;
      for (let a = 1; a < sweep; a++) {
        const o = SW_ORDER[a];
        let k = a - 1;
        while (k >= 0 && SW_TOP[SW_ORDER[k]] > SW_TOP[o]) {
          SW_ORDER[k + 1] = SW_ORDER[k];
          k--;
        }
        SW_ORDER[k + 1] = o;
      }
      // Below the planet: top-to-bottom, each label drops under any earlier one it overlaps.
      for (let a = 0; a < sweep; a++) {
        const j = SW_ORDER[a];
        if (SW_UP[j]) continue;
        const wj = LBL_W[SW_I[j]];
        const left = labelLeft(SW_MODE[j], SW_X[j], wj);
        for (let c = 0; c < a; c++) {
          const k = SW_ORDER[c];
          if (SW_UP[k]) continue;
          const kLeft = labelLeft(SW_MODE[k], SW_X[k], LBL_W[SW_I[k]]);
          if (left >= kLeft + LBL_W[SW_I[k]] + LABEL_GAP || left + wj + LABEL_GAP <= kLeft) continue;
          if (SW_TOP[j] < SW_TOP[k] + step) SW_TOP[j] = SW_TOP[k] + step;
        }
      }
      // Above the planet: bottom-to-top, each label rises over the planet's label
      // and any earlier (lower) one it overlaps.
      for (let a = sweep - 1; a >= 0; a--) {
        const j = SW_ORDER[a];
        if (!SW_UP[j]) continue;
        const wj = LBL_W[SW_I[j]];
        const left = labelLeft(SW_MODE[j], SW_X[j], wj);
        if (hubOn && left < hRight && left + wj > hLeft && SW_TOP[j] + step > hTop) {
          SW_TOP[j] = hTop - step;
        }
        for (let c = sweep - 1; c > a; c--) {
          const k = SW_ORDER[c];
          if (!SW_UP[k]) continue;
          const kLeft = labelLeft(SW_MODE[k], SW_X[k], LBL_W[SW_I[k]]);
          if (left >= kLeft + LBL_W[SW_I[k]] + LABEL_GAP || left + wj + LABEL_GAP <= kLeft) continue;
          if (SW_TOP[j] + step > SW_TOP[k]) SW_TOP[j] = SW_TOP[k] - step;
        }
      }
      for (let j = 0; j < sweep; j++) {
        // A label the pass pushed down into the legend's band is dropped.
        if (SW_I[j] !== activeNode && SW_TOP[j] + LEAF_LABEL_H > size.height - LEGEND_BAND) SW_OP[j] = 0;
        if (SW_I[j] !== activeNode && SW_TOP[j] < TOP_BAND) SW_OP[j] = 0;
        // The system keeps turning (slowly), so a label's side of its moon
        // changes now and then: it glides to its new place instead of jumping.
        const i = SW_I[j];
        let left = labelLeft(SW_MODE[j], SW_X[j], LBL_W[i]);
        let top = SW_TOP[j];
        if (LBL_Q[i] > 0 && LBL_MODE[i] === ANCHOR_CORNER) {
          const dx = left - LBL_X[i];
          const dy = top - LBL_Y[i];
          if (dx * dx + dy * dy < 240 * 240) {
            left = LBL_X[i] + dx * labelEase;
            top = LBL_Y[i] + dy * labelEase;
          }
        }
        writeLabel(i, SW_OP[j], interactive, ANCHOR_CORNER, left, top);
      }
    }
    for (let a = 0; a < waiting; a++) {
      const i = HUB_WAIT_I[a];
      const left = HUB_WAIT_X[a] - LBL_W[i] / 2 - LABEL_GAP;
      const right = left + LBL_W[i] + LABEL_GAP * 2;
      const top = HUB_WAIT_Y[a] - HUB_LABEL_H - LABEL_GAP;
      const bottom = HUB_WAIT_Y[a] + LABEL_GAP;
      let opacity = HUB_WAIT_OP[a];
      for (let j = 0; j < sweep && opacity > 0; j++) {
        if (SW_OP[j] <= 0) continue;
        const jLeft = labelLeft(SW_MODE[j], SW_X[j], LBL_W[SW_I[j]]);
        if (jLeft < right && jLeft + LBL_W[SW_I[j]] > left && SW_TOP[j] < bottom && SW_TOP[j] + LEAF_LABEL_H > top) {
          opacity = 0;
        }
      }
      writeLabel(i, opacity, interactive, ANCHOR_ABOVE, HUB_WAIT_X[a], HUB_WAIT_Y[a]);
    }

    // ── Cockpit ──
    if (flying) {
      const t = PILOT.target;
      const at =
        t === STATION_BODY || t < 0
          ? STATION_SCREEN
          : { x: SCREEN[t * 3], y: SCREEN[t * 3 + 1], r: PICK_RPX[t], on: PICK_DEPTH[t] > 0.2 };
      drawHud(dt, at, t >= 0 ? bodyName(t) : '', AU_PER_UNIT, {
        orbits: MAP_ORBITS,
        colors: MAP_COLORS,
        planets: CLUSTER_HUB,
        world: BODIES.world,
        scanned,
      });
    }

    // ── Live readouts of whatever is open, a few times a second ──
    READOUT.t += dt;
    if (READOUT.t >= READOUT_INTERVAL) {
      READOUT.t = 0;
      if (pinnedNode !== null && !IS_HUB[pinnedNode]) {
        const node = NODES[pinnedNode];
        const c = CLUSTERS[node.cluster];
        const physics = PLANET_PHYSICS[c.planet];
        const aRadii = node.orbitRadius / c.radius;
        const rRadii = aRadii * orbitRadius(MOON_E[pinnedNode], c.ecc[node.orbit]);
        setLiveReadout('moon-altitude', formatKm((rRadii - 1) * physics.radiusKm));
        setLiveReadout('moon-speed', formatSpeed(visViva(physics, rRadii, aRadii)));
        // In its planet's shadow? The same cylinder test the moon's shader makes.
        const rx = NODE_POSITIONS[pinnedNode * 3] - c.center[0];
        const ry = NODE_POSITIONS[pinnedNode * 3 + 1] - c.center[1];
        const rz = NODE_POSITIONS[pinnedNode * 3 + 2] - c.center[2];
        const cl = Math.hypot(c.center[0], c.center[1], c.center[2]) || 1;
        const behind = (rx * c.center[0] + ry * c.center[1] + rz * c.center[2]) / cl;
        const off = Math.hypot(
          rx - (behind * c.center[0]) / cl,
          ry - (behind * c.center[1]) / cl,
          rz - (behind * c.center[2]) / cl,
        );
        setLiveReadout('moon-light', behind > 0 && off < c.radius ? 'In eclipse' : 'In sunlight');
      } else if (pinned && zoomTarget !== null && IS_HUB[zoomTarget]) {
        // A planet: where it is on its orbit round the star, by vis-viva.
        const c = CLUSTER_OF[zoomTarget];
        const physics = PLANET_PHYSICS[CLUSTERS[c].planet];
        const rAU = physics.orbitAU * orbitRadius(PLANET_E[c], physics.ecc);
        setLiveReadout('planet-distance', `${rAU.toFixed(3)} AU`);
        setLiveReadout('planet-speed', formatSpeed(helioSpeed(rAU, physics.orbitAU)));
        setLiveReadout('planet-light', formatDuration(lightSeconds(rAU)));
      } else if (chaseShip !== null) {
        const s = chaseShip;
        const lane = LANES[SHIPS[s].lane];
        const flight = FLIGHT[s];
        if (SHIP_STATE[s] === PARKED) {
          const at = SHIP_AT[s];
          setLiveReadout('ship-status', `${FLIGHT_LABELS[FLIGHT_DOCKED]} · ${CLUSTERS[at].title}`);
          setLiveReadout('ship-to', CLUSTERS[at === lane.a ? lane.b : lane.a].title);
          setLiveReadout('ship-speed', formatSpeed(PARK_KMS[at]));
          setLiveReadout('ship-togo', '—');
          setLiveReadout('ship-eta', SHIP_TIMER[s] > 0 ? 'Refuelling' : 'Waiting for its window');
          setLiveReadout('ship-lag', '—');
        } else {
          const dist = SHIP_DIST[s];
          setLiveReadout('ship-status', FLIGHT_LABELS[flight.mode]);
          setLiveReadout('ship-to', CLUSTERS[SHIP_TO[s]].title);
          setLiveReadout('ship-speed', formatSpeed(flight.speed * transitPeakKmS(dist)));
          const toGo = (1 - flight.progress) * dist * AU_PER_UNIT * AU_KM;
          setLiveReadout('ship-togo', `${(toGo / 1e6).toFixed(1)} million km`);
          setLiveReadout('ship-eta', formatDuration((1 - SHIP_TAU[s]) * transitSeconds(dist)));
          setLiveReadout('ship-lag', formatDuration(SHIP_LAG[s]));
        }
      }
    }

    // ── Upload: bodies ranked back to front, lines only if something changed ──
    uploadBodies();
    flushLines();
  });

  return (
    <>
      {/* Shared module-scope objects — dispose={null} so a gate remount can't free them. */}
      <primitive object={NEBULA_MESH} dispose={null} />
      <primitive object={STAR_POINTS} dispose={null} />
      <group ref={parallax}>
        <group ref={spin}>
          <primitive object={LINE_MESH} dispose={null} />
          {/* Picking is done in screen space by the stage (see pickAtPoint), not by
              the R3F raycaster, so an overlapping moon can't steal a planet. */}
          {BODY_MESHES.map((mesh) => (
            <primitive key={mesh.uuid} object={mesh} dispose={null} />
          ))}
        </group>
      </group>
      <primitive object={DUST_LINES} dispose={null} />
    </>
  );
}

interface SkillsConstellationProps {
  active: boolean;
  /**
   * @deprecated No longer called — the scene announces its own selection through
   * an internal live region. Kept optional so existing callers compile.
   */
  onFocusChange?: (cluster: number | null, skill: string | null) => void;
  /** One-shot from the gate: the stage is properly on screen, the entrance may play. */
  entered?: boolean;
  /** Unrecoverable GPU failure (lost context, shader link error) → show the cards. */
  onFail?: () => void;
}

const noop = () => {};

/**
 * The overlay has no plates or boxes: its text sits straight on the scene, and
 * this dark halo is what keeps it legible over a bright nebula or a lit globe.
 */
const TEXT_HALO =
  '[text-shadow:0_0_3px_#050814,0_0_8px_#050814,0_0_16px_rgba(5,8,20,0.9),0_1px_2px_#050814]';
const LEGEND_ITEM = `inline-flex min-h-[44px] items-center gap-2 rounded-md px-2.5 font-mono text-xs transition-colors duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyber-brand ${TEXT_HALO}`;

export default function SkillsConstellation({
  active,
  entered = true,
  onFail,
}: SkillsConstellationProps) {
  const [hover, setHover] = useState<Sel | null>(null);
  const [pin, setPin] = useState<Pin | null>(null);
  const [dragging, setDragging] = useState(false);
  const [zoom, setZoom] = useState(1);
  const [zoomMax, setZoomMax] = useState(ZOOM_MAX_FREE);
  // Time control: the chosen speed, and whether time is paused.
  const [warp, setWarp] = useState(1);
  const [paused, setPaused] = useState(false);
  const [wheelHint, setWheelHint] = useState(false);
  const { openProject } = useProjectModal();
  const rootRef = useRef<HTMLDivElement>(null);
  const stageRef = useRef<HTMLDivElement>(null);
  const lastHover = useRef<number>(-1);
  const wheelHinted = useRef(false);
  const hintId = useId();
  // Rare, one-shot state: quality tier (governor), DPR cap, first-frame fade-in.
  const [tier, setTier] = useState(() => GOV.tier);
  const [dprCap, setDprCap] = useState(() => TIER_DPR[GOV.tier]);
  const [shown, setShown] = useState(false);
  const handleShown = useCallback(() => setShown(true), []);
  // Pilot mode, the guided tour's current stop, and what has been scanned.
  const [piloting, setPiloting] = useState(false);
  const [tour, setTour] = useState<number | null>(null);
  const [scanned, setScanned] = useState<ReadonlySet<number>>(() => new Set());
  const [message, setMessage] = useState<string | null>(null);
  const pressAt = useRef(0);
  // The how-to line goes once the visitor has turned or opened something.
  const [learned, setLearned] = useState(false);
  const fail = onFail ?? noop;

  // A hovered ship (or the fleet chip) never changes which domain is in focus:
  // the pinned system stays lit underneath it.
  const hoverFocus = hover && (hover.kind === 'node' || hover.kind === 'cluster') ? hover : null;
  const pinFocus = pin && (pin.kind === 'node' || pin.kind === 'cluster') ? pin : null;
  const sel = hoverFocus ?? pinFocus;
  const focusCluster = sel ? (sel.kind === 'cluster' ? sel.i : CLUSTER_OF[sel.i]) : null;
  const activeNode = sel && sel.kind === 'node' ? sel.i : null;
  const activeShip = hover?.kind === 'ship' ? hover.i : null;
  const chaseShip = pin?.kind === 'ship' ? pin.i : null;
  const starPinned = pin?.kind === 'star';
  const starActive = starPinned || hover?.kind === 'star';
  const fleet = hover?.kind === 'fleet';
  const pinned = pin !== null;
  const pinnedNode = pin?.kind === 'node' ? pin.i : null;

  let zoomTarget: number | null = null;
  // Camera distance from the framed point: a whole system (planet or legend
  // pin) sits further back than a single moon or a ship.
  let zoomDist = ZOOM_DIST_SYSTEM;
  if (pin) {
    if (pin.kind === 'star') {
      zoomDist = ZOOM_DIST_STAR;
    } else if (pin.kind === 'ship') {
      zoomDist = ZOOM_DIST_SHIP;
    } else if (pin.kind === 'node') {
      zoomTarget = pin.i;
      zoomDist = IS_HUB[pin.i] ? ZOOM_DIST_SYSTEM : ZOOM_DIST_MOON;
    } else {
      zoomTarget = CLUSTER_HUB[pin.i];
    }
  }

  let cardData: SkillCardData | null = null;
  if (pin) {
    if (pin.kind === 'star') cardData = buildProfileCard();
    else if (pin.kind === 'ship') cardData = buildShipCard(pin.i);
    else if (pin.kind === 'cluster') cardData = buildDomainCard(pin.i);
    else cardData = IS_HUB[pin.i] ? buildDomainCard(CLUSTER_OF[pin.i]) : buildSkillCard(pin.i);
  }

  // Announced by the sr-only live region below (the canvas itself is decorative).
  const activeSkill = activeNode !== null && !NODES[activeNode].isHub ? NODES[activeNode].label : null;
  const announcement =
    hover?.kind === 'star'
      ? 'The star: Charles Lantigua Jorge. Press Enter to open the profile.'
      : activeShip !== null
      ? `Project ship: ${SHIPS[activeShip].label}. Press Enter to fly alongside it.`
      : chaseShip !== null
        ? `Flying alongside ${SHIPS[chaseShip].label}. Press Enter to open the project.`
      : fleet
        ? `${SHIP_COUNT} ships, one for each shipped project.`
        : activeSkill
          ? `Selected skill: ${activeSkill}, ${CLUSTERS[focusCluster ?? 0].title}`
          : focusCluster !== null
            ? `Focused domain: ${CLUSTERS[focusCluster].title}, ${CLUSTER_COUNTS[focusCluster]} skills`
            : '';

  // Where the detail card sits (layout box, so its enter animation does not
  // matter) — the scene hides any label that would end up underneath it.
  const cardTitle = cardData?.title ?? null;
  useEffect(() => {
    CARD.on = false;
    if (cardTitle === null) return;
    const root = rootRef.current;
    const cards = root?.querySelectorAll<HTMLElement>('[data-skill-card]');
    const el = cards?.[cards.length - 1];
    if (!root || !el) return;
    const measure = () => {
      const pad = 6;
      CARD.left = el.offsetLeft - pad;
      CARD.right = el.offsetLeft + el.offsetWidth + pad;
      // The card is centred with translateY(-50%) on a top: 50% box.
      CARD.top = el.offsetTop - el.offsetHeight / 2 - pad;
      CARD.bottom = el.offsetTop + el.offsetHeight / 2 + pad;
      CARD.on = true;
    };
    measure();
    // The card moves with the stage size and breakpoint, so follow resizes.
    const ro = new ResizeObserver(measure);
    ro.observe(root);
    ro.observe(el);
    return () => ro.disconnect();
  }, [cardTitle]);

  // Label widths feed the collision pass; re-measure once the mono font has loaded.
  useEffect(() => {
    let alive = true;
    document.fonts?.ready.then(() => {
      if (alive) measureLabels();
    });
    return () => {
      alive = false;
    };
  }, []);

  // ── Zoom: one setter for the buttons, the keys and the wheel ──
  const applyZoom = useCallback((next: number, nx?: number, ny?: number) => {
    const z = Math.min(ZOOM.max, Math.max(ZOOM_MIN, next));
    ZOOM.target = z;
    if (nx !== undefined && ny !== undefined) {
      ZOOM.nx = nx;
      ZOOM.ny = ny;
    }
    ZOOM.kick = 0.5;
    ORBIT.idle = 0;
    setZoom(z);
  }, []);
  // A new pin (or closing one) starts from its canonical framing, unless the
  // caller dives straight in. Each kind of pin has its own zoom range.
  const changePin = useCallback((next: Pin | null, dive = false) => {
    ZOOM.max = zoomMaxFor(next);
    ZOOM.target = dive && next ? ZOOM.max : 1;
    ORBIT.idle = 0;
    setZoomMax(ZOOM.max);
    setZoom(ZOOM.target);
    if (next) setLearned(true);
    setPin(next);
  }, []);

  // ── Pilot mode ──
  const enterPilot = useCallback(() => {
    const root = rootRef.current;
    if (!root || PILOT.on) return;
    setTour(null);
    changePin(null);
    setHover(null);
    // The stage takes the whole window; the page under it holds still.
    root.scrollIntoView({ block: 'start', behavior: 'instant' });
    document.documentElement.dataset.piloting = '';
    startPilot(TRAVEL.x, TRAVEL.y, TRAVEL.z);
    setMessage(null);
    setPiloting(true);
    stageRef.current?.focus({ preventScroll: true });
  }, [changePin]);
  const leavePilot = useCallback(() => {
    stopPilot();
    NEAR.cluster = -1;
    delete document.documentElement.dataset.piloting;
    setHover(null);
    setPiloting(false);
  }, []);
  const onNear = useCallback((c: number) => {
    setHover(c < 0 ? null : { kind: 'cluster', i: c });
  }, []);
  const onScanned = useCallback(
    (body: number) => {
      if (body === STATION_BODY) {
        changePin(null);
        setMessage(`The station answers in clear text: ${STATION_LOG}`);
        return;
      }
      setMessage(null);
      if (body < NODE_COUNT && !IS_HUB[body]) {
        setScanned((prev) => {
          if (prev.has(body)) return prev;
          const next = new Set(prev).add(body);
          if (next.size === LEAF_TOTAL) setMessage('Every skill scanned. You know this system better than most.');
          return next;
        });
      }
      changePin(
        body === STAR_PICK
          ? { kind: 'star' }
          : body >= NODE_COUNT
            ? { kind: 'ship', i: body - NODE_COUNT }
            : { kind: 'node', i: body },
      );
    },
    [changePin],
  );
  // The scene is going away: hand the page back.
  useEffect(() => () => {
    delete document.documentElement.dataset.piloting;
  }, []);

  // Keys, by position on the keyboard (so W is Z on a French one).
  const pinRef = useRef(pin);
  useEffect(() => {
    pinRef.current = pin;
  }, [pin]);
  useEffect(() => {
    if (!piloting) return;
    const HELD: Record<string, 'forward' | 'back' | 'left' | 'right' | 'boost' | 'up' | 'down'> = {
      KeyW: 'forward', ArrowUp: 'forward', KeyS: 'back', ArrowDown: 'back',
      KeyA: 'left', ArrowLeft: 'left', KeyD: 'right', ArrowRight: 'right',
      KeyR: 'up', KeyF: 'down', Space: 'boost', ShiftLeft: 'boost',
    };
    const onDown = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      const onButton = (e.target as HTMLElement).closest?.('button, a');
      const held = HELD[e.code];
      if (held && !(onButton && e.code === 'Space')) {
        PILOT[held] = true;
      } else if (e.code === 'KeyE') {
        if (!e.repeat) scanTarget();
      } else if (/^(Digit|Numpad)[0-4]$/.test(e.code)) {
        const n = Number(e.code.slice(-1));
        changePin(null);
        flyTo(n === 0 ? STAR_PICK : CLUSTER_HUB[n - 1]);
      } else if (e.key === 'Escape') {
        if (pinRef.current) changePin(null);
        else leavePilot();
      } else return;
      e.preventDefault();
      e.stopPropagation();
    };
    const onUp = (e: KeyboardEvent) => {
      const held = HELD[e.code];
      if (held) PILOT[held] = false;
    };
    // Something (a link, the console) took the page elsewhere.
    const onScroll = () => {
      const top = rootRef.current?.getBoundingClientRect().top ?? 0;
      if (Math.abs(top) > window.innerHeight * 0.3) leavePilot();
    };
    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('keydown', onDown, true);
    window.addEventListener('keyup', onUp, true);
    window.addEventListener('blur', releaseControls);
    return () => {
      window.removeEventListener('scroll', onScroll);
      window.removeEventListener('keydown', onDown, true);
      window.removeEventListener('keyup', onUp, true);
      window.removeEventListener('blur', releaseControls);
    };
  }, [piloting, changePin, leavePilot]);

  // ── Guided tour: the star, each domain, then home. Any input ends it ──
  useEffect(() => {
    if (tour === null) return;
    const end = () => setTour(null);
    const timer = window.setTimeout(() => {
      if (tour >= CLUSTER_COUNT) {
        setTour(null);
        changePin(null);
      } else {
        setTour(tour + 1);
        changePin({ kind: 'cluster', i: tour });
      }
    }, TOUR_SECONDS * 1000);
    const el = stageRef.current;
    el?.addEventListener('pointerdown', end);
    window.addEventListener('keydown', end);
    return () => {
      window.clearTimeout(timer);
      el?.removeEventListener('pointerdown', end);
      window.removeEventListener('keydown', end);
    };
  }, [tour, changePin]);
  const startTour = useCallback(() => {
    setHover(null);
    changePin({ kind: 'star' });
    setTour(0);
  }, [changePin]);

  /** Opens a body by name: a skill, a domain, a project, or the owner. */
  const openByName = useCallback(
    (name: string) => {
      const entry = findEntry(name);
      if (!entry) return;
      setTour(null);
      if (PILOT.on) {
        changePin(null);
        flyTo(entry.body);
      } else {
        const i = entry.body;
        changePin(
          i === STAR_PICK ? { kind: 'star' } : i >= NODE_COUNT ? { kind: 'ship', i: i - NODE_COUNT } : { kind: 'node', i },
        );
      }
    },
    [changePin],
  );

  // From an open moon, on to the next one of its domain.
  const stepSkill = useCallback(
    (dir: 1 | -1) => {
      if (pin?.kind !== 'node' || IS_HUB[pin.i]) return;
      const c = CLUSTER_OF[pin.i];
      const moons = NODES.map((_, i) => i).filter((i) => !IS_HUB[i] && CLUSTER_OF[i] === c);
      changePin({ kind: 'node', i: moons[(moons.indexOf(pin.i) + dir + moons.length) % moons.length] });
    },
    [pin, changePin],
  );

  // ── Time: pause, or run the mechanics faster ──
  const togglePause = useCallback(() => {
    SIM.warp = paused ? warp : 0;
    setPaused(!paused);
  }, [paused, warp]);
  const stepWarp = useCallback(() => {
    const next = WARP_STEPS[(WARP_STEPS.indexOf(warp) + 1) % WARP_STEPS.length];
    SIM.warp = next;
    setWarp(next);
    setPaused(false);
  }, [warp]);

  // Orders from the console (one may be waiting from before this loaded).
  useEffect(() => {
    const obey = () => {
      const command = takeSkillsCommand();
      if (!command) return;
      if (command.type === 'fly') openByName(command.to);
      else if (command.type === 'pilot') enterPilot();
      else if (command.type === 'tour') startTour();
      else {
        SIM.warp = command.speed;
        setPaused(command.speed === 0);
        if (command.speed > 0) setWarp(command.speed);
      }
    };
    const first = window.setTimeout(obey, 0);
    window.addEventListener(SKILLS_COMMAND, obey);
    return () => {
      window.clearTimeout(first);
      window.removeEventListener(SKILLS_COMMAND, obey);
    };
  }, [openByName, enterPilot, startTour]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !PILOT.on) {
        changePin(null);
        setHover(null);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [changePin]);

  // Ctrl/⌘ + wheel (and trackpad pinch, which arrives as a ctrl-wheel) zooms; a
  // plain wheel keeps scrolling the page. Native listener: React's is passive,
  // so it could not stop the browser's own page zoom.
  useEffect(() => {
    const el = stageRef.current;
    if (!el) return;
    let timer: number | undefined;
    const onWheel = (e: WheelEvent) => {
      if (!e.ctrlKey && !e.metaKey) {
        if (!wheelHinted.current) {
          wheelHinted.current = true;
          setWheelHint(true);
          timer = window.setTimeout(() => setWheelHint(false), 2200);
        }
        return;
      }
      e.preventDefault();
      const r = el.getBoundingClientRect();
      applyZoom(
        ZOOM.target * Math.exp(-e.deltaY * 0.0022),
        ((e.clientX - r.left) / r.width) * 2 - 1,
        -(((e.clientY - r.top) / r.height) * 2 - 1),
      );
    };
    el.addEventListener('wheel', onWheel, { passive: false });
    return () => {
      el.removeEventListener('wheel', onWheel);
      window.clearTimeout(timer);
    };
  }, [applyZoom]);

  /** Hover by pick index: a node, a ship (NODE_COUNT + s), or nothing. */
  const onHoverPick = useCallback((i: number | null) => {
    if (i == null || i < 0) setHover(null);
    else if (i === STAR_PICK) setHover({ kind: 'star' });
    else if (i >= NODE_COUNT) setHover({ kind: 'ship', i: i - NODE_COUNT });
    else setHover({ kind: 'node', i });
  }, []);
  const onClickStar = useCallback(
    () => changePin(pin?.kind === 'star' ? null : { kind: 'star' }),
    [pin, changePin],
  );
  // From the detail panel: a skill chip flies to that moon, a route chip to that planet.
  const onSelectSkill = useCallback(
    (label: string) => {
      const i = NODES.findIndex((node) => !node.isHub && node.label === label);
      if (i >= 0) changePin({ kind: 'node', i });
    },
    [changePin],
  );
  const onSelectDomain = useCallback(
    (title: string) => {
      const c = CLUSTERS.findIndex((cluster) => cluster.title === title);
      if (c >= 0) changePin({ kind: 'cluster', i: c });
    },
    [changePin],
  );
  const onClickNode = useCallback(
    (i: number) => changePin(pin?.kind === 'node' && pin.i === i ? null : { kind: 'node', i }),
    [pin, changePin],
  );
  const onLegendEnter = useCallback((i: number) => setHover({ kind: 'cluster', i }), []);
  const onLegendLeave = useCallback(() => setHover(null), []);
  const onLegendClick = useCallback(
    (i: number) => changePin(pin?.kind === 'cluster' && pin.i === i ? null : { kind: 'cluster', i }),
    [pin, changePin],
  );

  const handleOpenProject = useCallback(
    (label: string) => {
      const proj = projects.find((p) => p.title === label);
      // The chip that was clicked unmounts with the card, so park focus on the
      // stage first: the modal then returns focus there when it closes.
      if (proj) stageRef.current?.focus({ preventScroll: true });
      if (proj) openProject(proj);
      changePin(null); // hand off: zoom back out as the project modal takes over
      setHover(null);
    },
    [openProject, changePin],
  );
  // Clicking a ship flies alongside it (its panel opens the project).
  const onClickShip = useCallback(
    (s: number) => changePin(pin?.kind === 'ship' && pin.i === s ? null : { kind: 'ship', i: s }),
    [pin, changePin],
  );

  // ── Stage pointer handling: screen-space picking + drag-to-orbit ──
  const pickAt = useCallback((clientX: number, clientY: number) => {
    const el = stageRef.current;
    if (!el) return -1;
    const r = el.getBoundingClientRect();
    return pickAtPoint(clientX - r.left, clientY - r.top);
  }, []);
  const onStageDown = useCallback(
    (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.button !== 0) return;
    if (PILOT.on) {
      pressAt.current = performance.now();
      PILOT.trigger = true;
      e.currentTarget.setPointerCapture(e.pointerId);
      return;
    }
    // Pressing on the globe of the planet that is open grabs it: the drag then
    // turns the globe instead of the whole system.
    GRAB.cluster = -1;
    if (pin && (pin.kind === 'node' || pin.kind === 'cluster')) {
      const c = pin.kind === 'cluster' ? pin.i : CLUSTER_OF[pin.i];
      const hub = CLUSTER_HUB[c];
      const r = e.currentTarget.getBoundingClientRect();
      const dx = e.clientX - r.left - SCREEN[hub * 3];
      const dy = e.clientY - r.top - SCREEN[hub * 3 + 1];
      if (SCREEN[hub * 3 + 2] > 0.5 && Math.hypot(dx, dy) < PICK_RPX[hub]) {
        GRAB.cluster = c;
        SPIN_VEL[c] = 0;
      }
    }
    ORBIT.dragging = true;
    ORBIT.moved = false;
    ORBIT.lastX = e.clientX;
    ORBIT.lastY = e.clientY;
    ORBIT.lastT = performance.now();
    ORBIT.vYaw = 0;
    ORBIT.vPitch = 0;
    ORBIT.idle = 0;
    e.currentTarget.setPointerCapture(e.pointerId);
    },
    [pin],
  );
  const onStageMove = useCallback(
    (e: React.PointerEvent<HTMLDivElement>) => {
      if (PILOT.on) {
        const r = e.currentTarget.getBoundingClientRect();
        PILOT.stickX = ((e.clientX - r.left) / r.width) * 2 - 1;
        PILOT.stickY = 1 - ((e.clientY - r.top) / r.height) * 2;
        return;
      }
      if (ORBIT.dragging) {
        const dx = e.clientX - ORBIT.lastX;
        const dy = e.clientY - ORBIT.lastY;
        if (!ORBIT.moved && Math.hypot(dx, dy) < DRAG_THRESHOLD) return;
        if (!ORBIT.moved) {
          ORBIT.moved = true;
          setDragging(true);
          setLearned(true);
          lastHover.current = -1;
          setHover(null);
        }
        const now = performance.now();
        const dtMs = Math.max(8, now - ORBIT.lastT);
        if (GRAB.cluster >= 0) {
          const c = GRAB.cluster;
          const dSpin = dx * SPIN_RATE * AXIS_UP[c];
          SPIN[c] += dSpin;
          SPIN_VEL[c] = (dSpin * 1000) / dtMs;
          ORBIT.pitch = clampPitch(ORBIT.pitch + dy * DRAG_PITCH * 0.5);
          ORBIT.lastX = e.clientX;
          ORBIT.lastY = e.clientY;
          ORBIT.lastT = now;
          ORBIT.idle = 0;
          return;
        }
        // Rubber band: dragging further past the yaw limit gets progressively heavier.
        const total = ORBIT.yaw + SWAY.v;
        const over = Math.abs(total) - YAW_LIMIT;
        const outward = dx !== 0 && Math.sign(dx) === Math.sign(total);
        const dYaw = dx * DRAG_YAW * (over > 0 && outward ? 1 / (1 + over * 4) : 1);
        ORBIT.yaw += dYaw;
        ORBIT.pitch = clampPitch(ORBIT.pitch + dy * DRAG_PITCH);
        ORBIT.vYaw = (dYaw * 1000) / dtMs;
        ORBIT.vPitch = (dy * DRAG_PITCH * 1000) / dtMs;
        ORBIT.lastX = e.clientX;
        ORBIT.lastY = e.clientY;
        ORBIT.lastT = now;
        ORBIT.idle = 0;
        return;
      }
      const i = pickAt(e.clientX, e.clientY);
      if (i !== lastHover.current) {
        lastHover.current = i;
        onHoverPick(i);
      }
    },
    [pickAt, onHoverPick],
  );
  const onStageUp = useCallback((e: React.PointerEvent<HTMLDivElement>) => {
    PILOT.trigger = false;
    if (!ORBIT.dragging) return;
    ORBIT.dragging = false;
    GRAB.cluster = -1;
    ORBIT.idle = 0;
    if (e.currentTarget.hasPointerCapture(e.pointerId)) e.currentTarget.releasePointerCapture(e.pointerId);
    if (ORBIT.moved) setDragging(false);
  }, []);
  const onStageLeave = useCallback(() => {
    if (PILOT.on) {
      PILOT.stickX = PILOT.stickY = 0;
      return;
    }
    if (ORBIT.dragging) return; // pointer capture keeps the drag alive
    lastHover.current = -1;
    onHoverPick(null);
  }, [onHoverPick]);
  // Keyboard focus leaving the stage must not leave a body "hovered" (dimmed field).
  const onStageBlur = useCallback(() => {
    if (PILOT.on) return;
    lastHover.current = -1;
    onHoverPick(null);
  }, [onHoverPick]);
  const onStageClick = useCallback(
    (e: React.MouseEvent) => {
      if (PILOT.on) {
        // A tap is an order for the autopilot; a long press was thrust.
        if (performance.now() - pressAt.current > 260) return;
        const box = e.currentTarget.getBoundingClientRect();
        const off = Math.hypot(e.clientX - box.left - STATION_SCREEN.x, e.clientY - box.top - STATION_SCREEN.y);
        const i = STATION_SCREEN.on && off < Math.max(18, STATION_SCREEN.r) ? STATION_BODY : pickAt(e.clientX, e.clientY);
        changePin(null);
        if (i >= 0) flyTo(i);
        return;
      }
      if (ORBIT.moved) {
        // A drag just ended — swallow the synthetic click so it doesn't unpin.
        ORBIT.moved = false;
        return;
      }
      const i = pickAt(e.clientX, e.clientY);
      if (i === -1) changePin(null);
      else if (i === STAR_PICK) onClickStar();
      else if (i >= NODE_COUNT) onClickShip(i - NODE_COUNT);
      else onClickNode(i);
    },
    [pickAt, onClickNode, onClickShip, onClickStar, changePin],
  );

  // Double-click dives straight into a close-up of whatever is under the
  // pointer (the two clicks before it have toggled the pin on and off again).
  const onStageDoubleClick = useCallback(
    (e: React.MouseEvent) => {
      // Two quick clicks on a control (zoom, time, a name) are two clicks on
      // that control, not a dive into whatever happens to lie under it.
      if (PILOT.on || (e.target as HTMLElement).closest('button, a, [data-skill-card]')) return;
      const i = pickAt(e.clientX, e.clientY);
      if (i === -1) return;
      changePin(
        i === STAR_PICK ? { kind: 'star' } : i >= NODE_COUNT ? { kind: 'ship', i: i - NODE_COUNT } : { kind: 'node', i },
        true,
      );
    },
    [pickAt, changePin],
  );

  // ── Keyboard: arrows step through bodies / domains, Enter opens, +/- zoom, Escape closes ──
  const onStageKey = useCallback(
    (e: React.KeyboardEvent<HTMLDivElement>) => {
      if (PILOT.on) return;
      const current =
        hover?.kind === 'star'
          ? STAR_PICK
          : activeShip !== null
            ? NODE_COUNT + activeShip
            : (activeNode ??
              (pin?.kind === 'cluster'
                ? CLUSTER_HUB[pin.i]
                : pin?.kind === 'ship'
                  ? NODE_COUNT + pin.i
                  : pin?.kind === 'star'
                    ? STAR_PICK
                    : -1));
      let next: number | null = null;
      switch (e.key) {
        case 'ArrowRight':
          next = current < 0 ? CLUSTER_HUB[0] : (current + 1) % PICK_COUNT;
          break;
        case 'ArrowLeft':
          next = current < 0 ? CLUSTER_HUB[0] : (current - 1 + PICK_COUNT) % PICK_COUNT;
          break;
        case 'ArrowDown':
        case 'ArrowUp': {
          const dir = e.key === 'ArrowDown' ? 1 : -1;
          const c =
            current < 0 || current >= NODE_COUNT
              ? 0
              : (CLUSTER_OF[current] + dir + CLUSTER_COUNT) % CLUSTER_COUNT;
          next = CLUSTER_HUB[c];
          break;
        }
        case 'Home':
          next = CLUSTER_HUB[0];
          break;
        case 'Enter':
        case ' ':
          if (chaseShip !== null && (current < 0 || current === NODE_COUNT + chaseShip)) {
            // Already alongside this ship: Enter opens its project.
            e.preventDefault();
            handleOpenProject(SHIPS[chaseShip].label);
          } else if (current >= 0) {
            e.preventDefault();
            if (current === STAR_PICK) onClickStar();
            else if (current >= NODE_COUNT) onClickShip(current - NODE_COUNT);
            else onClickNode(current);
          }
          return;
        case 'p':
        case 'P':
          e.preventDefault();
          togglePause();
          return;
        case '.':
          e.preventDefault();
          stepWarp();
          return;
        case '+':
        case '=':
          e.preventDefault();
          applyZoom(ZOOM.target * ZOOM_STEP);
          return;
        case '-':
        case '_':
          e.preventDefault();
          applyZoom(ZOOM.target / ZOOM_STEP);
          return;
        case '0':
          e.preventDefault();
          applyZoom(1);
          return;
        default:
          return;
      }
      e.preventDefault();
      ORBIT.idle = 0;
      onHoverPick(next);
    },
    [
      hover,
      activeNode,
      activeShip,
      chaseShip,
      pin,
      onClickNode,
      onClickShip,
      onClickStar,
      onHoverPick,
      applyZoom,
      handleOpenProject,
      togglePause,
      stepWarp,
    ],
  );

  const cursor = piloting
    ? 'cursor-crosshair'
    : dragging
    ? 'cursor-grabbing'
    : hover?.kind === 'node' || hover?.kind === 'ship' || hover?.kind === 'star'
      ? 'cursor-pointer'
      : 'cursor-grab';
  const zoomButton =
    'flex h-11 w-11 items-center justify-center rounded-full text-cyber-secondary transition-colors duration-200 hover:bg-white/10 hover:text-white active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyber-brand disabled:cursor-default disabled:opacity-30 disabled:hover:bg-transparent disabled:hover:text-cyber-secondary disabled:active:scale-100';

  return (
    <div ref={rootRef} className="skills-stage relative w-full h-full" data-piloting={piloting || undefined}>
      {/* touch-pan-y: a vertical swipe still scrolls the page on touch laptops and
          tablets; horizontal drags orbit. */}
      <div
        ref={stageRef}
        role="group"
        tabIndex={0}
        data-lock="none"
        aria-label="Interactive 3D map of skills: each domain is a planet, each skill a moon, each project a ship"
        aria-describedby={hintId}
        className={`peer absolute inset-0 select-none focus-visible:!outline-none ${piloting ? 'touch-none' : 'touch-pan-y'} ${cursor}`}
        onPointerDown={onStageDown}
        onPointerMove={onStageMove}
        onPointerUp={onStageUp}
        onPointerCancel={onStageUp}
        onPointerLeave={onStageLeave}
        onClick={onStageClick}
        onDoubleClick={onStageDoubleClick}
        onKeyDown={onStageKey}
        onBlur={onStageBlur}
      >
        {/* Fades in on the first drawn frame, so the canvas never pops in. The
            mask feathers the top and bottom over a long run, so the scene has no
            edge: the sky thins out into the page, and a close-up planet or
            orbit dissolves instead of being cut. */}
        <div
          className={`h-full w-full transition-opacity duration-[400ms] ease-out ${
            piloting
              ? ''
              : '[mask-image:linear-gradient(to_bottom,transparent,rgba(0,0,0,0.5)_5%,black_13%,black_86%,rgba(0,0,0,0.5)_94%,transparent)]'
          } ${
            shown ? 'opacity-100' : 'opacity-0'
          }`}
        >
          <Canvas
            frameloop={active ? 'always' : 'never'}
            dpr={dprCap}
            camera={{ position: [0, 0, HOME_Z], fov: FOV }}
            gl={{
              antialias: false,
              alpha: true,
              depth: false,
              stencil: false,
              powerPreference: 'high-performance',
            }}
            onCreated={({ gl }) => {
              gl.toneMapping = THREE.NoToneMapping;
              // three does not throw on a GLSL compile/link failure — it logs and
              // draws nothing — so the error boundary would never see it.
              gl.debug.onShaderError = (ctx, program, vs, fs) => {
                if (process.env.NODE_ENV !== 'production') {
                  console.error(
                    'Skills star system shader failed — falling back to cards.',
                    ctx.getProgramInfoLog(program),
                    ctx.getShaderInfoLog(vs),
                    ctx.getShaderInfoLog(fs),
                  );
                }
                fail();
              };
            }}
            style={{ width: '100%', height: '100%' }}
          >
            <Scene
              focusCluster={focusCluster}
              activeNode={activeNode}
              activeShip={activeShip}
              fleet={fleet}
              zoomTarget={zoomTarget}
              zoomDist={zoomDist}
              pinned={pinned}
              pinnedNode={pinnedNode}
              chaseShip={chaseShip}
              starActive={starActive}
              starPinned={starPinned}
              hovering={hover !== null && hover.kind !== 'fleet'}
              entered={entered}
              tier={tier}
              onTier={setTier}
              onDprCap={setDprCap}
              onShown={handleShown}
              onFail={fail}
              onScanned={onScanned}
              onNear={onNear}
              scanned={scanned}
            />
          </Canvas>
        </div>
      </div>
      <p id={hintId} className="sr-only">
        Drag to rotate; drag an open planet to turn its globe. Use the left and right arrow
        keys to step through planets, moons, ships and the star, up and down to jump between
        domains, Enter to open details or fly alongside a ship, plus and minus to zoom into a
        close-up, P to pause time, full stop to change its speed, and Escape to close.
      </p>
      {/* Keyboard focus indicator: no ring is drawn round the stage (it would box
          the scene in), so this line — a lit marker and the keys — is what shows
          that the stage has keyboard focus. */}
      <p
        aria-hidden="true"
        className={`pointer-events-none absolute left-1/2 top-20 z-10 -translate-x-1/2 whitespace-nowrap font-mono text-xs text-cyber-accent opacity-0 transition-opacity duration-200 peer-focus-visible:opacity-100 ${
          piloting ? 'hidden' : ''
        } ${TEXT_HALO}`}
      >
        <span className="mr-2 inline-block h-2 w-2 rounded-full bg-cyber-brand align-middle shadow-[0_0_8px_#34D399]" />
        <span className="text-cyber-brand">←→</span> step · <span className="text-cyber-brand">↑↓</span> domains ·{' '}
        <span className="text-cyber-brand">Enter</span> open · <span className="text-cyber-brand">+ −</span> zoom ·{' '}
        <span className="text-cyber-brand">P</span> pause ·{' '}
        <span className="text-cyber-brand">Esc</span> close
      </p>
      <p className="sr-only" aria-live="polite">
        {announcement}
      </p>

      {/* What there is to do here, under the section's title. An open world has
          the stage to itself (the tour keeps its stop button). */}
      {!piloting && (!pinned || tour !== null) && (
        <div className="stage-actions absolute left-[var(--gutter)] top-[calc(6.5rem+var(--title))] z-20 flex flex-col items-start gap-2.5 font-mono text-xs">
          <button
            type="button"
            onClick={enterPilot}
            hidden={pinned}
            className="inline-flex h-11 items-center gap-2.5 rounded-md bg-cyber-brand px-4 font-semibold text-cyber-darker transition-colors hover:bg-cyber-brand2"
          >
            <Gamepad2 size={16} aria-hidden="true" />
            Pilot a ship
          </button>
          <button
            type="button"
            onClick={tour === null ? startTour : () => setTour(null)}
            className="relative inline-flex h-11 items-center gap-2.5 overflow-hidden rounded-md border border-white/20 bg-cyber-darker/80 px-4 text-cyber-secondary transition-colors hover:border-cyber-brand hover:text-white"
          >
            <Route size={15} aria-hidden="true" className="text-cyber-brand" />
            {tour === null ? 'Guided tour' : `Stop the tour (${tour + 1}/${CLUSTER_COUNT + 1})`}
            {tour !== null && (
              <span
                key={tour}
                aria-hidden="true"
                className="tour-progress absolute inset-x-0 bottom-0 h-0.5 origin-left bg-cyber-brand"
                style={{ animationDuration: `${TOUR_SECONDS}s` }}
              />
            )}
          </button>
          {!pinned && <SkillSearch entries={SEARCH} onPick={openByName} />}
          <p
            hidden={pinned}
            className={`max-w-60 leading-relaxed text-cyber-accent transition-opacity duration-500 ${TEXT_HALO} ${learned ? 'opacity-0' : ''}`}
          >
            Drag to turn the system, click a world to visit it, double-click to dive in.
          </p>
        </div>
      )}
      {piloting && (
        <PilotHud
          scanned={scanned.size}
          total={LEAF_TOTAL}
          message={message}
          onJump={(c) => {
            changePin(null);
            flyTo(CLUSTER_HUB[c]);
          }}
          onExit={leavePilot}
          reading={pinned}
        />
      )}

      {/* Time — pause the mechanics, or run them faster. */}
      <div
        role="group"
        aria-label="Time"
        className={`absolute bottom-[6.5rem] left-[calc(var(--gutter)-0.75rem)] z-10 flex items-center xl:bottom-14 2xl:bottom-2.5 ${piloting ? 'hidden' : ''}`}
      >
        <button
          type="button"
          aria-label={paused ? 'Resume time' : 'Pause time'}
          aria-pressed={paused}
          onClick={togglePause}
          className={zoomButton}
        >
          {paused ? <Play size={15} aria-hidden="true" /> : <Pause size={15} aria-hidden="true" />}
        </button>
        <button
          type="button"
          aria-label={`Simulation speed: ${warp} times. Activate to change it.`}
          onClick={stepWarp}
          className={`h-11 min-w-[2.75rem] rounded-full px-1 text-center font-mono text-xs tabular-nums transition-colors duration-200 hover:bg-white/10 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyber-brand ${TEXT_HALO} ${
            paused ? 'text-cyber-accent/50' : warp > 1 ? 'text-cyber-brand' : 'text-cyber-accent'
          }`}
        >
          {warp}×
        </button>
        <span aria-hidden="true" className="mx-1 h-4 w-px bg-white/15" />
      </div>

      {/* Zoom — the same control the +/- keys and Ctrl/⌘ + scroll drive. Its
          buttons keep pointer events while disabled: a click on one at the end
          of its range must not fall through to the stage (which would read it
          as a click on empty space and close whatever is open). */}
      <div
        role="group"
        aria-label="Zoom"
        className={`absolute bottom-[6.5rem] left-[calc(var(--gutter)+5.75rem)] z-10 flex items-center xl:bottom-14 2xl:bottom-2.5 ${piloting ? 'hidden' : ''}`}
      >
        <button
          type="button"
          aria-label="Zoom out"
          disabled={zoom <= ZOOM_MIN + 0.001}
          onClick={() => applyZoom(ZOOM.target / ZOOM_STEP)}
          className={zoomButton}
        >
          <Minus size={16} aria-hidden="true" />
        </button>
        <button
          type="button"
          aria-label={`Reset zoom, currently ${zoom.toFixed(1)} times`}
          disabled={zoom <= ZOOM_MIN + 0.001}
          onClick={() => applyZoom(1)}
          className={`h-11 min-w-[3.25rem] rounded-full px-1 text-center font-mono text-xs tabular-nums text-cyber-accent transition-colors duration-200 hover:bg-white/10 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyber-brand disabled:cursor-default disabled:hover:bg-transparent disabled:hover:text-cyber-accent ${TEXT_HALO}`}
        >
          {zoom.toFixed(1)}×
        </button>
        <button
          type="button"
          aria-label="Zoom in"
          disabled={zoom >= zoomMax - 0.001}
          onClick={() => applyZoom(ZOOM.target * ZOOM_STEP)}
          className={zoomButton}
        >
          <Plus size={16} aria-hidden="true" />
        </button>
      </div>
      {/* One-shot: a plain scroll over the stage scrolls the page, so say how to zoom. */}
      <p
        aria-hidden="true"
        className={`pointer-events-none absolute left-1/2 top-20 z-10 -translate-x-1/2 whitespace-nowrap font-mono text-xs text-cyber-accent transition-opacity duration-300 ${TEXT_HALO} ${
          wheelHint && !piloting ? 'opacity-100' : 'opacity-0'
        }`}
      >
        hold <span className="text-cyber-brand">Ctrl</span> or <span className="text-cyber-brand">⌘</span> and scroll to zoom
      </p>

      {/* Labels — positioned per frame by the scene (transform + opacity only).
          Planets are always readable; moons appear when their domain is in focus;
          a ship names its project while it is hovered. Decorative for AT (the
          section keeps an sr-only list), but clickable. */}
      <div aria-hidden="true" className="pointer-events-none absolute inset-0 z-10 overflow-hidden">
        {NODES.map((n, i) => {
          const isHub = n.isHub;
          const isPinned = pinnedNode === i;
          const isActive = activeNode === i;
          const cluster = CLUSTERS[n.cluster];
          return (
            <button
              key={n.id}
              ref={LABEL_REFS[i]}
              type="button"
              tabIndex={-1}
              onPointerEnter={() => onHoverPick(i)}
              onPointerLeave={() => onHoverPick(null)}
              onClick={(e) => {
                e.stopPropagation();
                onClickNode(i);
              }}
              style={{ opacity: 0, color: isPinned || isActive ? '#fff' : undefined }}
              className={`absolute left-0 top-0 inline-flex select-none items-center gap-1.5 whitespace-nowrap font-mono text-xs leading-none transition-[opacity,color] duration-200 ${TEXT_HALO} ${
                isHub ? 'px-2.5 py-1.5 font-semibold text-white' : 'px-2 py-1 text-cyber-secondary'
              }`}
            >
              {isHub && <ClusterGlyph shape={cluster.glyph} color={cluster.color} size={11} filled={isPinned || isActive} />}
              <span
                className={isPinned ? 'underline decoration-1 underline-offset-4' : undefined}
                style={isPinned ? { textDecorationColor: cluster.color } : undefined}
              >
                {n.label}
              </span>
              {isHub && (
                <span className="text-[11px] font-normal tabular-nums text-cyber-accent">
                  {CLUSTER_COUNTS[n.cluster]}
                </span>
              )}
            </button>
          );
        })}
        {SHIPS.map((ship, s) => {
          const isChased = chaseShip === s;
          const isActive = activeShip === s || isChased;
          return (
            <button
              key={ship.label}
              ref={LABEL_REFS[NODE_COUNT + s]}
              type="button"
              tabIndex={-1}
              onPointerEnter={() => onHoverPick(NODE_COUNT + s)}
              onPointerLeave={() => onHoverPick(null)}
              onClick={(e) => {
                e.stopPropagation();
                onClickShip(s);
              }}
              style={{ opacity: 0 }}
              className={`absolute left-0 top-0 inline-flex select-none items-center gap-1.5 whitespace-nowrap px-2 py-1 font-mono text-xs leading-none transition-[opacity,color] duration-200 ${TEXT_HALO} ${
                isActive ? 'text-white' : 'text-cyber-secondary'
              }`}
            >
              <Rocket size={11} className="text-cyber-brand" />
              {ship.label}
              {isActive && !isChased && <span className="text-cyber-brand">fly alongside →</span>}
            </button>
          );
        })}
        {/* The star carries the owner's name: it is the profile. */}
        <button
          ref={LABEL_REFS[STAR_PICK]}
          type="button"
          tabIndex={-1}
          onPointerEnter={() => onHoverPick(STAR_PICK)}
          onPointerLeave={() => onHoverPick(null)}
          onClick={(e) => {
            e.stopPropagation();
            onClickStar();
          }}
          style={{ opacity: 0 }}
          className={`absolute left-0 top-0 inline-flex select-none items-center gap-1.5 whitespace-nowrap px-2.5 py-1.5 font-mono text-xs font-semibold leading-none text-white transition-[opacity,color] duration-200 ${TEXT_HALO}`}
        >
          <Sun size={12} className="text-cyber-brand" aria-hidden="true" />
          <span
            className={starPinned ? 'underline decoration-cyber-brand decoration-1 underline-offset-4' : undefined}
          >
            Charles Lantigua Jorge
          </span>
          <span className="text-[11px] font-normal text-cyber-accent">{starActive && !starPinned ? 'profile →' : 'profile'}</span>
        </button>
      </div>

      {/* Detail card (docks on the right when a body/domain is pinned) */}
      <AnimatePresence>
        {cardData && (
          <SkillDetailCard
            key={cardData.title}
            data={cardData}
            onClose={() => changePin(null)}
            onOpenProject={handleOpenProject}
            onSelectSkill={onSelectSkill}
            onSelectDomain={onSelectDomain}
            onStep={pinnedNode !== null && !IS_HUB[pinnedNode] && !piloting ? stepSkill : undefined}
          />
        )}
      </AnimatePresence>

      {/* Legend — the star, the four domains, then the fleet. It never moves:
          shifting it on a pin would slide a different item under the pointer. */}
      <div
        className={`stage-legend absolute inset-x-0 bottom-1.5 z-10 flex-wrap items-center justify-center gap-x-1 px-3 sm:bottom-2.5 sm:gap-x-3 sm:px-4 ${piloting ? 'hidden' : 'flex'}`}
      >
        <button
          type="button"
          onMouseEnter={() => setHover({ kind: 'star' })}
          onMouseLeave={onLegendLeave}
          onFocus={() => setHover({ kind: 'star' })}
          onBlur={onLegendLeave}
          onClick={onClickStar}
          aria-pressed={starPinned}
          className={`${LEGEND_ITEM} ${starActive ? 'text-white' : 'text-cyber-accent hover:text-white'}`}
        >
          <Sun size={12} className="text-cyber-brand" aria-hidden="true" />
          <span
            className={`whitespace-nowrap underline decoration-1 underline-offset-[6px] ${
              starActive ? 'decoration-cyber-brand' : 'decoration-transparent'
            }`}
          >
            Profile
          </span>
        </button>
        {CLUSTERS.map((c, i) => {
          const isActive = focusCluster === i;
          return (
            <button
              key={c.index}
              type="button"
              onMouseEnter={() => onLegendEnter(i)}
              onMouseLeave={onLegendLeave}
              onFocus={() => onLegendEnter(i)}
              onBlur={onLegendLeave}
              onClick={() => onLegendClick(i)}
              aria-pressed={pin?.kind === 'cluster' && pin.i === i}
              className={`${LEGEND_ITEM} ${isActive ? 'text-white' : 'text-cyber-accent hover:text-white'}`}
            >
              <ClusterGlyph shape={c.glyph} color={c.color} size={12} filled={isActive} />
              <span
                className={`whitespace-nowrap underline decoration-1 underline-offset-[6px] ${
                  isActive ? 'decoration-cyber-brand' : 'decoration-transparent'
                }`}
              >
                {c.title}
              </span>
              <span className={`text-[11px] tabular-nums ${isActive ? 'text-cyber-brand' : 'text-cyber-accent/70'}`}>
                {CLUSTER_COUNTS[i]}
              </span>
            </button>
          );
        })}
        {/* The fleet: highlights every ship and names it; following it goes to Projects. */}
        <a
          href="#projects"
          onMouseEnter={() => setHover({ kind: 'fleet' })}
          onMouseLeave={onLegendLeave}
          onFocus={() => setHover({ kind: 'fleet' })}
          onBlur={onLegendLeave}
          className={`${LEGEND_ITEM} ${fleet ? 'text-white' : 'text-cyber-accent hover:text-white'}`}
        >
          <Rocket size={12} className="text-cyber-brand" aria-hidden="true" />
          <span
            className={`whitespace-nowrap underline decoration-1 underline-offset-[6px] ${
              fleet ? 'decoration-cyber-brand' : 'decoration-transparent'
            }`}
          >
            Shipped projects
          </span>
          <span className={`text-[11px] tabular-nums ${fleet ? 'text-cyber-brand' : 'text-cyber-accent/70'}`}>
            {SHIP_COUNT}
          </span>
        </a>
      </div>
    </div>
  );
}
