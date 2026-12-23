'use client';

import Image from 'next/image';
import { useRef, type PointerEvent } from 'react';
import { useReducedMotion } from 'framer-motion';

/** Copies of the badge stacked behind it: they are its edge when it turns. */
const EDGE = Array.from({ length: 9 }, (_, i) => i + 1);

/**
 * A certification badge as a solid medal: it leans after the pointer, shows
 * its thickness as it turns, and spins once round when clicked. Decorative
 * (the text beside it says everything), so it stays out of the tab order.
 */
export default function Medal({ src }: { src: string }) {
  const ref = useRef<HTMLDivElement>(null);
  const turns = useRef(0);
  const reduced = useReducedMotion();
  const vector = src.endsWith('.svg');

  const onMove = (event: PointerEvent<HTMLDivElement>) => {
    const el = ref.current;
    if (!el || reduced || event.pointerType !== 'mouse') return;
    const r = el.getBoundingClientRect();
    el.style.setProperty('--ry', `${(((event.clientX - r.left) / r.width - 0.5) * 56).toFixed(1)}deg`);
    el.style.setProperty('--rx', `${((0.5 - (event.clientY - r.top) / r.height) * 40).toFixed(1)}deg`);
    el.dataset.held = '';
  };
  const onLeave = () => {
    const el = ref.current;
    if (!el) return;
    el.style.removeProperty('--ry');
    el.style.removeProperty('--rx');
    delete el.dataset.held;
  };
  const spin = () => {
    if (reduced) return;
    turns.current += 1;
    ref.current?.style.setProperty('--turn', `${turns.current * 360}deg`);
  };

  return (
    <div ref={ref} aria-hidden="true" className="medal" data-lock onPointerMove={onMove} onPointerLeave={onLeave} onClick={spin}>
      <div className="medal-sway">
        <div className="medal-turn">
          <div className="medal-body">
            {EDGE.map((i) => (
              <Image key={i} src={src} alt="" fill sizes="320px" unoptimized={vector} className="medal-edge" style={{ transform: `translateZ(${-i * 1.6}px)` }} />
            ))}
            <Image src={src} alt="" fill sizes="320px" unoptimized={vector} className="medal-face" />
          </div>
        </div>
      </div>
      <span className="medal-shadow" />
    </div>
  );
}
