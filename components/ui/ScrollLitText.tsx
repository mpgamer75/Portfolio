'use client';

import { useRef } from 'react';
import {
  motion,
  useScroll,
  useTransform,
  type MotionValue,
} from 'framer-motion';

interface Part {
  text: string;
  accent?: boolean;
}

function Word({
  progress,
  range,
  accent,
  children,
}: {
  progress: MotionValue<number>;
  range: [number, number];
  accent?: boolean;
  children: string;
}) {
  const opacity = useTransform(progress, range, [0.22, 1]);
  return (
    <motion.span
      data-reveal
      style={{ opacity }}
      className={accent ? 'font-semibold text-cyber-brand' : undefined}
    >
      {children}
    </motion.span>
  );
}

/**
 * A paragraph whose words light up one after the other as it scrolls through
 * the lower half of the screen. Fully lit well before it reaches the middle, so
 * it is never dim where people actually read. Reduced motion: `data-reveal` keeps every
 * word lit (globals.css), so the server and client markup stay identical.
 */
export default function ScrollLitText({ parts, className }: { parts: Part[]; className?: string }) {
  const ref = useRef<HTMLParagraphElement>(null);
  const { scrollYProgress } = useScroll({ target: ref, offset: ['start 0.92', 'end 0.62'] });
  const words = parts.flatMap((part) =>
    part.text.split(' ').map((word) => ({ word, accent: part.accent })),
  );

  return (
    <p ref={ref} className={className}>
      {words.map(({ word, accent }, i) => (
        <span key={i}>
          <Word
            progress={scrollYProgress}
            range={[i / words.length, (i + 1) / words.length]}
            accent={accent}
          >
            {word}
          </Word>{' '}
        </span>
      ))}
    </p>
  );
}
