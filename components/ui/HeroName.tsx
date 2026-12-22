'use client';

import { useEffect, useRef } from 'react';
import { useReducedMotion } from 'framer-motion';
import { NOVA_BLAST, type BlastDetail } from '@/lib/star';

const LINES = ['Charles', 'Lantigua Jorge'];
const GLYPHS = '!@#$%^&*+-=[]{}<>?/\\01ABCDEF';
/** Letters within this many px of the pointer react. */
const REACH = 190;

/**
 * The name, one span per letter:
 *  - decrypts from left to right on load;
 *  - thins out and turns emerald around the pointer (the face is monospaced and
 *    variable, so weight changes never move a neighbour);
 *  - is knocked over by the star's shock front, letter by letter, as it passes.
 * All of it is written straight to the DOM; the server HTML is the plain name.
 */
export default function HeroName() {
  const ref = useRef<HTMLSpanElement>(null);
  const reduced = useReducedMotion();

  useEffect(() => {
    const root = ref.current;
    if (!root || reduced) return;
    const letters = Array.from(root.querySelectorAll<HTMLElement>('[data-char]'));
    const heat = new Float32Array(letters.length);
    let centres: { x: number; y: number }[] = [];
    let raf = 0;
    let px = -9999;
    let py = -9999;

    // ── Decrypt ──
    let revealed = 0;
    const timer = window.setInterval(() => {
      revealed += 1;
      letters.forEach((el, i) => {
        const done = i < revealed;
        el.textContent = done ? el.dataset.char! : GLYPHS[Math.floor(Math.random() * GLYPHS.length)];
        el.classList.toggle('is-cipher', !done);
      });
      if (revealed >= letters.length) window.clearInterval(timer);
    }, 38);

    // ── Pointer ── (page coordinates, so scrolling never stales them)
    const measure = () => {
      centres = letters.map((el) => {
        const r = el.getBoundingClientRect();
        return { x: r.left + r.width / 2 + window.scrollX, y: r.top + r.height / 2 + window.scrollY };
      });
    };
    const frame = () => {
      raf = 0;
      let busy = false;
      letters.forEach((el, i) => {
        const d = Math.hypot(centres[i].x - px, (centres[i].y - py) * 1.2);
        const target = Math.max(0, 1 - d / REACH) ** 1.4;
        const next = heat[i] + (target - heat[i]) * 0.16;
        if (Math.abs(next - heat[i]) < 0.001 && Math.abs(target - next) < 0.01) return;
        heat[i] = next;
        busy = true;
        el.style.setProperty('--heat', next.toFixed(3));
      });
      if (busy) raf = requestAnimationFrame(frame);
    };
    const onMove = (event: PointerEvent) => {
      if (event.pointerType !== 'mouse' || window.scrollY > window.innerHeight) return;
      if (centres.length === 0) measure();
      px = event.clientX + window.scrollX;
      py = event.clientY + window.scrollY;
      if (!raf) raf = requestAnimationFrame(frame);
    };
    const invalidate = () => {
      centres = [];
    };

    // ── Shock front ──
    const onBlast = (event: Event) => {
      const { x, y, speed } = (event as CustomEvent<BlastDetail>).detail;
      for (const el of letters) {
        const r = el.getBoundingClientRect();
        if (r.bottom < 0) return;
        const dx = r.left + r.width / 2 - x;
        const dy = r.top + r.height / 2 - y;
        const d = Math.hypot(dx, dy) || 1;
        const push = 60 + 9000 / (d + 60);
        const spin = (Math.random() - 0.5) * 110;
        el.animate(
          [
            { transform: 'none', easing: 'cubic-bezier(0.1, 0.8, 0.3, 1)' },
            {
              transform: `translate(${(dx / d) * push}px, ${(dy / d) * push + (Math.random() - 0.5) * 50}px) rotate(${spin}deg)`,
              color: '#34d399',
              offset: 0.3,
              easing: 'cubic-bezier(0.5, 0, 0.1, 1)',
            },
            { transform: 'none' },
          ],
          { duration: 1500 + Math.random() * 300, delay: (d / speed) * 1000, fill: 'none' },
        );
      }
    };

    const ro = new ResizeObserver(invalidate);
    ro.observe(root);
    window.addEventListener('pointermove', onMove, { passive: true });
    window.addEventListener(NOVA_BLAST, onBlast);
    return () => {
      window.clearInterval(timer);
      cancelAnimationFrame(raf);
      ro.disconnect();
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener(NOVA_BLAST, onBlast);
      for (const el of letters) {
        el.textContent = el.dataset.char!;
        el.classList.remove('is-cipher');
      }
    };
  }, [reduced]);

  return (
    <>
      <span className="sr-only">{LINES.join(' ')}</span>
      <span ref={ref} aria-hidden="true" className="hero-name">
        {LINES.map((line) => (
          <span key={line} className="block whitespace-nowrap">
            {line.split('').map((char, i) =>
              char === ' ' ? (
                ' '
              ) : (
                <span key={i} data-char={char} className="hero-char">
                  {char}
                </span>
              ),
            )}
          </span>
        ))}
      </span>
    </>
  );
}
