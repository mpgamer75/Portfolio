'use client';

import { motion, useReducedMotion, type Variants } from 'framer-motion';
import { EASE_OUT } from '@/lib/motion';

interface SplitHeadingProps {
  text: string;
  /** `rise`: letters climb out of a mask. `flip`: letters turn in from edge-on. */
  effect?: 'rise' | 'flip';
}

const RISE: Variants = {
  hidden: { y: '110%' },
  visible: { y: 0, transition: { duration: 0.7, ease: EASE_OUT } },
};
const FLIP: Variants = {
  hidden: { opacity: 0, rotateX: -90, y: '0.35em' },
  visible: { opacity: 1, rotateX: 0, y: 0, transition: { duration: 0.65, ease: EASE_OUT } },
};

/**
 * Heading text that enters letter by letter, once. Words never break in the
 * middle, and assistive tech reads the plain text.
 */
export default function SplitHeading({ text, effect = 'rise' }: SplitHeadingProps) {
  const reduced = useReducedMotion();
  const variants = effect === 'rise' ? RISE : FLIP;
  return (
    <>
      <span className="sr-only">{text}</span>
      <motion.span
        aria-hidden="true"
        className="split-heading"
        initial="hidden"
        whileInView="visible"
        viewport={{ once: true, amount: 0.6 }}
        transition={{ staggerChildren: reduced ? 0 : 0.028 }}
      >
        {text.split(' ').map((word, w) => (
          <motion.span
            key={w}
            className={`split-word ${effect === 'rise' ? 'split-word--mask' : ''}`}
            transition={{ staggerChildren: reduced ? 0 : 0.028 }}
          >
            {word.split('').map((char, i) => (
              <motion.span key={i} data-reveal className="split-char" variants={variants}>
                {char}
              </motion.span>
            ))}
          </motion.span>
        ))}
      </motion.span>
    </>
  );
}
