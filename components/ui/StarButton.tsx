'use client';

import { useEffect, useRef, useState } from 'react';
import { useReducedMotion } from 'framer-motion';
import { NOVA_BLAST, requestNova, starState, wakeStar } from '@/lib/star';

interface StarButtonProps {
  /** Which anchor this is; the backdrop forms the star here. */
  place: 'home' | 'contact';
  className?: string;
}

/**
 * The hit area over the star, and the anchor the backdrop draws it at. Hold it
 * (pointer, or Space/Enter) and the star charges until it goes nova. A plain
 * click from assistive tech sets it off directly.
 */
export default function StarButton({ place, className = '' }: StarButtonProps) {
  const ref = useRef<HTMLButtonElement>(null);
  const reduced = useReducedMotion();
  const [used, setUsed] = useState(false);

  useEffect(() => {
    const onBlast = () => setUsed(true);
    // Released anywhere: the pointer may have left the disc by then.
    const release = () => {
      starState.holding = false;
    };
    window.addEventListener(NOVA_BLAST, onBlast);
    window.addEventListener('pointerup', release);
    window.addEventListener('pointercancel', release);
    window.addEventListener('blur', release);
    return () => {
      release();
      window.removeEventListener(NOVA_BLAST, onBlast);
      window.removeEventListener('pointerup', release);
      window.removeEventListener('pointercancel', release);
      window.removeEventListener('blur', release);
    };
  }, []);

  const hold = () => {
    if (reduced) return;
    starState.holding = true;
    wakeStar();
  };

  return (
    <button
      ref={ref}
      type="button"
      data-star-anchor={place}
      data-lock="none"
      aria-label="Hold to make the star go nova (decorative)"
      onPointerDown={(e) => e.button === 0 && hold()}
      onKeyDown={(e) => {
        if (e.key !== ' ' && e.key !== 'Enter') return;
        e.preventDefault();
        if (!e.repeat) hold();
      }}
      onKeyUp={() => {
        starState.holding = false;
      }}
      onBlur={() => {
        starState.holding = false;
      }}
      onClick={(e) => {
        // Pointer clicks carry detail >= 1 and are handled by holding.
        if (e.detail === 0) requestNova();
      }}
      onContextMenu={(e) => e.preventDefault()}
      className={`star-button ${className}`}
    >
      <svg viewBox="0 0 100 100" aria-hidden="true" className="star-ring">
        <circle cx="50" cy="50" r="49" pathLength={1} />
      </svg>
      <span aria-hidden="true" className="star-hint" data-used={used || undefined}>
        hold the star
      </span>
    </button>
  );
}
