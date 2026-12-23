'use client';

import { useRef } from 'react';
import { motion, useReducedMotion, useScroll, useTransform, type MotionValue } from 'framer-motion';
import { ArrowRight, ExternalLink, Github } from 'lucide-react';
import type { Project } from '@/components/sections/projectsData';
import ProjectPreview from './ProjectPreview';

interface ProjectStackProps {
  projects: Project[];
  isMobile?: boolean;
  onOpen: (project: Project) => void;
}

function StackCard({
  project,
  index,
  total,
  progress,
  isMobile,
  onOpen,
}: {
  project: Project;
  index: number;
  total: number;
  progress: MotionValue<number>;
  isMobile?: boolean;
  onOpen: (project: Project) => void;
}) {
  const reduced = useReducedMotion();
  // From the moment the next card starts to cover this one until the last card
  // is in place, it leans back and sinks a little deeper into the pile.
  const start = index / Math.max(1, total - 1);
  const depth = total - 1 - index;
  const scale = useTransform(progress, [start, 1], [1, reduced ? 1 : 1 - Math.min(depth, 4) * 0.035]);
  const next = Math.min(1, start + 1 / Math.max(1, total - 1));
  const rotateX = useTransform(progress, [start, next], [0, reduced || depth === 0 ? 0 : -7]);
  const shade = useTransform(progress, [start, next], [0, depth === 0 ? 0 : 0.6]);

  return (
    <li className="stack-item" style={{ '--i': index } as React.CSSProperties}>
      <motion.article style={{ scale, rotateX }} className="stack-card group">
        <button
          type="button"
          tabIndex={-1}
          aria-hidden="true"
          onClick={() => onOpen(project)}
          className="glare relative aspect-video w-full overflow-hidden bg-cyber-darker md:aspect-auto md:h-full"
        >
          <span className="absolute inset-0 transition-transform duration-700 ease-out group-hover:scale-[1.03]">
            <ProjectPreview project={project} isMobile={isMobile} large />
          </span>
        </button>

        <div className="flex flex-col p-5 sm:p-8 lg:p-[clamp(2.25rem,3.2vw,5rem)]">
          <h3 className="font-display text-2xl font-bold leading-[1.05] text-white sm:text-3xl lg:text-[length:clamp(2.2rem,3.3vw,5rem)]">
            {project.title}
          </h3>
          <p className="mt-3 line-clamp-4 text-sm leading-relaxed text-cyber-secondary sm:mt-4 sm:text-base md:line-clamp-6 sm:leading-relaxed lg:mt-6 lg:text-[length:clamp(1rem,1.2vw,1.6rem)] lg:leading-[1.6]">
            {project.tagline ?? project.description}
          </p>
          <ul className="mt-4 flex flex-wrap gap-1.5 sm:mt-6 sm:gap-2" aria-label="Technologies">
            {project.tech.slice(0, isMobile ? 4 : 7).map((t) => (
              <li
                key={t}
                className="rounded-md border border-cyber-brand/25 bg-cyber-brand/10 px-2 py-1 font-mono text-xs text-cyber-brand 2xl:px-3 2xl:py-1.5 2xl:text-sm"
              >
                {t}
              </li>
            ))}
          </ul>
          <div className="mt-auto flex items-center gap-2 pt-5">
            <button
              type="button"
              onClick={() => onOpen(project)}
              aria-label={`Open ${project.title} details`}
              className="cyber-button inline-flex items-center gap-2"
            >
              Details
              <ArrowRight size={16} aria-hidden="true" className="transition-transform group-hover:translate-x-1" />
            </button>
            {project.github && (
              <a
                href={project.github}
                target="_blank"
                rel="noopener noreferrer"
                aria-label={`${project.title} source on GitHub`}
                className="flex h-11 w-11 items-center justify-center rounded-md text-cyber-secondary transition-colors hover:text-cyber-brand"
              >
                <Github size={20} aria-hidden="true" />
              </a>
            )}
            {project.demo && (
              <a
                href={project.demo}
                target="_blank"
                rel="noopener noreferrer"
                aria-label={`${project.title} live demo`}
                className="flex h-11 w-11 items-center justify-center rounded-md text-cyber-secondary transition-colors hover:text-cyber-brand"
              >
                <ExternalLink size={20} aria-hidden="true" />
              </a>
            )}
          </div>
        </div>
        <motion.span
          aria-hidden="true"
          style={{ opacity: shade }}
          className="pointer-events-none absolute inset-0 z-10 bg-cyber-darker"
        />
      </motion.article>
    </li>
  );
}

/**
 * Projects as a pile of large cards: each one sticks near the top of the screen
 * while the next slides over it. Pinning is plain `position: sticky`
 * (`.stack-item` in globals.css), which short screens turn off.
 */
export default function ProjectStack({ projects, isMobile, onOpen }: ProjectStackProps) {
  const ref = useRef<HTMLUListElement>(null);
  const { scrollYProgress } = useScroll({ target: ref, offset: ['start 96px', 'end end'] });

  // Tabbing to a control of a covered card must bring that card back into view.
  const onFocus = (event: React.FocusEvent<HTMLUListElement>) => {
    const list = ref.current;
    const target = event.target as HTMLElement;
    if (!list || !target.matches(':focus-visible')) return;
    const items = Array.from(list.children) as HTMLElement[];
    const index = items.findIndex((item) => item.contains(target));
    if (index < 0) return;
    const gap = parseFloat(getComputedStyle(list).rowGap) || 0;
    const y = items.slice(0, index).reduce((sum, item) => sum + item.offsetHeight + gap, 0);
    window.scrollTo({ top: list.getBoundingClientRect().top + window.scrollY + y - 110 });
  };

  return (
    <ul ref={ref} className="stack" onFocus={onFocus}>
      {projects.map((project, i) => (
        <StackCard
          key={project.title}
          project={project}
          index={i}
          total={projects.length}
          progress={scrollYProgress}
          isMobile={isMobile}
          onOpen={onOpen}
        />
      ))}
    </ul>
  );
}
