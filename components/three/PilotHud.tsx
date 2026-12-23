'use client';

import { LogOut } from 'lucide-react';
import ClusterGlyph from './ClusterGlyph';
import { CLUSTERS } from './constellationData';
import { HUD } from './pilot';

interface PilotHudProps {
  scanned: number;
  total: number;
  /** What the last scan of the station said, if it was found. */
  message: string | null;
  onJump: (cluster: number) => void;
  onExit: () => void;
  /** A card is open on the right: keep clear of it. */
  reading: boolean;
}

const KEY = 'rounded border border-white/25 px-1.5 py-0.5 text-[11px] leading-none text-white';

/**
 * The cockpit. The scene writes the live parts (sights, speed, map) straight to
 * the DOM through `HUD`; only what changes rarely goes through React.
 */
export default function PilotHud({ scanned, total, message, onJump, onExit, reading }: PilotHudProps) {
  return (
    <div data-reading={reading || undefined} className="pilot-hud pointer-events-none absolute inset-0 z-10 font-mono text-xs text-cyber-secondary">
      <div
        aria-hidden="true"
        className="pilot-sight"
        ref={(el) => {
          HUD.sight = el;
        }}
      >
        <i />
        <i />
        <i />
        <i />
        <span className="pilot-sight-text">
          <b
            ref={(el) => {
              HUD.name = el;
            }}
          />
          <span
            ref={(el) => {
              HUD.hint = el;
            }}
          />
          <span className="pilot-scan" />
        </span>
      </div>

      {/* The stick: where the pointer is pulling the nose. */}
      <div aria-hidden="true" className="pilot-stick">
        <span
          ref={(el) => {
            HUD.stick = el;
          }}
        />
      </div>

      <div className="absolute left-[var(--gutter)] top-6 max-w-[26rem]">
        <p className="text-2xl font-bold text-white">
          {scanned}
          <span className="text-cyber-accent">/{total}</span>
          <span className="ml-3 text-xs font-normal text-cyber-accent">skills scanned</span>
        </p>
        <span aria-hidden="true" className="mt-2 block h-px w-56 bg-white/15">
          <span
            className="block h-px origin-left bg-cyber-brand transition-transform duration-500"
            style={{ transform: `scaleX(${total ? scanned / total : 0})` }}
          />
        </span>
        <p role="status" className="mt-3 leading-relaxed text-cyber-brand">
          {message}
        </p>
      </div>

      <button
        type="button"
        onClick={onExit}
        className="pointer-events-auto absolute right-[var(--gutter)] top-5 z-30 inline-flex min-h-[44px] items-center gap-2 rounded-md border border-white/25 bg-cyber-darker/80 px-4 text-white transition-colors hover:border-cyber-brand hover:text-cyber-brand"
      >
        <LogOut size={14} aria-hidden="true" />
        Leave the ship
      </button>

      <div className="absolute bottom-6 left-[var(--gutter)] flex items-end gap-6">
        <canvas
          aria-hidden="true"
          width={320}
          height={320}
          ref={(el) => {
            HUD.map = el;
          }}
          className="h-40 w-40 rounded-full border border-white/15 bg-cyber-darker/60"
        />
        <div className="pb-1">
          <p className="tabular-nums text-white">
            <span
              className="text-3xl font-bold"
              ref={(el) => {
                HUD.speed = el;
              }}
            >
              0.00
            </span>{' '}
            <span className="text-cyber-accent">AU/s</span>
          </p>
          <span aria-hidden="true" className="mt-2 block h-1 w-44 overflow-hidden rounded-full bg-white/10">
            <span
              className="block h-full origin-left bg-cyber-brand"
              style={{ transform: 'scaleX(0)' }}
              ref={(el) => {
                HUD.bar = el;
              }}
            />
          </span>
          <p className="mt-4 flex flex-wrap items-center gap-x-4 gap-y-2 text-cyber-accent">
            <span>mouse steers</span>
            <span>
              <kbd className={KEY}>W</kbd> or hold click: thrust
            </span>
            <span>
              <kbd className={KEY}>Space</kbd> boost
            </span>
            <span>
              <kbd className={KEY}>E</kbd> scan
            </span>
            <span>
              <kbd className={KEY}>Esc</kbd> leave
            </span>
          </p>
        </div>
      </div>

      <ul className={`absolute bottom-6 right-[var(--gutter)] hidden flex-col items-end gap-1 ${reading ? '' : 'lg:flex'}`} aria-label="Autopilot">
        {CLUSTERS.map((cluster, c) => (
          <li key={cluster.title}>
            <button
              type="button"
              onClick={() => onJump(c)}
              className="pointer-events-auto inline-flex min-h-[36px] items-center gap-2.5 rounded-md bg-cyber-darker/70 px-3 text-cyber-secondary transition-colors hover:text-white"
            >
              {cluster.title}
              <ClusterGlyph shape={cluster.glyph} color={cluster.color} size={12} />
              <kbd className={KEY}>{c + 1}</kbd>
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}
