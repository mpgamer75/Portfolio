'use client';

import { useEffect, useRef } from 'react';
import { useReducedMotion } from 'framer-motion';

const TARGETS = 'a[href], button, input, summary, [data-lock]';
/** Corner spacing when nothing is locked. */
const IDLE = 26;

/**
 * Targeting reticle: four corners that trail the pointer and lock on to
 * whatever is interactive under it. It adds to the real cursor, never replaces
 * it. Mouse only; the skills scene has a reticle of its own, so this one hides
 * there (`data-lock="none"` opts anything else out).
 */
export default function Reticle() {
  const ref = useRef<HTMLDivElement>(null);
  const reduced = useReducedMotion();

  useEffect(() => {
    const root = ref.current;
    if (!root || reduced || !window.matchMedia('(hover: hover) and (pointer: fine)').matches) return;
    const box = { x: 0, y: 0, w: IDLE, h: IDLE };
    let px = 0;
    let py = 0;
    let target: Element | null = null;
    let raf = 0;
    let seen = false;

    const frame = () => {
      raf = 0;
      if (target && !target.isConnected) target = null;
      const r = target?.getBoundingClientRect();
      const goal = r
        ? { x: r.left - 6, y: r.top - 6, w: r.width + 12, h: r.height + 12 }
        : { x: px - IDLE / 2, y: py - IDLE / 2, w: IDLE, h: IDLE };
      const k = r ? 0.26 : 0.2;
      let far = 0;
      for (const key of ['x', 'y', 'w', 'h'] as const) {
        const step = goal[key] - box[key];
        box[key] += step * k;
        far = Math.max(far, Math.abs(step));
      }
      root.style.transform = `translate3d(${box.x.toFixed(1)}px, ${box.y.toFixed(1)}px, 0)`;
      root.style.width = `${box.w.toFixed(1)}px`;
      root.style.height = `${box.h.toFixed(1)}px`;
      if (far > 0.4) raf = requestAnimationFrame(frame);
    };
    const wake = () => {
      if (!raf && seen) raf = requestAnimationFrame(frame);
    };
    const pick = (el: Element | null) => {
      // The nearest thing that has an opinion decides: a control locks, a
      // canvas or a `data-lock="none"` area hides the reticle.
      const near = el?.closest(`${TARGETS}, canvas`) ?? null;
      const hidden = !el || !!near?.matches('canvas, [data-lock="none"]');
      const next = hidden ? null : near;
      root.dataset.state = hidden ? 'hidden' : next ? 'locked' : 'idle';
      target = next;
    };
    const onMove = (event: PointerEvent) => {
      if (event.pointerType !== 'mouse') return;
      px = event.clientX;
      py = event.clientY;
      if (!seen) {
        seen = true;
        box.x = px - IDLE / 2;
        box.y = py - IDLE / 2;
      }
      pick(event.target as Element);
      wake();
    };
    // The page moves under a still pointer.
    const onScroll = () => {
      if (!seen) return;
      pick(document.elementFromPoint(px, py));
      wake();
    };
    const onLeave = () => {
      root.dataset.state = 'hidden';
    };
    window.addEventListener('pointermove', onMove, { passive: true });
    window.addEventListener('scroll', onScroll, { passive: true });
    document.documentElement.addEventListener('pointerleave', onLeave);
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('scroll', onScroll);
      document.documentElement.removeEventListener('pointerleave', onLeave);
    };
  }, [reduced]);

  return (
    <div ref={ref} aria-hidden="true" data-state="hidden" className="reticle">
      <i />
      <i />
      <i />
      <i />
    </div>
  );
}
