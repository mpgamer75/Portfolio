'use client';

import { motion } from 'framer-motion';
import { ArrowRight, FileDown } from 'lucide-react';
import AnimatedText from '@/components/ui/AnimatedText';
import HeroName from '@/components/ui/HeroName';
import MagneticButton from '@/components/ui/MagneticButton';
import StarButton from '@/components/ui/StarButton';
import { socialLinks } from '@/lib/links';
import { EASE_OUT } from '@/lib/motion';

const subtitlePhrases = [
  'Cybersecurity Consultant',
  'Vulnerability Management',
  'Offensive Security & Tooling',
];

// Only the secondary rows animate in. The eyebrow, the h1 (LCP) and the CTA row
// are plain elements so they paint straight from the server HTML.
const rise = (order: number) => ({
  initial: { opacity: 0, y: 12 },
  animate: { opacity: 1, y: 0 },
  transition: { duration: 0.5, ease: EASE_OUT, delay: order * 0.06 },
});

export default function HeroSection() {
  return (
    <section
      id="home"
      className="relative flex min-h-screen min-h-[100svh] items-center overflow-hidden pb-40 pt-24 lg:pb-16"
    >
      <div aria-hidden="true" className="absolute inset-0 hero-grid" />
      {/* Where the backdrop forms the star: beside the text on desktop, rising
          from the bottom edge on narrower screens (see StarBackdrop). */}
      <StarButton
        place="home"
        className="absolute left-1/2 top-[calc(100%-7.5rem)] h-[115vw] w-[115vw] -translate-x-1/2 max-lg:[&_.star-hint]:top-10 sm:h-[90vw] sm:w-[90vw] lg:left-auto lg:right-[calc(var(--gutter)*0.9)] lg:top-[49%] lg:h-[min(70vh,36vw)] lg:w-[min(70vh,36vw)] lg:-translate-y-1/2 lg:translate-x-0"
      />

      <div className="shell pointer-events-none relative z-10">
        <div className="pointer-events-auto w-fit max-w-3xl text-center max-lg:mx-auto lg:max-w-[59vw] lg:text-left">
          <p data-shock className="font-mono text-[11px] min-[430px]:text-xs sm:text-sm xl:text-base 2xl:text-lg text-cyber-accent mb-3 sm:mb-5">
            <span
              aria-hidden="true"
              className="inline-block h-2 w-2 rounded-full bg-cyber-brand mr-2.5 align-middle"
            />
            <span className="align-middle">
              Cybersecurity Consultant · HeadMind Partners · Paris
            </span>
          </p>

          {/* 2rem below 360px: "Lantigua Jorge" in mono at text-4xl is ~302px,
              wider than a 320px viewport's 288px content box. */}
          <h1 className="text-[2rem] min-[360px]:text-4xl sm:text-6xl md:text-7xl lg:text-[length:min(6.35vw,15vh)] font-bold leading-[0.96] mb-4 sm:mb-7">
            <HeroName />
          </h1>

          <motion.div
            {...rise(0)}
            data-shock
            className="text-sm min-[360px]:text-base sm:text-2xl md:text-3xl lg:text-[length:min(2.1vw,4.6vh)] font-semibold text-cyber-secondary mb-5 sm:mb-7 min-h-[1.5em] whitespace-nowrap flex items-center justify-center lg:justify-start"
          >
            <span aria-hidden="true" className="text-cyber-brand2 font-mono mr-2">
              &gt;
            </span>
            <AnimatedText
              phrases={subtitlePhrases}
              typingSpeed={70}
              deletingSpeed={40}
              pauseDuration={2500}
            />
          </motion.div>

          <motion.p
            {...rise(1)}
            data-shock
            className="text-base sm:text-lg lg:text-[length:clamp(1.05rem,1.25vw,1.7rem)] text-cyber-accent max-w-[38em] mx-auto lg:mx-0 lg:max-w-[min(38em,51vw)] mb-8 leading-relaxed sm:mb-10 sm:leading-relaxed lg:leading-[1.55]"
          >
            I build offensive-security tooling and SOC automation — from Red Team
            scanners and crypto utilities to enterprise vulnerability management
            and threat detection.
          </motion.p>

          <div data-shock className="flex flex-col sm:flex-row gap-2.5 sm:gap-4 justify-center lg:justify-start items-center mb-6 sm:mb-8">
            <MagneticButton className="inline-flex w-full sm:w-auto">
              <a
                href="/cv.pdf"
                download
                data-fx="download"
                className="cyber-button cyber-button--primary w-full text-center inline-flex items-center justify-center gap-2 sm:min-w-[180px]"
                aria-label="Download my CV (PDF)"
              >
                <FileDown size={18} aria-hidden="true" />
                Download CV
              </a>
            </MagneticButton>
            <a
              href="#projects"
              className="cyber-button w-full sm:w-auto text-center sm:min-w-[180px]"
              aria-label="View my projects"
            >
              View projects
            </a>
            <a
              href="#contact"
              className="group inline-flex min-h-[44px] items-center gap-1.5 px-2 font-mono text-sm text-cyber-accent hover:text-cyber-brand transition-colors"
            >
              Contact
              <ArrowRight
                size={16}
                aria-hidden="true"
                className="transition-transform duration-200 group-hover:translate-x-0.5"
              />
            </a>
          </div>

          <motion.div
            {...rise(2)}
            data-shock
            className="flex gap-1 justify-center lg:justify-start items-center lg:-ml-2.5"
          >
            {socialLinks.map(({ href, label, Icon }) => (
              <a
                key={label}
                href={href}
                target={href.startsWith('http') ? '_blank' : undefined}
                rel={href.startsWith('http') ? 'noopener noreferrer' : undefined}
                className="inline-flex h-11 w-11 items-center justify-center rounded-lg text-cyber-secondary hover:text-cyber-brand transition-colors"
                aria-label={label}
              >
                <Icon size={22} aria-hidden="true" />
              </a>
            ))}
          </motion.div>
        </div>
      </div>
    </section>
  );
}
