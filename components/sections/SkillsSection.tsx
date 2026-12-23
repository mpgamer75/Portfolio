'use client';

import { useCallback, useEffect, useId, useState } from 'react';
import { motion } from 'framer-motion';
import { Briefcase, FolderGit2 } from 'lucide-react';
import SectionHeading from '@/components/ui/SectionHeading';
import { Reveal, RevealItem } from '@/components/ui/Reveal';
import { useProjectModal } from '@/components/ui/ProjectModalProvider';
import SkillsConstellationGate, {
  type SkillsDisplayMode,
} from '@/components/three/SkillsConstellationGate';
import ClusterGlyph from '@/components/three/ClusterGlyph';
import SkillsOrbit from '@/components/three/SkillsOrbit';
import { useIsMobile } from '@/hooks/useIsMobile';
import { getSkillMeta } from '@/components/three/skillsMeta';
import { EASE_OUT } from '@/lib/motion';
import { SKILLS_COMMAND, takeSkillsCommand } from '@/lib/site';
import { projects } from './projectsData';
import { SKILL_DOMAINS, type SkillDomain } from './skillsData';

const orbitDomains = SKILL_DOMAINS.map(({ title, color, texture, items }) => ({
  title,
  color,
  texture,
  moons: items.length,
}));

/**
 * One domain card for the cards display (phones, reduced motion, no WebGL).
 * Skill chips are toggle buttons — one selection per card — and the selected
 * skill opens an inline panel with its blurb and where it is used, so the
 * content of the constellation's detail card is reachable without the 3D scene.
 */
function SkillCategoryCard({ category, first = null }: { category: SkillDomain; first?: string | null }) {
  const [selected, setSelected] = useState<string | null>(first);
  const { openProject } = useProjectModal();
  const panelId = useId();
  const meta = selected ? getSkillMeta(selected) : null;

  return (
    <div className="cyber-card h-full rounded-lg p-4 sm:p-5 md:p-6">
      <div className="mb-4 flex items-center gap-3">
        <div className="flex h-11 w-11 flex-shrink-0 items-center justify-center rounded-lg bg-cyber-brand/10">
          <ClusterGlyph shape={category.glyph} color={category.color} size={20} />
        </div>
        <div className="min-w-0">
          <h3 className="text-lg font-bold text-white sm:text-xl">{category.title}</h3>
          <p className="mt-0.5 font-mono text-xs text-cyber-accent">{category.context}</p>
        </div>
      </div>

      <ul className="flex flex-wrap gap-2" aria-label={`${category.title} skills`}>
        {category.items.map((skill) => {
          const isSelected = selected === skill;
          return (
            <li key={skill}>
              <button
                type="button"
                aria-pressed={isSelected}
                aria-controls={panelId}
                onClick={() => setSelected(isSelected ? null : skill)}
                className={`inline-flex min-h-[36px] items-center rounded-lg border px-3 font-mono text-xs transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyber-brand sm:text-sm ${
                  isSelected
                    ? 'border-cyber-brand bg-cyber-brand/15 text-cyber-brand'
                    : 'border-cyber-primary/20 bg-cyber-darker text-cyber-secondary hover:border-cyber-brand/60 hover:text-cyber-primary'
                }`}
              >
                {skill}
              </button>
            </li>
          );
        })}
      </ul>

      {/* Inline detail panel. The wrapper is always present so the selection is
          announced; the content enters with opacity/y only (no height animation). */}
      <div id={panelId} aria-live="polite">
        {selected && meta && (
          <motion.div
            key={selected}
            initial={{ opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.2, ease: EASE_OUT }}
            className="mt-4 rounded-lg border border-cyber-brand/25 bg-cyber-darker p-3 sm:p-4"
          >
            <p className="font-mono text-sm font-bold text-white">{selected}</p>
            <p className="mt-1.5 text-sm leading-relaxed text-cyber-secondary">{meta.blurb}</p>
            {meta.usedIn.length > 0 && (
              <>
                <p className="mb-2 mt-3 font-mono text-xs text-cyber-accent">Where I use it</p>
                <ul className="flex flex-wrap gap-2">
                  {meta.usedIn.map((usage) => {
                    const project =
                      usage.kind === 'project'
                        ? projects.find((p) => p.title === usage.label)
                        : undefined;
                    return (
                      <li key={usage.label}>
                        {project ? (
                          <button
                            type="button"
                            onClick={() => openProject(project)}
                            aria-label={`Open project ${usage.label}`}
                            className="inline-flex min-h-[36px] items-center gap-1.5 rounded-md border border-cyber-brand/40 bg-cyber-brand/10 px-2.5 font-mono text-xs text-cyber-brand transition-colors hover:border-cyber-brand hover:bg-cyber-brand/20 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyber-brand"
                          >
                            <FolderGit2 size={12} aria-hidden="true" />
                            {usage.label}
                          </button>
                        ) : (
                          <span className="inline-flex min-h-[36px] items-center gap-1.5 rounded-md border border-cyber-primary/15 bg-white/5 px-2.5 font-mono text-xs text-cyber-accent">
                            <Briefcase size={12} aria-hidden="true" />
                            {usage.label}
                          </span>
                        )}
                      </li>
                    );
                  })}
                </ul>
              </>
            )}
          </motion.div>
        )}
      </div>
    </div>
  );
}

export default function SkillsSection() {
  // 'pending' until the gate reports; cards are hidden on desktop only while the
  // 3D scene is (or may be) showing, so reduced-motion / no-WebGL desktops still
  // get a visible skills list instead of an empty section.
  const [mode, setMode] = useState<SkillsDisplayMode | 'pending'>('pending');
  const handleModeChange = useCallback((next: SkillsDisplayMode) => setMode(next), []);
  const isMobile = useIsMobile();
  // Phones: the orbit picks one domain and only its card is shown.
  const [domain, setDomain] = useState(0);
  const domainPanelId = useId();
  // Without the 3D scene, the console's `fly` opens the skill's card instead.
  const [sent, setSent] = useState<{ skill: string | null; n: number }>({ skill: null, n: 0 });
  useEffect(() => {
    if (mode !== 'cards') return;
    const obey = () => {
      const command = takeSkillsCommand();
      if (command?.type !== 'fly') return;
      const plain = (text: string) => text.toLowerCase().replace(/[^a-z0-9#+]/g, '');
      const want = plain(command.to);
      const at = SKILL_DOMAINS.findIndex((d) => plain(d.title) === want || d.items.some((item) => plain(item) === want));
      if (at < 0) return;
      setDomain(at);
      setSent((prev) => ({ skill: SKILL_DOMAINS[at].items.find((item) => plain(item) === want) ?? null, n: prev.n + 1 }));
    };
    window.addEventListener(SKILLS_COMMAND, obey);
    return () => window.removeEventListener(SKILLS_COMMAND, obey);
  }, [mode]);
  const pickDomain = (i: number) => {
    setDomain(i);
    setSent((prev) => ({ skill: null, n: prev.n }));
  };
  const show3D = mode === '3d';
  // Cards (and their hint) show below md always, and on desktop in cards mode.
  const cardsVisibility = mode === 'cards' ? '' : 'md:hidden';

  return (
    <section id="skills" className={`relative ${mode === 'cards' ? 'py-20' : 'max-md:py-20'}`} style={{ scrollMarginTop: show3D ? 0 : undefined }}>
      {/* Single full-width child: the section itself is display:flex (globals.css). */}
      <div className="w-full">
        {/* The title lies over the sky when the 3D scene fills the section. */}
        <div className={`skills-title shell pointer-events-none ${mode === 'cards' ? '' : 'z-10 md:absolute md:inset-x-0 md:top-[5.25rem]'}`}>
          <SectionHeading text="Skills" speed={70} size="xl" align="left" className={mode === 'cards' ? 'mb-8' : 'max-md:mb-6'} />
        </div>

        {/* 3D constellation — fills the window; desktop-only & render-gated.
            On mobile / reduced-motion the gate renders nothing and the cards below take over.
            The scene announces its own selection to assistive tech. */}
        <SkillsConstellationGate onModeChange={handleModeChange} />
        <div className="shell">
          {/* Skill cards — the always-accessible display. Hidden on desktop only while
              the constellation is showing (reduced motion / no WebGL keep them). */}
          <p className={`mb-4 font-mono text-xs text-cyber-accent sm:text-sm ${cardsVisibility}`}>
            &gt; <span className="md:hidden">tap a planet, then</span>
            <span className="hidden md:inline">click</span> a skill to see where I use it
          </p>
          {isMobile ? (
            <>
              <SkillsOrbit
                domains={orbitDomains}
                selected={domain}
                onSelect={pickDomain}
                panelId={domainPanelId}
              />
              <div className="mb-4 mt-2 grid grid-cols-2 gap-2">
                {SKILL_DOMAINS.map((category, i) => (
                  <button
                    key={category.title}
                    type="button"
                    aria-pressed={domain === i}
                    aria-controls={domainPanelId}
                    onClick={() => pickDomain(i)}
                    className={`inline-flex min-h-[44px] items-center gap-2 rounded-lg border px-3 text-left font-mono text-xs transition-colors ${
                      domain === i
                        ? 'border-cyber-brand bg-cyber-brand/15 text-cyber-primary'
                        : 'border-cyber-primary/15 text-cyber-accent'
                    }`}
                  >
                    <ClusterGlyph shape={category.glyph} color={category.color} size={12} />
                    {category.title}
                  </button>
                ))}
              </div>
              <motion.div
                id={domainPanelId}
                key={`${domain}-${sent.n}`}
                initial={{ opacity: 0, y: 14 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.35, ease: EASE_OUT }}
              >
                <SkillCategoryCard category={SKILL_DOMAINS[domain]} first={sent.skill} />
              </motion.div>
            </>
          ) : (
            <Reveal
              stagger
              className={`grid grid-cols-1 sm:grid-cols-2 gap-4 sm:gap-6 ${cardsVisibility}`}
            >
              {SKILL_DOMAINS.map((category) => (
                <RevealItem key={category.title}>
                  <SkillCategoryCard category={category} />
                </RevealItem>
              ))}
            </Reveal>
          )}

          {/* Screen-reader fallback while the (decorative) constellation replaces the cards. */}
          {show3D && (
            <ul className="sr-only" aria-label="Skills by domain">
              {SKILL_DOMAINS.map((category) => (
                <li key={category.title}>
                  {category.title}: {category.items.join(', ')}
                </li>
              ))}
            </ul>
          )}

        </div>
      </div>
    </section>
  );
}
