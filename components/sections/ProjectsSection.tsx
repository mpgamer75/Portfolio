'use client';

import { useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Layers, LayoutGrid, FolderOpen } from 'lucide-react';
import Folder from '@/components/ui/Folder';
import ProjectsGrid from '@/components/ui/ProjectsGrid';
import ProjectStack from '@/components/ui/ProjectStack';
import SectionHeading from '@/components/ui/SectionHeading';
import { Reveal } from '@/components/ui/Reveal';
import { useProjectModal } from '@/components/ui/ProjectModalProvider';
import { projects } from '@/components/sections/projectsData';
import { useIsMobile } from '@/hooks/useIsMobile';

type ProjectView = 'stack' | 'grid' | 'folder';

export default function ProjectsSection() {
  // The stack is the show, the grid is the overview, the folder is the toy.
  const [view, setView] = useState<ProjectView>('stack');
  const isMobile = useIsMobile();
  // The project modal is hoisted to page scope (ProjectModalProvider) so the
  // Skills constellation's detail card can open it too.
  const { openProject } = useProjectModal();

  return (
    <section
      id="projects"
      className="relative flex flex-col items-center justify-center py-20 md:py-28"
    >
      <div className="shell">
        {/* Heading + toggle reveal as one small block. The grid cards reveal
            themselves, so nothing tall ever waits on a single viewport threshold. */}
        <Reveal className="mb-8 flex flex-wrap items-end justify-between gap-x-10 gap-y-6 md:mb-12">
          <SectionHeading text="Projects" effect="rise" align="left" size="xl" className="" />

          {/* View toggle */}
          <div>
            <div
              className="inline-flex items-center gap-1 p-1 rounded-lg border border-cyber-primary/20 bg-cyber-darker/60"
              role="group"
              aria-label="Projects view"
            >
              {([
                { id: 'stack' as const, label: 'Stack', Icon: Layers },
                { id: 'grid' as const, label: 'Grid', Icon: LayoutGrid },
                { id: 'folder' as const, label: 'Folder', Icon: FolderOpen },
              ]).map(({ id, label, Icon }) => {
                const active = view === id;
                return (
                  <button
                    key={id}
                    type="button"
                    aria-pressed={active}
                    onClick={() => setView(id)}
                    className={`inline-flex min-h-[44px] items-center gap-1.5 px-4 py-2 rounded-md text-xs sm:text-sm font-mono transition-colors ${
                      active
                        ? 'bg-cyber-brand/15 border border-cyber-brand/40 text-cyber-primary'
                        : 'border border-transparent text-cyber-accent hover:text-cyber-primary'
                    }`}
                  >
                    <Icon size={14} aria-hidden="true" />
                    {label}
                  </button>
                );
              })}
            </div>
          </div>
        </Reveal>

        <AnimatePresence mode="wait">
          {view === 'folder' ? (
            <motion.div
              key="folder"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.25 }}
            >
              <Folder projects={projects} onOpen={openProject} />
            </motion.div>
          ) : (
            <motion.div
              key={view}
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.25 }}
            >
              {view === 'grid' ? (
                <ProjectsGrid projects={projects} isMobile={isMobile} onOpen={openProject} />
              ) : (
                <ProjectStack projects={projects} isMobile={isMobile} onOpen={openProject} />
              )}
            </motion.div>
          )}
        </AnimatePresence>

        <Reveal className="text-center mt-10 sm:mt-12">
          <a
            href="https://github.com/mpgamer75"
            target="_blank"
            rel="noopener noreferrer"
            className="cyber-button inline-block"
            aria-label="View more projects on GitHub"
          >
            View more on GitHub
          </a>
        </Reveal>
      </div>
    </section>
  );
}
