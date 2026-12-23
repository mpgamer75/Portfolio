'use client';

import { useEffect, useRef } from 'react';
import { useReducedMotion } from 'framer-motion';

const GLYPHS = '0123456789ABCDEF#%$&@+=/';
const CELL_W = 7;
const CELL_H = 11;
/** Radius of the lens, px. */
const LENS = 92;
const DECODE_MS = 1300;

/**
 * Lays an encrypted version of the picture next to it over that picture: it is
 * characters when it first scrolls into view, deciphers in a sweep, and stays
 * clear. With a mouse, a lens shows the characters again around the pointer.
 * `note` (base64) is a line of real text to hide among them.
 *
 * The picture underneath is a normal <img>, so without canvas, or under reduced
 * motion, it is simply there. Must share a positioned parent with the <img>.
 */
export default function CipherVeil({ note }: { note?: string }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const reduced = useReducedMotion();

  useEffect(() => {
    const canvas = ref.current;
    const host = canvas?.parentElement;
    const img = host?.querySelector('img');
    const ctx = canvas?.getContext('2d');
    if (!canvas || !host || !img || !ctx || reduced) return;

    let veil: HTMLCanvasElement | null = null; // the picture as characters
    let w = 0;
    let h = 0;
    let raf = 0;
    let started = 0;
    let done = false;
    const lens = { x: 0, y: 0, r: 0, goal: 0 };

    /** Draws the whole picture as coloured characters, once per size. */
    const build = () => {
      w = host.clientWidth;
      h = host.clientHeight;
      if (!w || !h || !img.complete || !img.naturalWidth) return false;
      canvas.width = w;
      canvas.height = h;
      const cols = Math.ceil(w / CELL_W);
      const rows = Math.ceil(h / CELL_H);
      const small = document.createElement('canvas');
      small.width = cols;
      small.height = rows;
      const sctx = small.getContext('2d', { willReadFrequently: true });
      const out = document.createElement('canvas');
      out.width = w;
      out.height = h;
      const octx = out.getContext('2d');
      if (!sctx || !octx) return false;
      // Same crop as `object-cover` with `object-left-top`.
      const scale = Math.max(w / img.naturalWidth, h / img.naturalHeight);
      sctx.drawImage(img, 0, 0, w / scale, h / scale, 0, 0, cols, rows);
      const pixels = sctx.getImageData(0, 0, cols, rows).data;
      octx.fillStyle = '#050814';
      octx.fillRect(0, 0, w, h);
      octx.font = `700 ${CELL_H}px ui-monospace, monospace`;
      octx.textBaseline = 'top';
      for (let y = 0; y < rows; y++) {
        for (let x = 0; x < cols; x++) {
          const i = (y * cols + x) * 4;
          const light = (pixels[i] * 0.3 + pixels[i + 1] * 0.59 + pixels[i + 2] * 0.11) / 255;
          const glyph = GLYPHS[Math.floor(Math.random() * GLYPHS.length)];
          octx.fillStyle = `rgb(${Math.round(10 + light * 200)}, ${Math.round(78 + light * 177)}, ${Math.round(60 + light * 160)})`;
          octx.fillText(glyph, x * CELL_W, y * CELL_H);
        }
      }
      // A line that reads, among those that do not.
      if (note) {
        const text = atob(note);
        const row = Math.floor(rows * 0.36);
        const from = Math.max(1, Math.floor(cols * 0.16));
        octx.fillStyle = '#050814';
        octx.fillRect(from * CELL_W, row * CELL_H, text.length * CELL_W, CELL_H);
        octx.fillStyle = '#d1fae5';
        for (let i = 0; i < text.length; i++) octx.fillText(text[i], (from + i) * CELL_W, row * CELL_H);
      }
      veil = out;
      return true;
    };

    const frame = (now: number) => {
      raf = 0;
      ctx.clearRect(0, 0, w, h);
      if (!veil) return;
      if (!done) {
        if (!started) started = now;
        const t = Math.min(1, (now - started) / DECODE_MS);
        // Columns clear left to right, each with its own ragged edge.
        const front = t * 1.35;
        const step = CELL_H * 2;
        for (let y = 0; y < h; y += step) {
          const jag = Math.abs(Math.sin(y * 12.9898) * 43758.5453) % 1;
          const x = Math.floor(((front - jag * 0.35) * w) / CELL_W) * CELL_W;
          if (x < w) {
            const from = Math.max(0, x);
            ctx.drawImage(veil, from, y, w - from, step, from, y, w - from, step);
            if (x > 0) {
              ctx.fillStyle = 'rgba(167, 243, 208, 0.9)';
              ctx.fillRect(x, y, 2, step);
            }
          }
        }
        done = t >= 1;
        raf = requestAnimationFrame(frame);
        return;
      }
      lens.r += (lens.goal - lens.r) * 0.2;
      if (lens.r > 1) {
        ctx.save();
        ctx.beginPath();
        ctx.arc(lens.x, lens.y, lens.r, 0, Math.PI * 2);
        ctx.clip();
        ctx.drawImage(veil, 0, 0);
        ctx.restore();
        ctx.beginPath();
        ctx.arc(lens.x, lens.y, lens.r, 0, Math.PI * 2);
        ctx.strokeStyle = '#34d399';
        ctx.lineWidth = 1.5;
        ctx.stroke();
      }
      if (Math.abs(lens.goal - lens.r) > 0.5) raf = requestAnimationFrame(frame);
    };
    const wake = () => {
      if (!raf) raf = requestAnimationFrame(frame);
    };

    const rebuild = () => {
      if (build()) wake();
    };
    // Built and swept once more than half of it is in view.
    const io = new IntersectionObserver(
      ([entry]) => {
        if (!entry.isIntersecting) return;
        io.disconnect();
        if (build()) wake();
        else img.addEventListener('load', rebuild, { once: true });
        ro.observe(host);
      },
      { threshold: 0.55 },
    );
    const ro = new ResizeObserver(() => {
      if (host.clientWidth !== w || host.clientHeight !== h) rebuild();
    });
    io.observe(host);

    const onMove = (event: PointerEvent) => {
      if (event.pointerType !== 'mouse' || !veil) return;
      const r = canvas.getBoundingClientRect();
      lens.x = ((event.clientX - r.left) / r.width) * w;
      lens.y = ((event.clientY - r.top) / r.height) * h;
      lens.goal = LENS;
      wake();
    };
    const onLeave = () => {
      lens.goal = 0;
      wake();
    };
    host.addEventListener('pointermove', onMove);
    host.addEventListener('pointerleave', onLeave);
    return () => {
      cancelAnimationFrame(raf);
      io.disconnect();
      ro.disconnect();
      img.removeEventListener('load', rebuild);
      host.removeEventListener('pointermove', onMove);
      host.removeEventListener('pointerleave', onLeave);
      ctx.clearRect(0, 0, w, h);
    };
  }, [reduced, note]);

  return <canvas ref={ref} aria-hidden="true" className="pointer-events-none absolute inset-0 h-full w-full" />;
}
