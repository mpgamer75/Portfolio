import { useSyncExternalStore } from 'react';

/**
 * The capture-the-flag game: five flags hidden around the site, handed in at
 * the console. Only their SHA-256 digests are here, so reading the bundle
 * says which flags exist, not what they are.
 */
export interface Challenge {
  id: string;
  title: string;
  hint: string;
  digest: string;
}

export const CHALLENGES: Challenge[] = [
  {
    id: 'recon',
    title: 'Recon',
    hint: 'Crawlers read a page before people do. View the source and look for a note that is not meant for them.',
    digest: '09f76c074ef3967d72c70d6229d61537cad12a6c0c69b7f83953b0fe0aeb9007',
  },
  {
    id: 'headers',
    title: 'On the wire',
    hint: 'A server says more than the page it sends. Try: curl -I /',
    digest: '4cd6bb1f14678b4f3e1e8cee6ef97182295481b9211e6a396f52b2bb3a9d977b',
  },
  {
    id: 'crypto',
    title: 'Vault',
    hint: 'cat .secrets/README, then read how Encryptor works. One of its algorithms is the key.',
    digest: 'ff5cce90ba84b95a1324c08763d875b106ea0f1ccb83a8eea404e5ea7cde3546',
  },
  {
    id: 'lens',
    title: 'Through the lens',
    hint: 'In Projects, the pointer turns a screenshot back into characters. One of them hides a line that makes sense.',
    digest: '5b75bfcbbcbedb87292e7c2c647d5d06b48d34b682b6db088c5197e6a464b224',
  },
  {
    id: 'station',
    title: 'Derelict',
    hint: 'Something metal circles Tools & Platforms. Pilot a ship out there and scan it.',
    digest: '612675846e14c28d89535638ae97425354faa1ef9555f5ceea66135a8d0eeb09',
  },
];

const KEY = 'cl-flags';
const EVENT = 'flags:change';
let cache: { raw: string; ids: string[] } = { raw: '', ids: [] };
const NONE: string[] = [];

function read(): string[] {
  let raw = '';
  try {
    raw = localStorage.getItem(KEY) ?? '';
  } catch {
    return cache.ids; // Storage blocked: flags last as long as the page.
  }
  if (raw !== cache.raw) {
    cache = { raw, ids: raw.split(',').filter((id) => CHALLENGES.some((c) => c.id === id)) };
  }
  return cache.ids;
}

function save(ids: string[]): void {
  cache = { raw: ids.join(','), ids };
  try {
    localStorage.setItem(KEY, cache.raw);
  } catch {}
  window.dispatchEvent(new Event(EVENT));
}

async function sha256(text: string): Promise<string> {
  const bytes = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
  return Array.from(new Uint8Array(bytes), (b) => b.toString(16).padStart(2, '0')).join('');
}

/** Hands in a flag. */
export async function submitFlag(text: string): Promise<{ result: 'wrong' | 'known' | 'new'; challenge?: Challenge }> {
  const digest = await sha256(text.trim());
  const challenge = CHALLENGES.find((c) => c.digest === digest);
  if (!challenge) return { result: 'wrong' };
  const ids = read();
  if (ids.includes(challenge.id)) return { result: 'known', challenge };
  save([...ids, challenge.id]);
  return { result: 'new', challenge };
}

export const foundFlags = read;
export const resetFlags = () => save([]);

const subscribe = (callback: () => void) => {
  window.addEventListener(EVENT, callback);
  window.addEventListener('storage', callback);
  return () => {
    window.removeEventListener(EVENT, callback);
    window.removeEventListener('storage', callback);
  };
};

/** Ids of the flags found so far. */
export const useFlags = (): string[] => useSyncExternalStore(subscribe, read, () => NONE);
