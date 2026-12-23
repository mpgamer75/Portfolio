'use client';

import { useEffect, useRef } from 'react';

const GLYPHS = 'アイウエオカキクケコサシスセソ0123456789ABCDEF<>/#$';
const CELL = 18;
const SECONDS = 7;

/** The `matrix` command: characters rain over the page until a key, a click, or seven seconds. */
export default function DigitalRain({ onDone }: { onDone: () => void }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const done = useRef(onDone);
  useEffect(() => {
    done.current = onDone;
  }, [onDone]);

  useEffect(() => {
    const canvas = ref.current;
    const ctx = canvas?.getContext('2d');
    if (!canvas || !ctx) return;
    canvas.width = window.innerWidth;
    canvas.height = window.innerHeight;
    ctx.fillStyle = '#050814';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.font = `700 ${CELL - 3}px ui-monospace, monospace`;
    const drops = Array.from({ length: Math.ceil(canvas.width / CELL) }, () => -Math.random() * 40);
    const end = () => done.current();
    const timer = window.setTimeout(end, SECONDS * 1000);
    let raf = 0;
    let last = 0;
    const frame = (now: number) => {
      raf = requestAnimationFrame(frame);
      if (now - last < 42) return;
      last = now;
      ctx.fillStyle = 'rgba(5, 8, 20, 0.16)';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      drops.forEach((y, i) => {
        ctx.fillStyle = Math.random() < 0.12 ? '#ecfdf5' : '#34d399';
        ctx.fillText(GLYPHS[Math.floor(Math.random() * GLYPHS.length)], i * CELL, y * CELL);
        drops[i] = y * CELL > canvas.height && Math.random() > 0.96 ? 0 : y + 1;
      });
    };
    raf = requestAnimationFrame(frame);
    // Not the Enter that started it: that key is still on its way up.
    const armed = window.setTimeout(() => {
      window.addEventListener('keydown', end);
      window.addEventListener('pointerdown', end);
    }, 300);
    return () => {
      cancelAnimationFrame(raf);
      window.clearTimeout(timer);
      window.clearTimeout(armed);
      window.removeEventListener('keydown', end);
      window.removeEventListener('pointerdown', end);
    };
  }, []);

  return <canvas ref={ref} aria-hidden="true" className="fixed inset-0 z-modal h-full w-full" />;
}
