'use client';

import Image from 'next/image';
import { Terminal, Code2, Shield, ShieldCheck } from 'lucide-react';
import type { Project } from '@/components/sections/projectsData';
import CipherVeil from '@/components/ui/CipherVeil';
import { BLUR_DATA_URL } from '@/lib/images';

/** Deterministic glyph for the image-less fallback, keyed off the lead tech. */
function GlyphIcon({ tech, size }: { tech: string; size: number }) {
  const t = tech.toLowerCase();
  const cls = 'relative text-cyber-brand';
  if (t.includes('bash') || t.includes('terminal') || t.includes('cli')) {
    return <Terminal className={cls} size={size} />;
  }
  if (t.includes('osint') || t.includes('crypto') || t.includes('openssl') || t.includes('security')) {
    return <ShieldCheck className={cls} size={size} />;
  }
  if (t.includes('python') || t.includes('next') || t.includes('java') || t.includes('script') || t.includes('react')) {
    return <Code2 className={cls} size={size} />;
  }
  return <Shield className={cls} size={size} />;
}

/** The line hidden among the characters of one screenshot (see lib/flags.ts). */
const LENS_NOTE = 'Q0x7cGxhaW5fdGV4dF93YXNfdGhlcmVfYWxsX2Fsb25nfQ==';

interface ProjectPreviewProps {
  project: Project;
  isMobile?: boolean;
  priority?: boolean;
  /** Half-page slot of the project stack: ask for a bigger file. */
  large?: boolean;
}

/**
 * The preview surface for a project: the first screenshot (blur-up) when available,
 * otherwise an on-brand generated card (solid emerald tint + lead tech). Must sit in
 * a `relative`, sized parent (the grid card gives it a fixed-aspect slot).
 *
 * Screenshots are cropped from the top (`object-cover object-top`) so every card
 * is filled edge to edge, then tucked into the palette with a static 1px inner
 * border and a bottom fade to the page colour. Both overlays are static.
 */
export default function ProjectPreview({ project, isMobile, priority, large }: ProjectPreviewProps) {
  const hasImage = !!project.imagePaths && project.imagePaths.length > 0;

  if (hasImage) {
    return (
      <>
        <Image
          src={project.imagePaths![0]}
          alt=""
          fill
          className={`object-cover ${large ? 'object-left-top' : 'object-top'}`}
          // Grid: 1 column on phones, 2 from `sm`, 3 inside max-w-5xl from `lg`.
          sizes={
            large
              ? '(max-width: 767px) 100vw, 56vw'
              : '(max-width: 639px) 100vw, (max-width: 1023px) 50vw, 32vw'
          }
          priority={priority}
          quality={isMobile && !large ? 50 : 75}
          placeholder="blur"
          blurDataURL={BLUR_DATA_URL}
        />
        {large && <CipherVeil note={project.title === 'Encryptor' ? LENS_NOTE : undefined} />}
        <span
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 bg-gradient-to-t from-cyber-darker/80 via-transparent to-transparent shadow-[inset_0_0_0_1px_rgba(255,255,255,0.08)]"
        />
      </>
    );
  }

  return (
    <div
      className={`absolute inset-0 flex flex-col items-center justify-center bg-cyber-darker cyber-grid gap-2`}
      aria-hidden="true"
    >
      <div className="absolute inset-0 bg-cyber-brand/5" />
      <GlyphIcon tech={project.tech[0] || ''} size={isMobile ? 26 : 34} />
      <div className={`relative flex flex-wrap justify-center gap-1 px-2`}>
        {project.tech.slice(0, 2).map((t) => (
          <span key={t} className={`font-mono leading-none text-cyber-brand/90 text-xs`}>
            {t}
          </span>
        ))}
      </div>
    </div>
  );
}
