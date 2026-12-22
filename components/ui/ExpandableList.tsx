'use client';

import { useId, useState } from 'react';
import { ChevronDown } from 'lucide-react';

const Item = ({ children }: { children: string }) => (
  <li className="flex items-start pb-2 text-sm leading-relaxed text-cyber-secondary sm:text-[15px]">
    <span aria-hidden="true" className="mr-2 flex-shrink-0 text-cyber-brand2">
      ▹
    </span>
    <span>{children}</span>
  </li>
);

/**
 * Bullet list that shows its first item and folds the rest behind a button.
 * The folded part stays in the page (find-in-page, crawlers) but is inert.
 */
export default function ExpandableList({ items, label }: { items: string[]; label: string }) {
  const [open, setOpen] = useState(false);
  const id = useId();
  if (items.length === 0) return null;
  const [first, ...rest] = items;

  return (
    <div>
      <ul>
        <Item>{first}</Item>
      </ul>
      {rest.length > 0 && (
        <>
          <div id={id} className="fold" data-open={open || undefined} inert={!open}>
            <ul className="min-h-0 overflow-hidden">
              {rest.map((item) => (
                <Item key={item}>{item}</Item>
              ))}
            </ul>
          </div>
          <button
            type="button"
            aria-expanded={open}
            aria-controls={id}
            aria-label={`${open ? 'Show fewer' : `Show ${rest.length} more`} details about ${label}`}
            onClick={() => setOpen((v) => !v)}
            className="-mb-2 -ml-2 inline-flex min-h-[44px] items-center gap-1.5 rounded-md px-2 font-mono text-xs text-cyber-brand transition-colors hover:text-cyber-primary sm:text-sm"
          >
            {open ? 'less' : `${rest.length} more`}
            <ChevronDown
              size={15}
              aria-hidden="true"
              className={`transition-transform duration-300 ${open ? 'rotate-180' : ''}`}
            />
          </button>
        </>
      )}
    </div>
  );
}
