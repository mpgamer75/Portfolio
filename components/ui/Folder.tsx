'use client';

import { useEffect, useRef, useState, type CSSProperties, type PointerEvent } from 'react';
import { motion, useReducedMotion } from 'framer-motion';
import { Star } from 'lucide-react';
import type { Project } from '@/components/sections/projectsData';
import { whoosh } from '@/lib/sound';
import ProjectPreview from './ProjectPreview';

interface FolderProps {
  projects: Project[];
  onOpen: (project: Project) => void;
}

/** Folder size, px. */
const FOLDER_W = 300;
const FOLDER_H = 216;
/** From this width the files fan out in one arc; below it they lie in two columns. */
const ARC_FROM = 860;

const RISE = { type: 'spring', stiffness: 170, damping: 21, mass: 0.9 } as const;
const SPREAD = { type: 'spring', stiffness: 120, damping: 19, mass: 0.9 } as const;

interface Place {
  x: number;
  y: number;
  rotate: number;
}

/** Where every file goes once out, relative to the middle of the folder's mouth. */
function layOut(width: number, count: number) {
  if (width >= ARC_FROM) {
    const w = Math.min(340, width / (count * 0.84));
    const h = w * 1.12;
    const step = count > 1 ? (width - w - 24) / (count - 1) : 0;
    const places: Place[] = Array.from({ length: count }, (_, i) => {
      const t = count > 1 ? (i / (count - 1)) * 2 - 1 : 0; // -1 .. 1
      return { x: (i - (count - 1) / 2) * step, y: -h * 0.62 - 46 - (1 - t * t) * h * 0.3, rotate: t * 11 };
    });
    // Room for the middle of the arc, its highest point.
    return { w, h, places, height: FOLDER_H + h * 1.42 + 60 };
  }
  const gap = 12;
  const w = (width - gap) / 2;
  const h = w * 1.18;
  const rows = Math.ceil(count / 2);
  const places: Place[] = Array.from({ length: count }, (_, i) => ({
    x: (i % 2 ? 1 : -1) * ((w + gap) / 2),
    y: -(rows - Math.floor(i / 2) - 0.5) * (h + gap) - 14,
    rotate: (i % 2 ? 1 : -1) * 1.2,
  }));
  return { w, h, places, height: FOLDER_H + rows * (h + gap) + 34 };
}

/**
 * The projects as files in a folder. It leans after the pointer and lets its
 * papers peek out; opened, the front falls towards the visitor and the files
 * shoot out of it and settle across the page, where each can be thrown about
 * (it comes back) or opened.
 */
export default function Folder({ projects, onOpen }: FolderProps) {
  const reduced = useReducedMotion();
  const rootRef = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(0);
  const [open, setOpen] = useState(false);
  const [peek, setPeek] = useState(false);
  // The previews are fetched the first time the folder is touched.
  const [filled, setFilled] = useState(false);

  useEffect(() => {
    const el = rootRef.current;
    if (!el) return;
    const ro = new ResizeObserver(([entry]) => setWidth(entry.contentRect.width));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const count = projects.length;
  const { w, h, places, height } = layOut(width || 1200, count);
  // In the folder a file is this small, and stands on the pocket's floor with
  // its top edge showing.
  const inside = (FOLDER_W * 0.74) / w;
  const floor = FOLDER_H * 0.48 - 12 - (h * inside) / 2;
  const closedHeight = FOLDER_H + 130;

  /** The files take more room than the folder did: bring all of them on screen. */
  const reveal = () => {
    const el = rootRef.current;
    if (!el) return;
    const spare = window.innerHeight - height;
    const top = el.getBoundingClientRect().top + window.scrollY - Math.max(96, spare / 2 + 24);
    window.scrollTo({ top, behavior: reduced ? 'instant' : 'smooth' });
  };

  const lean = (event: PointerEvent<HTMLButtonElement>) => {
    if (reduced || event.pointerType !== 'mouse') return;
    const el = event.currentTarget;
    const r = el.getBoundingClientRect();
    el.style.setProperty('--ry', `${(((event.clientX - r.left) / r.width - 0.5) * 26).toFixed(1)}deg`);
    el.style.setProperty('--rx', `${((0.5 - (event.clientY - r.top) / r.height) * 14).toFixed(1)}deg`);
  };

  return (
    <div
      ref={rootRef}
      className="folder"
      data-open={open || undefined}
      data-peek={peek || undefined}
      style={{ height: open ? height : closedHeight } as CSSProperties}
      onKeyDown={(e) => {
        if (e.key === 'Escape' && open) {
          setOpen(false);
          rootRef.current?.querySelector<HTMLElement>('.folder-hit')?.focus();
        }
      }}
    >
      <div className="folder-seat" style={{ width: FOLDER_W, height: FOLDER_H }}>
        <span aria-hidden="true" className="folder-back" />
        <span aria-hidden="true" className="folder-beam" />

        <ul className="contents" aria-label="Projects in the folder">
          {projects.map((project, i) => {
            const mid = i - (count - 1) / 2;
            const at = places[i];
            const closed = {
              x: peek ? mid * 16 : 0,
              y: floor - (peek ? 40 - Math.abs(mid) * 5 : 0),
              rotate: peek ? mid * 3.2 : 0,
              scale: inside,
            };
            return (
              <motion.li
                key={project.title}
                className="folder-file"
                style={{ width: w, height: h, marginLeft: -w / 2, marginTop: -h / 2, zIndex: 10 + i }}
                // In the folder its controls are out of reach, for everyone.
                inert={!open}
                initial={false}
                animate={open ? { ...at, scale: 1 } : closed}
                whileHover={open && !reduced ? { zIndex: 60, transition: { duration: 0 } } : undefined}
                transition={
                  reduced
                    ? { duration: 0 }
                    : open
                      ? {
                          // Up and out first, then across.
                          y: { ...RISE, delay: i * 0.045 },
                          scale: { ...RISE, delay: i * 0.045 },
                          x: { ...SPREAD, delay: 0.1 + i * 0.045 },
                          rotate: { ...SPREAD, delay: 0.1 + i * 0.045 },
                        }
                      : peek
                        ? { type: 'spring', stiffness: 260, damping: 20 }
                        : {
                            // Home in reverse: across, then down into the pocket.
                            x: { ...SPREAD, stiffness: 190, damping: 25, delay: (count - 1 - i) * 0.025 },
                            rotate: { ...SPREAD, stiffness: 190, damping: 25, delay: (count - 1 - i) * 0.025 },
                            y: { ...RISE, damping: 26, delay: 0.12 + (count - 1 - i) * 0.025 },
                            scale: { ...RISE, damping: 26, delay: 0.12 + (count - 1 - i) * 0.025 },
                          }
                }
              >
                <motion.button
                  type="button"
                  className="folder-card group"
                  aria-label={`Open ${project.title} details`}
                  drag={open && !reduced}
                  dragSnapToOrigin
                  dragElastic={0.6}
                  dragTransition={{ bounceStiffness: 260, bounceDamping: 17 }}
                  whileHover={reduced ? undefined : { y: -14, rotate: -at.rotate, scale: 1.05 }}
                  whileDrag={{ scale: 1.08, cursor: 'grabbing' }}
                  transition={{ type: 'spring', stiffness: 320, damping: 24 }}
                  onTap={() => onOpen(project)}
                  // Enter and Space arrive as a click with no pointer behind it.
                  onClick={(e) => {
                    if (e.detail === 0) onOpen(project);
                  }}
                >
                  <span className="relative block min-h-0 flex-1 overflow-hidden rounded-[7px] bg-cyber-darker">
                    {filled && <ProjectPreview project={project} />}
                    {project.featured && (
                      <span className="absolute left-2 top-2 rounded bg-cyber-brand p-1 text-cyber-darker" title="Featured">
                        <Star size={12} strokeWidth={3} aria-hidden="true" />
                      </span>
                    )}
                  </span>
                  <span className="block px-1 pb-1 pt-2.5 text-left">
                    <span className="block text-[13px] font-bold leading-tight text-white sm:text-base">{project.title}</span>
                    <span className="mt-1 block truncate font-mono text-[11px] text-cyber-brand sm:text-xs">
                      {project.tech.slice(0, 3).join(' · ')}
                    </span>
                  </span>
                </motion.button>
              </motion.li>
            );
          })}
        </ul>

        <button
          type="button"
          className="folder-hit"
          aria-expanded={open}
          aria-label={open ? 'Put the projects back in the folder' : `Open the folder: ${count} projects`}
          onPointerEnter={(e) => {
            setFilled(true);
            if (e.pointerType === 'mouse' && !reduced) setPeek(true);
          }}
          onPointerMove={lean}
          onPointerLeave={(e) => {
            setPeek(false);
            e.currentTarget.style.removeProperty('--rx');
            e.currentTarget.style.removeProperty('--ry');
          }}
          onFocus={() => setFilled(true)}
          onClick={() => {
            setFilled(true);
            setPeek(false);
            whoosh(!open);
            setOpen(!open);
            if (!open) reveal();
          }}
        >
          <span className="folder-front">
            <span className="font-display text-xl font-bold">~/projects</span>
            <span className="mt-auto flex w-full items-end justify-between font-mono text-xs font-semibold">
              <span>{count} files</span>
              <span>{open ? 'close' : 'open'}</span>
            </span>
          </span>
        </button>
      </div>
    </div>
  );
}
