'use client';

import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { FLIGHT_JUMP } from '@/lib/site';
import { starState, wakeStar } from '@/lib/star';

export interface FlightStop {
  key: string;
  /** Short name on the scrubber. */
  label: string;
  /** Year shown while this stop is in front. */
  year: string;
  /** Shown large beside the card. */
  company: string;
  detail: string;
  content: ReactNode;
}

/** Scroll distance per stop, in viewport heights. */
const LEG = 0.95;
/** Share of each leg spent parked in front of a stop, for reading. */
const DWELL = 0.46;

const smooth = (t: number) => t * t * t * (t * (6 * t - 15) + 10);

/** Scroll position (in stops) → flight position: parked near whole numbers. */
function park(s: number) {
  const i = Math.floor(s);
  const f = s - i;
  const half = DWELL / 2;
  return i + smooth(Math.min(1, Math.max(0, (f - half) / (1 - DWELL))));
}

/**
 * A flight through time: the section is pinned while scrolling carries the
 * visitor from one stop to the next, through the backdrop's star tunnel. Every
 * stop is fully readable while parked, and the scrubber jumps to any of them.
 *
 * Only for tall desktop windows with motion allowed; ExperienceSection renders
 * the plain timeline everywhere else.
 */
export default function TimeFlight({ heading, stops }: { heading: ReactNode; stops: FlightStop[] }) {
  const trackRef = useRef<HTMLDivElement>(null);
  const cardRefs = useRef<(HTMLLIElement | null)[]>([]);
  const lineRef = useRef<HTMLSpanElement>(null);
  const [current, setCurrent] = useState(0);
  const last = stops.length - 1;

  useEffect(() => {
    const track = trackRef.current;
    if (!track) return;
    let raf = 0;
    let at = -1;
    let shown = 0;

    const frame = () => {
      raf = 0;
      const rect = track.getBoundingClientRect();
      const vh = window.innerHeight;
      const s = Math.min(last, Math.max(0, -rect.top / (vh * LEG)));
      const goal = park(s);
      at = at < 0 ? goal : at + (goal - at) * 0.14;
      if (Math.abs(goal - at) < 0.0008) at = goal;

      cardRefs.current.forEach((card, i) => {
        if (!card) return;
        const d = i - at; // stops ahead (+) or behind (−)
        const side = i % 2 ? 1 : -1;
        // Ahead: small, up in the tunnel, turned towards us. Behind: it rushes
        // past the visitor's right shoulder. Never over the text on the left.
        const x = d > 0 ? d * (side > 0 ? 900 : 340) : -d * 900;
        const y = d > 0 ? -d * (side > 0 ? 150 : 420) : -d * 160;
        const z = d > 0 ? -d * 1500 : -d * 1050;
        const opacity = d > 0 ? Math.max(0, 1 - d * 0.68) : Math.max(0, 1 + d * 2.1);
        card.style.transform = `translate3d(${x.toFixed(1)}px, ${y.toFixed(1)}px, ${z.toFixed(1)}px) rotateY(${(Math.max(-1, Math.min(1, d)) * -26).toFixed(2)}deg)`;
        card.style.opacity = opacity.toFixed(3);
        card.style.zIndex = String(100 - i);
        card.style.pointerEvents = Math.abs(d) < 0.3 ? 'auto' : 'none';
      });
      lineRef.current?.style.setProperty('transform', `scaleX(${last ? at / last : 1})`);
      const near = Math.round(at);
      if (near !== shown) {
        shown = near;
        setCurrent(near);
      }

      // The tunnel opens as the section takes the screen and closes on the way out.
      const enter = Math.min(1, Math.max(0, 1 - rect.top / (vh * 0.6)));
      const leave = Math.min(1, Math.max(0, (rect.bottom - vh * 0.35) / (vh * 0.6)));
      starState.flight = Math.min(enter, leave);
      starState.flightZ = at * 0.55;
      wakeStar();
      if (at !== goal) raf = requestAnimationFrame(frame);
    };
    const wake = () => {
      if (!raf) raf = requestAnimationFrame(frame);
    };
    wake();
    window.addEventListener('scroll', wake, { passive: true });
    window.addEventListener('resize', wake);
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener('scroll', wake);
      window.removeEventListener('resize', wake);
      starState.flight = 0;
      wakeStar();
    };
  }, [last]);

  const jump = useCallback((i: number) => {
    const track = trackRef.current;
    if (!track) return;
    const top = track.getBoundingClientRect().top + window.scrollY;
    window.scrollTo({ top: top + i * LEG * window.innerHeight, behavior: 'smooth' });
  }, []);

  useEffect(() => {
    const onJump = (event: Event) => jump((event as CustomEvent<number>).detail);
    window.addEventListener(FLIGHT_JUMP, onJump);
    return () => window.removeEventListener(FLIGHT_JUMP, onJump);
  }, [jump]);


  return (
    <div ref={trackRef} className="w-full" style={{ height: `${(last * LEG + 1) * 100}vh` }}>
      <div className="sticky top-0 h-[calc(100vh-var(--bar)-var(--dock))] overflow-hidden">
        {/* Left: where and when. Right: the card, and the tunnel it comes out of. */}
        <div className="pointer-events-none absolute inset-y-0 left-[var(--gutter)] z-10 flex w-[calc(41vw-var(--gutter)*1.4)] flex-col justify-center gap-[5vh] pb-16 pt-20">
          <div className="flight-heading">{heading}</div>
          <div key={current} aria-hidden="true" className="flight-facts">
            <span className="flight-year">{stops[current].year}</span>
            <span className="mt-4 block text-[length:clamp(1.15rem,1.7vw,2.4rem)] font-semibold leading-tight text-cyber-brand">
              {stops[current].company}
            </span>
            <span className="mt-2 block font-mono text-[length:clamp(0.75rem,0.9vw,1.15rem)] leading-relaxed text-cyber-accent">
              {stops[current].detail}
            </span>
          </div>
        </div>

        <ol className="flight-stage">
          {stops.map((stop, i) => (
            <li
              key={stop.key}
              ref={(el) => {
                cardRefs.current[i] = el;
              }}
              aria-current={i === current ? 'step' : undefined}
              className="flight-card"
              style={{ opacity: i === 0 ? 1 : 0 }}
            >
              {stop.content}
            </li>
          ))}
        </ol>

        <nav aria-label="Career stops" className="absolute inset-x-0 bottom-5 z-10 px-[var(--gutter)]">
          <span aria-hidden="true" className="absolute inset-x-[var(--gutter)] top-[5px] h-px bg-cyber-primary/15">
            <span ref={lineRef} className="absolute inset-0 origin-left bg-cyber-brand" style={{ transform: 'scaleX(0)' }} />
          </span>
          <ul className="flex justify-between">
            {stops.map((stop, i) => (
              <li key={stop.key} className={`relative h-11 ${i === 0 || i === last ? 'w-[11px]' : 'w-0'}`}>
                <button
                  type="button"
                  onClick={() => jump(i)}
                  aria-current={i === current ? 'step' : undefined}
                  className={`flight-stop ${i === 0 ? 'left-0 items-start' : i === last ? 'right-0 items-end' : 'left-1/2 -translate-x-1/2 items-center'}`}
                  data-passed={i <= current || undefined}
                >
                  <span aria-hidden="true" className="flight-dot" />
                  <span>{stop.label}</span>
                </button>
              </li>
            ))}
          </ul>
        </nav>
      </div>
    </div>
  );
}
