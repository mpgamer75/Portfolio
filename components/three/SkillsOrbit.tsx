'use client';

import { useEffect, useRef } from 'react';
import { useReducedMotion } from 'framer-motion';

export interface OrbitDomain {
  title: string;
  color: string;
  /** Planet texture (equirectangular, 2:1) under public/. */
  texture: string;
  /** How many moons to draw: one per skill. */
  moons: number;
}

interface SkillsOrbitProps {
  domains: OrbitDomain[];
  selected: number;
  onSelect: (index: number) => void;
  /** Id of the panel the planets control. */
  panelId: string;
}

const TILT = 0.42;
/** Orbit radii as a share of half the stage width, inner to outer. */
const ORBITS = [0.36, 0.55, 0.73, 0.88];
const PLANET = 46;

/** The optimizer's 384px version of a texture: ~10 KB instead of ~400 KB. */
const small = (src: string) => `url("/_next/image?url=${encodeURIComponent(src)}&w=384&q=50")`;

/**
 * The phone version of the skills system: star, four planets, one moon per
 * skill. No three.js: the orbits and moons are a 2D canvas, the planets are
 * real buttons. Runs only while on screen; still under reduced motion.
 */
export default function SkillsOrbit({ domains, selected, onSelect, panelId }: SkillsOrbitProps) {
  const stageRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const planetRefs = useRef<(HTMLButtonElement | null)[]>([]);
  const selectedRef = useRef(selected);
  const drawRef = useRef<() => void>(() => {});
  const reduced = useReducedMotion();

  useEffect(() => {
    selectedRef.current = selected;
    drawRef.current();
  }, [selected]);

  useEffect(() => {
    const stage = stageRef.current;
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext('2d');
    if (!stage || !canvas || !ctx) return;

    let raf = 0;
    let last = 0;
    let time = 0;
    let visible = false;
    let w = 0;
    let h = 0;

    const draw = () => {
      const half = w / 2;
      const cy = h / 2;
      ctx.clearRect(0, 0, w, h);

      const glow = ctx.createRadialGradient(half, cy, 0, half, cy, half * 0.34);
      glow.addColorStop(0, '#f0fdf8');
      glow.addColorStop(0.2, '#a7f3d0');
      glow.addColorStop(0.32, 'rgba(52,211,153,0.45)');
      glow.addColorStop(1, 'rgba(52,211,153,0)');
      ctx.fillStyle = glow;
      ctx.fillRect(0, 0, w, h);

      domains.forEach((domain, i) => {
        const active = selectedRef.current === i;
        const r = ORBITS[i % ORBITS.length] * half;
        ctx.strokeStyle = active ? 'rgba(52,211,153,0.75)' : 'rgba(167,243,208,0.2)';
        ctx.lineWidth = active ? 1.5 : 1;
        ctx.beginPath();
        ctx.ellipse(half, cy, r, r * TILT * 1.25, 0, 0, Math.PI * 2);
        ctx.stroke();

        // Outer planets are slower; the start angles keep them apart.
        const a = 0.6 + i * 2.25 + (time * 0.3) / Math.pow(1 + i * 0.55, 1.5);
        const x = half + Math.cos(a) * r;
        const y = cy + Math.sin(a) * r * TILT * 1.25;
        const near = (Math.sin(a) + 1) / 2;
        const scale = 0.72 + 0.34 * near + (active ? 0.16 : 0);
        const el = planetRefs.current[i];
        if (el) {
          el.style.transform = `translate(${(x - PLANET / 2).toFixed(1)}px, ${(y - PLANET / 2).toFixed(1)}px) scale(${scale.toFixed(3)})`;
          el.style.zIndex = String(1 + Math.round(near * 10));
          el.style.setProperty('--spin', `${(-time * 5).toFixed(1)}px`);
          // Lit from the star, wherever the planet is.
          el.style.setProperty('--lx', `${(50 - Math.cos(a) * 38).toFixed(0)}%`);
          el.style.setProperty('--ly', `${(50 - Math.sin(a) * 30).toFixed(0)}%`);
        }

        const mr = (PLANET / 2) * scale + 8;
        ctx.fillStyle = domain.color;
        for (let m = 0; m < domain.moons; m++) {
          const ma = (m / domain.moons) * Math.PI * 2 + time * 0.55;
          ctx.globalAlpha = (active ? 0.95 : 0.5) * (0.55 + 0.45 * Math.sin(ma));
          ctx.beginPath();
          ctx.arc(x + Math.cos(ma) * mr, y + Math.sin(ma) * mr * 0.5, active ? 2.1 : 1.5, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.globalAlpha = 1;
      });
    };
    drawRef.current = draw;

    const tick = (now: number) => {
      time += last ? Math.min(now - last, 50) / 1000 : 0;
      last = now;
      draw();
      raf = requestAnimationFrame(tick);
    };
    const sync = () => {
      const run = visible && !reduced && document.visibilityState === 'visible';
      if (run && !raf) {
        last = 0;
        raf = requestAnimationFrame(tick);
      } else if (!run && raf) {
        cancelAnimationFrame(raf);
        raf = 0;
      }
    };
    const resize = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      w = stage.clientWidth;
      h = stage.clientHeight;
      canvas.width = Math.round(w * dpr);
      canvas.height = Math.round(h * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      draw();
    };

    const ro = new ResizeObserver(resize);
    ro.observe(stage);
    const io = new IntersectionObserver(([entry]) => {
      visible = entry.isIntersecting;
      sync();
    });
    io.observe(stage);
    document.addEventListener('visibilitychange', sync);
    return () => {
      cancelAnimationFrame(raf);
      ro.disconnect();
      io.disconnect();
      document.removeEventListener('visibilitychange', sync);
      drawRef.current = () => {};
    };
  }, [domains, reduced]);

  return (
    <div ref={stageRef} className="relative h-64 w-full" role="group" aria-label="Skill domains">
      <canvas ref={canvasRef} aria-hidden="true" className="absolute inset-0 h-full w-full" />
      {domains.map((domain, i) => (
        <button
          key={domain.title}
          ref={(el) => {
            planetRefs.current[i] = el;
          }}
          type="button"
          aria-pressed={selected === i}
          aria-controls={panelId}
          aria-label={domain.title}
          onClick={() => onSelect(i)}
          className="orbit-planet"
          style={{ width: PLANET, height: PLANET, backgroundImage: small(domain.texture) }}
        />
      ))}
    </div>
  );
}
