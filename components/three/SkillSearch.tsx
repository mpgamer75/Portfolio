'use client';

import { useId, useRef, useState } from 'react';
import { Search } from 'lucide-react';

export interface SearchEntry {
  label: string;
  group: string;
  color: string;
}

const MAX_RESULTS = 7;
const plain = (text: string) => text.toLowerCase().replace(/[^a-z0-9#+]/g, '');

/** Find a skill, a domain or a project by name and fly to it. */
export default function SkillSearch({ entries, onPick }: { entries: SearchEntry[]; onPick: (label: string) => void }) {
  const [value, setValue] = useState('');
  const [open, setOpen] = useState(false);
  const [at, setAt] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);
  const listId = useId();

  const want = plain(value);
  const results = want
    ? entries
        .map((entry) => ({ entry, place: plain(entry.label).indexOf(want) }))
        .filter(({ place }) => place >= 0)
        .sort((a, b) => a.place - b.place || a.entry.label.length - b.entry.label.length)
        .slice(0, MAX_RESULTS)
        .map(({ entry }) => entry)
    : [];
  const shown = open && want !== '';

  const pick = (entry: SearchEntry | undefined) => {
    if (!entry) return;
    onPick(entry.label);
    setValue('');
    setOpen(false);
    inputRef.current?.blur();
  };

  return (
    <div className="relative w-72">
      <Search size={14} aria-hidden="true" className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-cyber-brand" />
      <input
        ref={inputRef}
        role="combobox"
        aria-label="Find a skill"
        aria-expanded={shown}
        aria-controls={listId}
        aria-activedescendant={shown && results[at] ? `${listId}-${at}` : undefined}
        aria-autocomplete="list"
        autoComplete="off"
        spellCheck={false}
        placeholder="Find a skill"
        value={value}
        onChange={(e) => {
          setValue(e.target.value);
          setAt(0);
          setOpen(true);
        }}
        onFocus={() => setOpen(true)}
        onBlur={() => setOpen(false)}
        onKeyDown={(e) => {
          // The stage's own keys (arrows, P, +) must not fire while typing here.
          e.stopPropagation();
          if (e.key === 'Enter') pick(results[at]);
          else if (e.key === 'Escape') {
            setValue('');
            inputRef.current?.blur();
          } else if (e.key === 'ArrowDown') setAt((i) => Math.min(results.length - 1, i + 1));
          else if (e.key === 'ArrowUp') setAt((i) => Math.max(0, i - 1));
          else return;
          e.preventDefault();
        }}
        className="h-11 w-full rounded-md border border-white/20 bg-cyber-darker/80 pl-9 pr-3 font-mono text-xs text-white placeholder:text-cyber-accent focus-visible:border-cyber-brand focus-visible:outline-none"
      />
      {shown && (
        <ul
          id={listId}
          role="listbox"
          aria-label="Matches"
          className="absolute inset-x-0 top-full z-30 mt-1 overflow-hidden rounded-md border border-white/15 bg-[#070b1c] py-1 font-mono text-xs shadow-[0_24px_60px_-20px_#000]"
        >
          {results.length === 0 && <li className="px-3 py-2.5 text-cyber-accent">Nothing by that name in orbit.</li>}
          {results.map((entry, i) => (
            <li
              key={entry.label}
              id={`${listId}-${i}`}
              role="option"
              aria-selected={i === at}
              onPointerEnter={() => setAt(i)}
              // Before the input's blur, which would close the list first.
              onPointerDown={(e) => {
                e.preventDefault();
                pick(entry);
              }}
              className={`flex cursor-pointer items-center gap-2.5 px-3 py-2.5 ${i === at ? 'bg-cyber-brand/15 text-white' : 'text-cyber-secondary'}`}
            >
              <span aria-hidden="true" className="h-2 w-2 flex-shrink-0 rounded-full" style={{ backgroundColor: entry.color }} />
              <span className="flex-shrink-0">{entry.label}</span>
              <span className="ml-auto truncate pl-2 text-[11px] text-cyber-accent">{entry.group}</span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
