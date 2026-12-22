'use client';

import { useRef, type PointerEvent, type ReactNode } from 'react';
import { useReducedMotion } from 'framer-motion';

/**
 * A card that tilts in 3D towards the pointer, with a holographic foil that
 * slides against the tilt. Only custom properties change on move; the look
 * lives in globals.css (`.holo-*`). Mouse only, and flat under reduced motion.
 */
export default function HoloCard({ children, className = '' }: { children: ReactNode; className?: string }) {
  const ref = useRef<HTMLDivElement>(null);
  const reduced = useReducedMotion();

  const onMove = (event: PointerEvent<HTMLDivElement>) => {
    const el = ref.current;
    if (!el || reduced || event.pointerType !== 'mouse') return;
    // The wrapper never tilts, so its box is stable to measure against.
    const r = el.getBoundingClientRect();
    el.style.setProperty('--hx', ((event.clientX - r.left) / r.width).toFixed(3));
    el.style.setProperty('--hy', ((event.clientY - r.top) / r.height).toFixed(3));
    el.dataset.active = '';
  };
  const onLeave = () => {
    const el = ref.current;
    if (!el) return;
    el.style.setProperty('--hx', '0.5');
    el.style.setProperty('--hy', '0.5');
    delete el.dataset.active;
  };

  return (
    <div ref={ref} className={`holo ${className}`} onPointerMove={onMove} onPointerLeave={onLeave}>
      <div className="holo-card">
        <div className="holo-media">{children}</div>
        <span aria-hidden="true" className="holo-foil" />
        <span aria-hidden="true" className="holo-glare" />
        <span aria-hidden="true" className="holo-frame" />
      </div>
    </div>
  );
}
