'use client';

import Image from 'next/image';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Maximize2, Minimize2, X } from 'lucide-react';
import CipherVeil from '@/components/ui/CipherVeil';
import DigitalRain from '@/components/ui/DigitalRain';
import { projects } from '@/components/sections/projectsData';
import { useProjectModal } from '@/components/ui/ProjectModalProvider';
import { CHALLENGES, useFlags } from '@/lib/flags';
import { CONSOLE_OPEN } from '@/lib/site';
import { keyTick } from '@/lib/sound';
import { completions, runLine, type Shell } from '@/lib/shell/commands';
import { FS, HOME_PATH, shortPath, type DirNode, type Line, type Seg } from '@/lib/shell/fs';

/** One-tap commands, so a phone never needs its keyboard. */
const CHIPS = ['help', 'ls', 'neofetch', 'nmap', 'fly python', 'pilot', 'ctf', 'cv'];
const MAX_LOG = 400;

type Entry =
  | { id: number; kind: 'input'; prompt: string; text: string }
  | { id: number; kind: 'line'; line: Line }
  | { id: number; kind: 'picture'; src: string; alt: string };
type NewEntry = Entry extends infer E ? (E extends { id: number } ? Omit<E, 'id'> : never) : never;

const TONES: Record<NonNullable<Seg['tone']>, string> = {
  accent: 'text-cyber-brand',
  dim: 'text-cyber-accent',
  bright: 'text-white font-semibold',
  warn: 'text-[#fda4af]',
};
const LINK = 'underline decoration-current/30 underline-offset-4 hover:decoration-current';

function OutLine({ line, onRun }: { line: Line; onRun: (command: string) => void }) {
  if (typeof line === 'string') return <div className="console-line">{line || ' '}</div>;
  return (
    <div className="console-line">
      {line.map((s, i) => {
        const cls = s.tone ? TONES[s.tone] : '';
        if (s.run) {
          return (
            <button key={i} type="button" onClick={() => onRun(s.run!)} className={`${cls} ${LINK} text-left`}>
              {s.t}
            </button>
          );
        }
        if (s.href) {
          return (
            <a key={i} href={s.href} target={s.href.startsWith('http') ? '_blank' : undefined} rel="noopener noreferrer" className={`${cls} ${LINK}`}>
              {s.t}
            </a>
          );
        }
        return (
          <span key={i} className={cls}>
            {s.t}
          </span>
        );
      })}
    </div>
  );
}

/** The file system as a tree to click, for people who would rather not type. */
function Files({ node, path, cwd, onRun }: { node: DirNode; path: string; cwd: string; onRun: (command: string) => void }) {
  return (
    <ul>
      {Object.entries(node.entries)
        .filter(([name]) => !name.startsWith('.'))
        .map(([name, child]) => {
          const full = `${path}/${name}`;
          if (child.kind === 'file') {
            return (
              <li key={name}>
                <button type="button" onClick={() => onRun(`cat ${shortPath(full)}`)} className="console-file">
                  {name}
                </button>
              </li>
            );
          }
          return (
            <li key={name}>
              <details open={cwd.startsWith(full) || undefined}>
                <summary className={`console-file ${cwd === full ? 'text-cyber-brand' : 'text-white'}`}>{name}/</summary>
                <div className="ml-[7px] border-l border-white/10 pl-3">
                  <Files node={child} path={full} cwd={cwd} onRun={onRun} />
                </div>
              </details>
            </li>
          );
        })}
    </ul>
  );
}

const HOME_NODE = (FS.entries.home as DirNode).entries.charles as DirNode;

function Flags({ onRun }: { onRun: (command: string) => void }) {
  const found = useFlags();
  return (
    <div className="mt-5 border-t border-white/10 pt-4">
      <button type="button" onClick={() => onRun('ctf')} className="text-white hover:text-cyber-brand">
        Capture the flag{' '}
        <span className="text-cyber-accent">
          {found.length}/{CHALLENGES.length}
        </span>
      </button>
      <ul className="mt-2 space-y-1">
        {CHALLENGES.map((c) => (
          <li key={c.id} className={found.includes(c.id) ? 'text-cyber-brand' : 'text-cyber-accent'}>
            [{found.includes(c.id) ? 'x' : ' '}] {c.title}
          </li>
        ))}
      </ul>
    </div>
  );
}

/**
 * A shell over the site. Ctrl/⌘+K, "/" or the status bar opens it, docked along
 * the bottom of the window: the page stays live above it, so a command that
 * moves the site (fly, land, nova) can be watched as it happens. Commands and
 * files are in lib/shell; this is the terminal they run in. On phones it covers
 * the page and steps aside when a command goes somewhere.
 */
export default function Console() {
  const [open, setOpen] = useState(false);
  const [tall, setTall] = useState(false);
  const [value, setValue] = useState('');
  const [log, setLog] = useState<Entry[]>([]);
  const [cwd, setCwd] = useState(HOME_PATH);
  const [root, setRoot] = useState(false);
  const [busy, setBusy] = useState(false);
  const [raining, setRaining] = useState(false);
  const [history, setHistory] = useState<string[]>([]);
  const [recall, setRecall] = useState(-1);
  const { openProject, closeProject } = useProjectModal();

  const inputRef = useRef<HTMLInputElement>(null);
  const logRef = useRef<HTMLDivElement>(null);
  const opener = useRef<HTMLElement | null>(null);
  const nextId = useRef(1);

  const push = useCallback((...entries: NewEntry[]) => {
    setLog((prev) => [...prev, ...entries.map((entry) => ({ ...entry, id: nextId.current++ }) as Entry)].slice(-MAX_LOG));
  }, []);

  const close = useCallback(() => {
    setOpen(false);
    opener.current?.focus({ preventScroll: true });
    opener.current = null;
  }, []);

  const prompt = `${root ? 'root' : 'visitor'}@portfolio:${shortPath(cwd)}${root ? '#' : '$'}`;
  const shell: Shell = useMemo(
    () => ({
      cwd,
      setCwd,
      root,
      setRoot,
      history,
      clear: () => setLog([]),
      close,
      yield: () => {
        setTall(false);
        if (window.matchMedia('(max-width: 767px)').matches) close();
      },
      openProject: (title) => {
        const project = projects.find((p) => p.title === title);
        if (project) openProject(project);
      },
      picture: (src, alt) => push({ kind: 'picture', src, alt }),
      rain: () => setRaining(true),
    }),
    [cwd, root, history, close, openProject, push],
  );
  // `cd x && ls`: the second command must see what the first one changed.
  const live = useRef(shell);
  useEffect(() => {
    live.current = shell;
  }, [shell]);

  const run = useCallback(
    async (raw: string) => {
      const input = raw.trim();
      setValue('');
      setRecall(-1);
      push({ kind: 'input', prompt, text: input });
      if (!input) return;
      setHistory((prev) => [...prev, input]);
      setBusy(true);
      const session: Shell = {
        ...live.current,
        setCwd: (path) => {
          session.cwd = path;
          setCwd(path);
        },
        setRoot: (next) => {
          session.root = next;
          setRoot(next);
        },
      };
      try {
        await runLine(input, session, (...lines) => push(...lines.map((line): NewEntry => ({ kind: 'line', line }))));
      } catch {
        push({ kind: 'line', line: [{ t: 'The command failed. Check your connection and try again.', tone: 'warn' }] });
      }
      setBusy(false);
      if (window.matchMedia('(pointer: fine)').matches) inputRef.current?.focus({ preventScroll: true });
    },
    [prompt, push],
  );

  const show = useCallback(
    (command?: string) => {
      closeProject();
      if (!opener.current) opener.current = document.activeElement as HTMLElement | null;
      setOpen(true);
      if (command) void run(command);
    },
    [closeProject, run],
  );

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if ('piloting' in document.documentElement.dataset) return;
      const typing = (event.target as HTMLElement).closest?.('input, textarea, select, [contenteditable]');
      const combo = (event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'k';
      const slash = event.key === '/' && !typing && !event.ctrlKey && !event.metaKey && !event.altKey;
      if (!combo && !slash) return;
      event.preventDefault();
      if (combo && open) close();
      else {
        show();
        inputRef.current?.focus({ preventScroll: true });
      }
    };
    const onOpen = (event: Event) => {
      const command = (event as CustomEvent<string | undefined>).detail;
      if (open && !command) close();
      else show(command);
    };
    window.addEventListener('keydown', onKey);
    window.addEventListener(CONSOLE_OPEN, onOpen);
    return () => {
      window.removeEventListener('keydown', onKey);
      window.removeEventListener(CONSOLE_OPEN, onOpen);
    };
  }, [open, show, close]);

  // While docked, the page above knows how much room it has left (`--dock`).
  useEffect(() => {
    const { dataset } = document.documentElement;
    if (!open) return;
    dataset.console = tall ? 'tall' : 'docked';
    // Focusing the field on a phone would throw its keyboard over the chips.
    if (window.matchMedia('(pointer: fine)').matches) inputRef.current?.focus({ preventScroll: true });
    return () => {
      delete dataset.console;
    };
  }, [open, tall]);

  useEffect(() => {
    logRef.current?.scrollTo({ top: logRef.current.scrollHeight });
  }, [log, open, tall]);

  const options = useMemo(() => (value ? completions(value, { cwd, root }).filter((o) => o !== value) : []), [value, cwd, root]);
  const guess = options[0];

  const onKeyDown = (event: React.KeyboardEvent<HTMLInputElement>) => {
    if (event.key.length === 1) keyTick();
    if (event.key === 'Tab' && !event.shiftKey && guess) {
      event.preventDefault();
      // As far as every option agrees; when that adds nothing, take the first.
      let shared = options.reduce((a, b) => {
        let i = 0;
        while (i < a.length && a[i] === b[i]) i++;
        return a.slice(0, i);
      });
      if (shared.length <= value.length) shared = guess;
      setValue(shared + (options.length === 1 && !shared.endsWith('/') ? ' ' : ''));
    } else if (event.key === 'ArrowRight' && guess && event.currentTarget.selectionStart === value.length) {
      event.preventDefault();
      setValue(guess);
    } else if (event.key === 'ArrowUp' || event.key === 'ArrowDown') {
      if (history.length === 0) return;
      event.preventDefault();
      const next = Math.max(-1, Math.min(history.length - 1, recall + (event.key === 'ArrowUp' ? 1 : -1)));
      setRecall(next);
      setValue(next < 0 ? '' : history[history.length - 1 - next]);
    } else if (event.ctrlKey && event.key.toLowerCase() === 'l') {
      event.preventDefault();
      setLog([]);
    } else if (event.ctrlKey && event.key.toLowerCase() === 'c' && window.getSelection()?.isCollapsed !== false) {
      event.preventDefault();
      push({ kind: 'input', prompt, text: `${value}^C` });
      setValue('');
    }
  };

  return (
    <>
      <section
        aria-label="Console"
        className="console"
        data-open={open || undefined}
        data-tall={tall || undefined}
        inert={!open}
        onKeyDown={(e) => {
          if (e.key !== 'Escape') return;
          e.stopPropagation();
          close();
        }}
      >
        <div className="flex h-11 flex-shrink-0 items-center border-b border-white/10 pl-[var(--gutter)] pr-[calc(var(--gutter)-0.75rem)]">
          <span className="truncate text-cyber-accent">
            <span className="text-cyber-brand">{root ? 'root' : 'visitor'}@portfolio</span>: {shortPath(cwd)}
          </span>
          <button
            type="button"
            onClick={() => setTall(!tall)}
            aria-label={tall ? 'Dock the console' : 'Fill the window'}
            className="ml-auto hidden h-11 w-11 items-center justify-center text-cyber-accent hover:text-white md:flex"
          >
            {tall ? <Minimize2 size={15} aria-hidden="true" /> : <Maximize2 size={15} aria-hidden="true" />}
          </button>
          <button
            type="button"
            onClick={close}
            aria-label="Close the console"
            className="ml-auto flex h-11 w-11 items-center justify-center text-cyber-accent hover:text-white md:ml-0"
          >
            <X size={18} aria-hidden="true" />
          </button>
        </div>

        <div className="flex min-h-0 flex-1">
          {/* A click on empty log space goes to the prompt, as in any terminal. */}
          <div
            className="flex min-w-0 flex-1 flex-col"
            onClick={(e) => {
              if (window.getSelection()?.isCollapsed && !(e.target as HTMLElement).closest('button, a, input')) inputRef.current?.focus({ preventScroll: true });
            }}
          >
            <div ref={logRef} role="log" className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-[var(--gutter)] py-4">
              <div className="console-line text-cyber-accent">
                This site is also a file system, and this shell drives it. Start with{' '}
                <button type="button" onClick={() => void run('help')} className={`text-cyber-brand ${LINK}`}>
                  help
                </button>
                , or look for the{' '}
                <button type="button" onClick={() => void run('ctf')} className={`text-cyber-brand ${LINK}`}>
                  five flags
                </button>
                .
              </div>
              {log.map((entry) =>
                entry.kind === 'input' ? (
                  <div key={entry.id} className="console-line mt-3 text-white">
                    <span className="text-cyber-brand">{entry.prompt} </span>
                    {entry.text}
                  </div>
                ) : entry.kind === 'line' ? (
                  <OutLine key={entry.id} line={entry.line} onRun={(command) => void run(command)} />
                ) : (
                  <div key={entry.id} className="relative my-2 aspect-video w-full max-w-2xl overflow-hidden rounded-md border border-white/15">
                    <Image
                      src={entry.src}
                      alt={`Screenshot of ${entry.alt}`}
                      fill
                      sizes="672px"
                      className="object-cover object-left-top"
                      onLoad={() => logRef.current?.scrollTo({ top: logRef.current.scrollHeight })}
                    />
                    <CipherVeil />
                  </div>
                ),
              )}
            </div>

            <ul className="flex flex-shrink-0 gap-2 overflow-x-auto px-[var(--gutter)] pb-2.5 [scrollbar-width:none]" aria-label="Quick commands">
              {CHIPS.map((command) => (
                <li key={command}>
                  <button
                    type="button"
                    onClick={() => void run(command)}
                    className="min-h-[34px] whitespace-nowrap rounded-md border border-cyber-brand/25 bg-cyber-brand/10 px-3 text-xs text-cyber-brand transition-colors hover:border-cyber-brand"
                  >
                    {command}
                  </button>
                </li>
              ))}
            </ul>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (!busy) void run(value);
              }}
              className="flex flex-shrink-0 items-center gap-2.5 border-t border-white/10 px-[var(--gutter)]"
            >
              <span aria-hidden="true" className="hidden whitespace-nowrap text-cyber-brand sm:inline">
                {prompt}
              </span>
              <span aria-hidden="true" className="text-cyber-brand sm:hidden">
                {root ? '#' : '$'}
              </span>
              <div className="relative min-w-0 flex-1">
                <span aria-hidden="true" className="pointer-events-none absolute inset-0 flex items-center overflow-hidden whitespace-pre text-white/40">
                  <span className="invisible">{value}</span>
                  {guess?.slice(value.length)}
                  {guess && <span className="ml-4 text-xs">{options.length > 1 ? `tab, ${options.length} matches` : 'tab'}</span>}
                </span>
                <input
                  ref={inputRef}
                  value={value}
                  onChange={(e) => {
                    setValue(e.target.value);
                    setRecall(-1);
                  }}
                  onKeyDown={onKeyDown}
                  aria-label="Command"
                  autoCapitalize="none"
                  autoComplete="off"
                  autoCorrect="off"
                  spellCheck={false}
                  className="relative h-12 w-full bg-transparent text-base text-white caret-cyber-brand outline-none md:text-sm"
                />
              </div>
            </form>
          </div>

          <aside aria-label="Files" className="hidden w-[24rem] flex-shrink-0 overflow-y-auto overscroll-contain border-l border-white/10 py-4 pl-6 pr-[var(--gutter)] text-[13px] lg:block">
            <Files node={HOME_NODE} path={HOME_PATH} cwd={cwd} onRun={(command) => void run(command)} />
            <Flags onRun={(command) => void run(command)} />
          </aside>
        </div>
      </section>
      {raining && <DigitalRain onDone={() => setRaining(false)} />}
    </>
  );
}
