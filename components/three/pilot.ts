/*
 * Pilot mode: the visitor flies through the skills system instead of looking at
 * it. This file is the ship: its controls, its autopilot, what is in its
 * sights, and the cockpit readouts. No three and no React here; the scene
 * (SkillsConstellation) feeds it world positions once a frame and points the
 * camera where the ship is, and PilotHud.tsx is the cockpit's markup.
 *
 * Everything is in world space. The camera looks down -z at yaw 0.
 */

import { blip, hold } from '@/lib/sound';

export const PILOT = {
  /** The visitor is in the seat. */
  on: false,
  /** 0 = the overview's long lens, looking straight ahead; 1 = the cockpit's wide one. */
  k: 0,
  x: 0,
  y: 0,
  z: 0,
  yaw: 0,
  pitch: 0,
  roll: 0,
  speed: 0,
  /** Arrival run: seconds left of the flight from the overview to the start position. */
  intro: 0,
  /** Stick, -1..1 (the pointer's place on the stage). */
  stickX: 0,
  stickY: 0,
  /** Held controls. */
  forward: false,
  back: false,
  left: false,
  right: false,
  up: false,
  down: false,
  boost: false,
  /** The mouse button is held: thrust. */
  trigger: false,
  /** Body the autopilot is flying to, or -1. */
  auto: -1,
  /** Body in the sights, its distance, and whether it is close enough to scan. */
  target: -1,
  distance: 0,
  inRange: false,
  /** Scan under way: which body, and how far along (0..1). */
  scanning: -1,
  scan: 0,
};

const INTRO_SECONDS = 1.7;
/** Where the visitor takes over: above the plane, the whole system ahead. */
const START = { x: 0, y: 5.2, z: 21, pitch: -0.24 };
const FROM = { x: 0, y: 0, z: 0, yaw: 0, pitch: 0 };

const CRUISE = 6.5;
const BOOST = 19;
const TURN = 1.55; // rad/s at full stick
const DEAD_ZONE = 0.14;
/** How far out the visitor can fly (scene units from the star). */
const EDGE = 34;
export const SCAN_SECONDS = 0.7;

export function startPilot(x: number, y: number, z: number): void {
  releaseControls();
  Object.assign(FROM, { x, y, z, yaw: PILOT.yaw, pitch: PILOT.pitch });
  Object.assign(PILOT, { on: true, x, y, z, roll: 0, speed: 0, intro: INTRO_SECONDS, auto: -1, target: -1, scanning: -1, scan: 0 });
}

export function releaseControls(): void {
  PILOT.stickX = PILOT.stickY = 0;
  PILOT.forward = PILOT.back = PILOT.left = PILOT.right = PILOT.up = PILOT.down = PILOT.boost = PILOT.trigger = false;
}

export function stopPilot(): void {
  releaseControls();
  PILOT.on = false;
  PILOT.auto = PILOT.target = PILOT.scanning = -1;
  PILOT.speed = 0;
  hold('engine', 0);
}

/** Hands the ship to the autopilot (any manual input takes it back). */
export function flyTo(body: number): void {
  PILOT.auto = body;
  PILOT.scanning = -1;
  PILOT.trigger = false;
}

const clamp = (v: number, lo: number, hi: number) => (v < lo ? lo : v > hi ? hi : v);
const stick = (v: number) => {
  const a = Math.abs(v);
  if (a < DEAD_ZONE) return 0;
  const t = (Math.min(a, 1) - DEAD_ZONE) / (1 - DEAD_ZONE);
  return Math.sign(v) * t * t * (1.6 - 0.6 * t);
};
const wrap = (a: number) => a - Math.PI * 2 * Math.round(a / (Math.PI * 2));

/** How near the ship parks to a body of this radius, and from how far it can scan it. */
const standOff = (r: number) => 1.15 + r * 3.1;
const scanRange = (r: number) => 4.2 + r * 4;

export interface Bodies {
  count: number;
  /** World positions, xyz per body. */
  world: Float32Array;
  /** Radii, scene units. */
  radius: Float32Array;
  /** 1 = solid enough to bump into (the star and the planets). */
  solid: Uint8Array;
}

export interface PilotEvents {
  onScanned: (body: number) => void;
}

export function stepPilot(dt: number, bodies: Bodies, events: PilotEvents): void {
  const { count, world, radius, solid } = bodies;

  if (PILOT.intro > 0) {
    PILOT.intro = Math.max(0, PILOT.intro - dt);
    const t = 1 - PILOT.intro / INTRO_SECONDS;
    const e = t * t * t * (t * (6 * t - 15) + 10);
    PILOT.x = FROM.x + (START.x - FROM.x) * e;
    PILOT.y = FROM.y + (START.y - FROM.y) * e;
    PILOT.z = FROM.z + (START.z - FROM.z) * e;
    const turn = Math.PI * 2 * Math.round(FROM.yaw / (Math.PI * 2));
    PILOT.yaw = FROM.yaw + (turn - FROM.yaw) * e;
    PILOT.pitch = FROM.pitch + (START.pitch - FROM.pitch) * e;
    return;
  }

  const sx = clamp(stick(PILOT.stickX) + (PILOT.right ? 0.85 : 0) - (PILOT.left ? 0.85 : 0), -1, 1);
  const sy = clamp(stick(PILOT.stickY) + (PILOT.up ? 0.7 : 0) - (PILOT.down ? 0.7 : 0), -1, 1);
  const thrust = PILOT.forward || PILOT.trigger || PILOT.boost;
  // A thrust key takes the ship back. The pointer alone does not: it has to
  // cross the stage to reach anything.
  if (PILOT.auto >= 0 && (thrust || PILOT.back || PILOT.left || PILOT.right || PILOT.up || PILOT.down)) PILOT.auto = -1;

  let yawRate = -sx * TURN;
  let pitchRate = sy * TURN * 0.75;
  let want = PILOT.boost ? BOOST : thrust ? CRUISE : PILOT.back ? -CRUISE * 0.5 : 0;

  if (PILOT.auto >= 0) {
    const i = PILOT.auto;
    const dx = world[i * 3] - PILOT.x;
    const dy = world[i * 3 + 1] - PILOT.y;
    const dz = world[i * 3 + 2] - PILOT.z;
    const d = Math.hypot(dx, dy, dz) || 1;
    const yawError = wrap(Math.atan2(-dx, -dz) - PILOT.yaw);
    const pitchError = Math.asin(clamp(dy / d, -1, 1)) - PILOT.pitch;
    yawRate = clamp(yawError * 3.4, -2.6, 2.6);
    pitchRate = clamp(pitchError * 3.4, -2, 2);
    const off = Math.hypot(yawError, pitchError);
    const left = d - standOff(radius[i]);
    // Turn first, then go: fast when far, gently at the end.
    want = off > 0.6 ? 0 : clamp(left * 1.9, -3, 21) * (1 - off / 0.6);
    if (Math.abs(left) < 0.3 && off < 0.05 && PILOT.scanning < 0) {
      PILOT.auto = -1;
      PILOT.target = i;
      PILOT.scanning = i;
      PILOT.scan = 0;
      want = 0;
    }
  }

  const ease = 1 - Math.exp(-dt * (Math.abs(want) > Math.abs(PILOT.speed) ? 2.4 : 3.4));
  PILOT.speed += (want - PILOT.speed) * ease;
  PILOT.yaw += yawRate * dt;
  PILOT.pitch = clamp(PILOT.pitch + pitchRate * dt, -1.3, 1.3);
  PILOT.roll += (yawRate * 0.13 - PILOT.roll) * (1 - Math.exp(-dt * 4));

  const cp = Math.cos(PILOT.pitch);
  const fx = -Math.sin(PILOT.yaw) * cp;
  const fy = Math.sin(PILOT.pitch);
  const fz = -Math.cos(PILOT.yaw) * cp;
  PILOT.x += fx * PILOT.speed * dt;
  PILOT.y += fy * PILOT.speed * dt;
  PILOT.z += fz * PILOT.speed * dt;

  // Solid bodies push the ship round them; the edge of the system holds it in.
  for (let i = 0; i < count; i++) {
    if (!solid[i]) continue;
    const dx = PILOT.x - world[i * 3];
    const dy = PILOT.y - world[i * 3 + 1];
    const dz = PILOT.z - world[i * 3 + 2];
    const d = Math.hypot(dx, dy, dz) || 1;
    const keep = radius[i] * 1.25 + 0.95;
    if (d < keep) {
      const push = keep / d;
      PILOT.x = world[i * 3] + dx * push;
      PILOT.y = world[i * 3 + 1] + dy * push;
      PILOT.z = world[i * 3 + 2] + dz * push;
    }
  }
  const far = Math.hypot(PILOT.x, PILOT.y, PILOT.z);
  if (far > EDGE) {
    const k = EDGE / far;
    PILOT.x *= k;
    PILOT.y *= k;
    PILOT.z *= k;
  }

  // ── Sights: the body nearest the middle of the view, near ones first ──
  let best = -1;
  let bestScore = Infinity;
  let bestDistance = 0;
  for (let i = 0; i < count; i++) {
    const dx = world[i * 3] - PILOT.x;
    const dy = world[i * 3 + 1] - PILOT.y;
    const dz = world[i * 3 + 2] - PILOT.z;
    const d = Math.hypot(dx, dy, dz);
    if (d > 26) continue;
    const angle = Math.acos(clamp((dx * fx + dy * fy + dz * fz) / (d || 1), -1, 1));
    const cone = 0.16 + Math.atan(radius[i] / d);
    if (angle > cone) continue;
    // What is already in the sights has to be clearly beaten to lose them.
    const score = (angle + 0.05) * (1 + d * 0.12) * (i === PILOT.target ? 0.7 : 1);
    if (score < bestScore) {
      bestScore = score;
      best = i;
      bestDistance = d;
    }
  }
  if (PILOT.auto >= 0 || PILOT.scanning >= 0) {
    best = PILOT.auto >= 0 ? PILOT.auto : PILOT.scanning;
    bestDistance = Math.hypot(world[best * 3] - PILOT.x, world[best * 3 + 1] - PILOT.y, world[best * 3 + 2] - PILOT.z);
  }
  PILOT.target = best;
  PILOT.distance = bestDistance;
  PILOT.inRange = best >= 0 && bestDistance < scanRange(radius[best]);

  if (PILOT.scanning >= 0) {
    PILOT.scan += dt / SCAN_SECONDS;
    if (!PILOT.inRange) PILOT.scanning = -1;
    else if (PILOT.scan >= 1) {
      const done = PILOT.scanning;
      PILOT.scanning = -1;
      PILOT.scan = 0;
      blip(1180, 0.16);
      events.onScanned(done);
    }
  }
}

/** The scan key: scans what is in the sights, or flies to it first if it is far. */
export function scanTarget(): void {
  if (PILOT.target < 0 || PILOT.scanning >= 0 || PILOT.intro > 0) return;
  if (PILOT.inRange) {
    PILOT.auto = -1;
    PILOT.scanning = PILOT.target;
    PILOT.scan = 0;
  } else {
    flyTo(PILOT.target);
  }
}

/* ── Cockpit readouts, written straight to the DOM ────────────────────────── */

export const HUD: {
  sight: HTMLElement | null;
  name: HTMLElement | null;
  hint: HTMLElement | null;
  speed: HTMLElement | null;
  bar: HTMLElement | null;
  stick: HTMLElement | null;
  map: HTMLCanvasElement | null;
} = { sight: null, name: null, hint: null, speed: null, bar: null, stick: null, map: null };

const setText = (el: HTMLElement | null, text: string) => {
  if (el && el.textContent !== text) el.textContent = text;
};

let mapClock = 0;

export function drawHud(
  dt: number,
  /** Screen place of the target: x, y, on-screen radius, visible. */
  at: { x: number; y: number; r: number; on: boolean },
  label: string,
  auPerUnit: number,
  map: { orbits: number[]; colors: string[]; planets: number[]; world: Float32Array; scanned: ReadonlySet<number> },
): void {
  const { sight } = HUD;
  if (sight) {
    const on = at.on && PILOT.target >= 0 && PILOT.intro <= 0;
    sight.style.opacity = on ? '1' : '0';
    if (on) {
      const half = clamp(at.r * 1.35, 17, 210);
      sight.style.transform = `translate3d(${at.x.toFixed(1)}px, ${at.y.toFixed(1)}px, 0)`;
      sight.style.setProperty('--half', `${half.toFixed(1)}px`);
      sight.style.setProperty('--scan', PILOT.scanning >= 0 ? PILOT.scan.toFixed(3) : '0');
      sight.dataset.range = PILOT.inRange ? 'in' : 'out';
      setText(HUD.name, label);
      setText(
        HUD.hint,
        PILOT.scanning >= 0
          ? 'scanning'
          : PILOT.auto >= 0
            ? `autopilot, ${(PILOT.distance * auPerUnit).toFixed(2)} AU`
            : PILOT.inRange
              ? 'E to scan'
              : `${(PILOT.distance * auPerUnit).toFixed(2)} AU, E to fly there`,
      );
    }
  }
  hold('engine', 0.12 + clamp(Math.abs(PILOT.speed) / BOOST, 0, 1) * 0.88);
  setText(HUD.speed, Math.abs(PILOT.speed * auPerUnit).toFixed(2));
  if (HUD.bar) HUD.bar.style.transform = `scaleX(${clamp(Math.abs(PILOT.speed) / BOOST, 0, 1).toFixed(3)})`;
  if (HUD.stick) {
    HUD.stick.style.transform = `translate3d(${(PILOT.stickX * 26).toFixed(1)}px, ${(-PILOT.stickY * 26).toFixed(1)}px, 0)`;
  }

  mapClock += dt;
  const canvas = HUD.map;
  if (!canvas || mapClock < 0.05) return;
  mapClock = 0;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  const size = canvas.width;
  const mid = size / 2;
  const unit = (size / 2 - 8) / 22;
  ctx.clearRect(0, 0, size, size);
  ctx.lineWidth = 2;
  ctx.strokeStyle = 'rgba(52, 211, 153, 0.28)';
  for (const r of map.orbits) {
    ctx.beginPath();
    ctx.arc(mid, mid, r * unit, 0, Math.PI * 2);
    ctx.stroke();
  }
  ctx.fillStyle = '#ecfdf5';
  ctx.beginPath();
  ctx.arc(mid, mid, 7, 0, Math.PI * 2);
  ctx.fill();
  map.planets.forEach((body, c) => {
    const x = mid + map.world[body * 3] * unit;
    const y = mid + map.world[body * 3 + 2] * unit;
    ctx.fillStyle = map.colors[c];
    ctx.beginPath();
    ctx.arc(x, y, 8, 0, Math.PI * 2);
    ctx.fill();
    if (PILOT.auto === body || PILOT.target === body) {
      ctx.strokeStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(x, y, 14, 0, Math.PI * 2);
      ctx.stroke();
    }
  });
  ctx.save();
  ctx.translate(mid + PILOT.x * unit, mid + PILOT.z * unit);
  ctx.rotate(-PILOT.yaw);
  ctx.fillStyle = 'rgba(52, 211, 153, 0.16)';
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.arc(0, 0, 90, -Math.PI / 2 - 0.72, -Math.PI / 2 + 0.72);
  ctx.fill();
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.moveTo(0, -13);
  ctx.lineTo(9, 10);
  ctx.lineTo(0, 5);
  ctx.lineTo(-9, 10);
  ctx.fill();
  ctx.restore();
}
