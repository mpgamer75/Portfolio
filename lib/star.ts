/**
 * The page's channel to the star backdrop (components/three/StarBackdrop.tsx).
 *
 * `starState` is plain mutable state read once per frame by the render loop, so
 * scroll-driven components can steer the sky without re-rendering React. The
 * two events are for things that happen at a moment.
 */
export const starState = {
  /** The visitor is holding the star: it charges, and blows when full. */
  holding: false,
  /** 0 = flat starfield, 1 = flying through it (Experience). */
  flight: 0,
  /** Distance flown, in tunnel lengths. */
  flightZ: 0,
};

/** Fired on window to make the star go nova now (console, assistive tech). */
export const NOVA_REQUEST = 'star:nova';
/** Fired on window by the backdrop at the moment of the blast. */
export const NOVA_BLAST = 'star:blast';
/** Fired on window when `starState` changes outside a scroll event. */
export const STAR_WAKE = 'star:wake';

export interface BlastDetail {
  /** Centre of the blast, viewport px. */
  x: number;
  y: number;
  /** Speed of the shock front, px per second. */
  speed: number;
}

export const wakeStar = () => window.dispatchEvent(new Event(STAR_WAKE));
export const requestNova = () => window.dispatchEvent(new Event(NOVA_REQUEST));

/**
 * Knocks every on-screen `[data-shock]` element away from the blast as the
 * front reaches it. Uses the individual `translate` property, so it adds to
 * whatever transform the element already has.
 */
export function shockPage({ x, y, speed }: BlastDetail) {
  for (const el of document.querySelectorAll<HTMLElement>('[data-shock]')) {
    const r = el.getBoundingClientRect();
    if (r.bottom < 0 || r.top > window.innerHeight) continue;
    const dx = r.left + r.width / 2 - x;
    const dy = r.top + r.height / 2 - y;
    const d = Math.hypot(dx, dy) || 1;
    const push = 14 + 5000 / (d + 120);
    el.animate(
      [
        { translate: '0 0', easing: 'cubic-bezier(0.1, 0.8, 0.3, 1)' },
        { translate: `${(dx / d) * push}px ${(dy / d) * push}px`, offset: 0.25, easing: 'cubic-bezier(0.34, 1.4, 0.5, 1)' },
        { translate: '0 0' },
      ],
      { duration: 1000, delay: (d / speed) * 1000 },
    );
  }
}
