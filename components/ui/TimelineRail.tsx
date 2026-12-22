'use client';

import { useRef, type ReactNode } from 'react';
import { motion, useReducedMotion, useScroll, useSpring, useTransform } from 'framer-motion';

/**
 * The experience rail: a beam that travels down with the scroll, with a bright
 * head. The nodes (`TimelineNode`) light up as the head reaches them.
 */
export function TimelineRail({ children }: { children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  const reduced = useReducedMotion();
  const { scrollYProgress } = useScroll({ target: ref, offset: ['start 0.65', 'end 0.65'] });
  const smooth = useSpring(scrollYProgress, { stiffness: 140, damping: 28, mass: 0.4 });
  const progress = reduced ? scrollYProgress : smooth;
  const top = useTransform(progress, (v) => `${Math.min(1, Math.max(0, v)) * 100}%`);

  return (
    <div ref={ref} className="relative">
      <span aria-hidden="true" className="absolute bottom-0 left-[7px] top-2 w-px bg-cyber-primary/10" />
      <span aria-hidden="true" className="absolute bottom-0 left-[7px] top-2 w-px">
        <motion.span
          className="absolute inset-0 origin-top bg-gradient-to-b from-cyber-brand/30 to-cyber-brand"
          style={{ scaleY: progress }}
        />
        <motion.span className="rail-head" style={{ top }} />
      </span>
      {children}
    </div>
  );
}

/** A stop on the rail. Lit once its row has crossed the beam's line on screen. */
export function TimelineNode() {
  return (
    <motion.span
      aria-hidden="true"
      className="rail-node"
      initial="off"
      whileInView="on"
      // The band above 65% of the viewport: where the beam's head travels.
      viewport={{ margin: '1000000px 0px -35% 0px' }}
      variants={{ off: { '--lit': 0 } as never, on: { '--lit': 1 } as never }}
      transition={{ duration: 0.35 }}
    />
  );
}
