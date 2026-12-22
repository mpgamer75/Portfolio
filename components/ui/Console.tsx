'use client';

import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { useReducedMotion } from 'framer-motion';
import { projects } from '@/components/sections/projectsData';
import { useProjectModal } from '@/components/ui/ProjectModalProvider';
import { navItems, socialLinks } from '@/lib/links';
import { requestNova } from '@/lib/star';

/** Fired on window to open the console (the nav button uses it). */
export const CONSOLE_OPEN = 'console:open';

const slug = (title: string) => title.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/-$/, '');
const sections = navItems.map((item) => item.href.slice(1));
const link = (label: string) => socialLinks.find((l) => l.label === label)!.href;

const HELP: [string, string][] = [
  [sections.join(' | '), 'go to a section'],
  ['ls', 'list the projects'],
  ['open <project>', 'open a project'],
  ['cv', 'download my CV'],
  ['github | linkedin | email', 'reach me elsewhere'],
  ['whoami', 'the short version'],
  ['nova', 'blow up the star'],
  ['clear | exit', 'tidy up, or leave'],
];
const COMMANDS = [
  'help', ...sections, 'ls', ...projects.map((p) => `open ${slug(p.title)}`),
  'cv', 'github', 'linkedin', 'email', 'whoami', 'nova', 'clear', 'exit',
];
/** One-tap commands, so a phone never needs the keyboard. */
const CHIPS = ['help', 'experience', 'skills', 'ls', 'cv', 'contact', 'nova'];

interface Entry {
  id: number;
  input: string;
  output: ReactNode;
}

/**
 * A shell over the site: Ctrl/⌘+K or "/" opens it, and every command does
 * something real (jump to a section, open a project, get the CV). A shortcut
 * for people who like shells, never the only way to anything.
 */
export default function Console() {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const logRef = useRef<HTMLDivElement>(null);
  const nextId = useRef(1);
  const recall = useRef(-1);
  const [value, setValue] = useState('');
  const [log, setLog] = useState<Entry[]>([]);
  const { openProject, closeProject } = useProjectModal();
  const reduced = useReducedMotion();

  const open = useCallback(() => {
    const dialog = dialogRef.current;
    if (!dialog || dialog.open) return;
    closeProject();
    dialog.showModal();
    // Focusing the field on a phone would throw the keyboard over the chips.
    if (window.matchMedia('(pointer: fine)').matches) inputRef.current?.focus();
  }, [closeProject]);
  const close = () => dialogRef.current?.close();

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      const typing = (event.target as HTMLElement).closest?.('input, textarea, select, [contenteditable]');
      const combo = (event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'k';
      const slash = event.key === '/' && !typing && !event.ctrlKey && !event.metaKey && !event.altKey;
      if (!combo && !slash) return;
      event.preventDefault();
      if (combo && dialogRef.current?.open) dialogRef.current.close();
      else open();
    };
    window.addEventListener('keydown', onKey);
    window.addEventListener(CONSOLE_OPEN, open);
    return () => {
      window.removeEventListener('keydown', onKey);
      window.removeEventListener(CONSOLE_OPEN, open);
    };
  }, [open]);

  useEffect(() => {
    logRef.current?.scrollTo({ top: logRef.current.scrollHeight });
  }, [log]);

  const go = (id: string) => {
    close();
    // After the dialog has handed focus back, or that would cancel the scroll.
    requestAnimationFrame(() => document.getElementById(id)?.scrollIntoView());
  };
  const visit = (href: string) => {
    const a = document.createElement('a');
    a.href = href;
    if (href.startsWith('http')) {
      a.target = '_blank';
      a.rel = 'noopener noreferrer';
    }
    if (href.endsWith('.pdf')) a.download = '';
    a.click();
  };

  const execute = (raw: string): ReactNode | undefined => {
    const [name, ...rest] = raw.toLowerCase().replace(/^\//, '').split(/\s+/);
    const arg = rest.join('-');
    if (sections.includes(name)) return void go(name);
    switch (name) {
      case 'help':
        return (
          <dl className="grid gap-x-6 gap-y-1 sm:grid-cols-[auto_1fr]">
            {HELP.map(([command, what]) => (
              <div key={command} className="contents">
                <dt className="text-cyber-brand">{command}</dt>
                <dd className="mb-1.5 text-cyber-accent sm:mb-0">{what}</dd>
              </div>
            ))}
          </dl>
        );
      case 'ls':
        return (
          <ul>
            {projects.map((p) => (
              <li key={p.title}>
                <button
                  type="button"
                  onClick={() => run(`open ${slug(p.title)}`)}
                  className="min-h-[36px] text-left text-cyber-brand underline decoration-cyber-brand/30 underline-offset-4 hover:decoration-cyber-brand"
                >
                  {slug(p.title)}
                </button>
                <span className="text-cyber-accent"> {p.tech.slice(0, 3).join(', ')}</span>
              </li>
            ))}
          </ul>
        );
      case 'open': {
        const project = arg && projects.find((p) => slug(p.title).startsWith(arg));
        if (!project) return `open: no project called "${rest.join(' ')}". Type ls to see them.`;
        close();
        openProject(project);
        return;
      }
      case 'cv':
        visit('/cv.pdf');
        return 'Downloading cv.pdf';
      case 'github':
      case 'linkedin':
      case 'email': {
        const href = link({ github: 'GitHub', linkedin: 'LinkedIn', email: 'Email' }[name]);
        visit(href);
        return `Opening ${href.replace(/^mailto:/, '')}`;
      }
      case 'whoami':
        return 'Charles Lantigua Jorge. Cybersecurity Consultant at HeadMind Partners, Paris.';
      case 'nova':
        if (reduced) return 'nova: your system asks for reduced motion, so the star stays calm.';
        go('home');
        requestNova();
        return;
      case 'sudo':
        return 'Permission denied. Nice try.';
      case 'exit':
        return void close();
      default:
        return `${name}: command not found. Type help.`;
    }
  };

  const run = (raw: string) => {
    const input = raw.trim();
    setValue('');
    recall.current = -1;
    if (!input) return;
    if (input === 'clear') return setLog([]);
    const output = execute(input);
    setLog((prev) => [...prev, { id: nextId.current++, input, output }]);
  };

  const guess = value ? COMMANDS.find((c) => c.startsWith(value.toLowerCase()) && c !== value.toLowerCase()) : undefined;

  const onKeyDown = (event: React.KeyboardEvent<HTMLInputElement>) => {
    if (event.key === 'Tab' && !event.shiftKey && guess) {
      event.preventDefault();
      setValue(guess);
    } else if ((event.key === 'ArrowUp' || event.key === 'ArrowDown') && log.length) {
      event.preventDefault();
      const next = recall.current + (event.key === 'ArrowUp' ? 1 : -1);
      recall.current = Math.max(-1, Math.min(log.length - 1, next));
      setValue(recall.current < 0 ? '' : log[log.length - 1 - recall.current].input);
    }
  };

  return (
    <dialog
      ref={dialogRef}
      aria-label="Console"
      className="console"
      onClick={(e) => e.target === e.currentTarget && close()}
    >
      <div className="flex h-full flex-col">
        <div className="flex items-center justify-between border-b border-white/10 py-1 pl-5 pr-2">
          <span className="text-cyber-accent">charles@portfolio</span>
          <button
            type="button"
            onClick={close}
            className="min-h-[44px] rounded-md px-3 text-cyber-accent transition-colors hover:text-white"
          >
            esc
          </button>
        </div>

        <div ref={logRef} role="log" className="min-h-0 flex-1 space-y-3 overflow-y-auto overscroll-contain px-5 py-4">
          <p className="text-cyber-secondary">Every command here works. Start with help.</p>
          {log.map((entry) => (
            <div key={entry.id}>
              <p className="text-white">
                <span className="text-cyber-brand">$ </span>
                {entry.input}
              </p>
              {entry.output && <div className="mt-1 text-cyber-secondary">{entry.output}</div>}
            </div>
          ))}
        </div>

        <ul className="flex gap-2 overflow-x-auto px-5 pb-3" aria-label="Quick commands">
          {CHIPS.map((command) => (
            <li key={command}>
              <button
                type="button"
                onClick={() => run(command)}
                className="min-h-[36px] rounded-md border border-cyber-brand/25 bg-cyber-brand/10 px-3 text-xs text-cyber-brand transition-colors hover:border-cyber-brand"
              >
                {command}
              </button>
            </li>
          ))}
        </ul>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            run(value);
          }}
          className="flex items-center gap-2 border-t border-white/10 px-5"
        >
          <span aria-hidden="true" className="text-cyber-brand">
            $
          </span>
          <div className="relative flex-1">
            <span aria-hidden="true" className="pointer-events-none absolute inset-0 flex items-center whitespace-pre text-white/40">
              <span className="invisible">{value}</span>
              {guess?.slice(value.length)}
              {guess && <span className="ml-3 text-xs">tab</span>}
            </span>
            <input
              ref={inputRef}
              value={value}
              onChange={(e) => setValue(e.target.value)}
              onKeyDown={onKeyDown}
              aria-label="Command"
              autoCapitalize="none"
              autoComplete="off"
              autoCorrect="off"
              spellCheck={false}
              className="relative h-14 w-full bg-transparent text-base text-white caret-cyber-brand outline-none"
            />
          </div>
        </form>
      </div>
    </dialog>
  );
}
