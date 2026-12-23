import { certifications } from '@/components/sections/certificationsData';
import { jobs } from '@/components/sections/experienceData';
import { projects } from '@/components/sections/projectsData';
import { SKILL_META } from '@/components/three/skillsMeta';
import { SKILL_DOMAINS } from '@/components/sections/skillsData';
import { socialLinks } from '@/lib/links';
import { VAULT } from './vault';

/*
 * The console's file system: the site's own content, as files. It is built
 * from the same data the sections render, so the two cannot disagree.
 */

export type Tone = 'accent' | 'dim' | 'bright' | 'warn';

/** A stretch of output. `run` makes it a button that runs a command, `href` a link. */
export interface Seg {
  t: string;
  tone?: Tone;
  run?: string;
  href?: string;
}
export type Line = string | Seg[];

export interface FileNode {
  kind: 'file';
  lines: () => Line[];
  /** Opens this project's sheet, or fetches this file, when it is opened. */
  project?: string;
  href?: string;
}
export interface DirNode {
  kind: 'dir';
  entries: Record<string, FsNode>;
  /** Only root may look inside. */
  locked?: boolean;
}
export type FsNode = FileNode | DirNode;

export const slug = (text: string) => text.toLowerCase().replace(/[^a-z0-9#+]+/g, '-').replace(/^-|-$/g, '');
export const lineText = (line: Line) => (typeof line === 'string' ? line : line.map((s) => s.t).join(''));

const file = (lines: () => Line[], extra: Partial<FileNode> = {}): FileNode => ({ kind: 'file', lines, ...extra });
const dir = (entries: Record<string, FsNode>, locked = false): DirNode => ({ kind: 'dir', entries, locked });
const fromList = <T,>(list: readonly T[], name: (item: T) => string, node: (item: T) => FsNode) =>
  Object.fromEntries(list.map((item) => [name(item), node(item)]));

const year = (period: string) => period.match(/\d{4}/)?.[0] ?? '';
export const jobFile = (job: (typeof jobs)[number]) =>
  `${year(job.period)}-${slug(job.company.replace('General Consulate of the Dominican Republic', 'DR Consulate').replace(' Platform', ''))}.log`;

const HOME = dir({
  'about.txt': file(() => [
    'Cybersecurity consultant at HeadMind Partners in Paris, and Computer Science',
    '& Cybersecurity Engineering graduate of ECE Paris.',
    '',
    'I specialize in offensive security, tool development and threat analysis.',
  ]),
  'contact.txt': file(() =>
    socialLinks.map((link) => [
      { t: link.label.padEnd(10), tone: 'dim' as const },
      { t: link.href.replace(/^mailto:|^https:\/\/(www\.)?/, ''), tone: 'accent' as const, href: link.href },
    ]),
  ),
  'cv.pdf': file(() => ['cv.pdf is a binary file. Type cv to download it.'], { href: '/cv.pdf' }),
  projects: dir(
    fromList(
      projects,
      (p) => `${slug(p.title)}.md`,
      (p) =>
        file(
          () => [
            [{ t: `# ${p.title}`, tone: 'bright' }],
            '',
            p.description,
            '',
            [{ t: 'built with  ', tone: 'dim' }, { t: p.tech.join(', ') }],
            ...(p.github ? [[{ t: 'source      ', tone: 'dim' as const }, { t: p.github.replace('https://', ''), tone: 'accent' as const, href: p.github }]] : []),
            ...(p.demo ? [[{ t: 'live        ', tone: 'dim' as const }, { t: p.demo.replace('https://', '').replace(/\/$/, ''), tone: 'accent' as const, href: p.demo }]] : []),
            [{ t: 'more        ', tone: 'dim' }, { t: `open ${slug(p.title)}`, tone: 'accent', run: `open ${slug(p.title)}` }],
          ],
          { project: p.title },
        ),
    ),
  ),
  experience: dir(
    fromList(jobs, jobFile, (job) =>
      file(() => [
        [{ t: job.title, tone: 'bright' }],
        [{ t: job.company, tone: 'accent' }, { t: ` · ${job.location}`, tone: 'dim' }],
        [{ t: `${job.period} · ${job.type}`, tone: 'dim' }],
        '',
        ...(job.summary ? [job.summary] : []),
        ...job.highlights.map((h) => `- ${h}`),
      ]),
    ),
  ),
  skills: dir(
    fromList(
      SKILL_DOMAINS,
      (d) => slug(d.title),
      (d) =>
        dir(
          fromList(d.items, slug, (skill) =>
            file(() => {
              const meta = SKILL_META[skill];
              return [
                [{ t: skill, tone: 'bright' }],
                ...(meta ? [meta.blurb, [{ t: 'used in  ', tone: 'dim' as const }, { t: meta.usedIn.map((u) => u.label).join(', ') }]] : []),
                [{ t: `fly ${slug(skill)}`, tone: 'accent' as const, run: `fly ${slug(skill)}` }, { t: '  see it in orbit', tone: 'dim' as const }],
              ];
            }),
          ),
        ),
    ),
  ),
  certs: dir(
    fromList(certifications, (c) => `${c.id}.crt`, (c) =>
      file(() => [
        '-----BEGIN CERTIFICATE-----',
        [{ t: 'subject  ', tone: 'dim' }, { t: 'Charles Lantigua Jorge' }],
        [{ t: 'name     ', tone: 'dim' }, { t: c.name, tone: 'bright' }],
        ...(c.subtitle ? [[{ t: 'detail   ', tone: 'dim' as const }, { t: c.subtitle }]] : []),
        [{ t: 'issuer   ', tone: 'dim' }, { t: c.issuer }],
        ...(c.verifyUrl ? [[{ t: 'verify   ', tone: 'dim' as const }, { t: 'credly.com', tone: 'accent' as const, href: c.verifyUrl }]] : []),
        '-----END CERTIFICATE-----',
      ]),
    ),
  ),
  '.secrets': dir({
    README: file(() => [
      'vault.enc is AES-256-GCM. The real thing, not a drawing of it.',
      'The passphrase is the stream cipher named in projects/encryptor.md,',
      'lower case, digits included.',
      '',
      [{ t: 'usage  ', tone: 'dim' }, { t: 'decrypt .secrets/vault.enc <passphrase>' }],
    ]),
    'vault.enc': file(() => VAULT.match(/.{1,64}/g) ?? []),
  }),
});

const ROOT_LETTER = file(() => [
  'All five. Well played.',
  '',
  'You read source, headers and documentation, you try things, and you do not',
  'stop at the first locked door. I would enjoy working with you.',
  '',
  [
    { t: 'Tell me you made it to root', tone: 'accent', href: 'mailto:charleslantiguajorge@gmail.com?subject=root%40portfolio%3A%20all%20five%20flags' },
  ],
]);

export const FS: DirNode = dir({
  home: dir({ charles: HOME }),
  root: dir({ 'letter.txt': ROOT_LETTER }, true),
  etc: dir({
    motd: file(() => ['This site is also a file system. ls, cd and cat work; so do pipes.']),
    hostname: file(() => ['portfolio']),
  }),
});

export const HOME_PATH = '/home/charles';

/** Absolute, normalised path. */
export function resolvePath(cwd: string, path: string): string {
  const from = path.startsWith('/') ? '' : cwd;
  const parts = `${from}/${path.replace(/^~/, HOME_PATH)}`.split('/');
  if (path.startsWith('~')) parts.splice(0, parts.length, ...path.replace(/^~/, HOME_PATH).split('/'));
  const out: string[] = [];
  for (const part of parts) {
    if (part === '' || part === '.') continue;
    if (part === '..') out.pop();
    else out.push(part);
  }
  return `/${out.join('/')}`;
}

export type Lookup = { node: FsNode; path: string } | { error: 'missing' | 'denied' };

export function lookUp(path: string, root: boolean): Lookup {
  let node: FsNode = FS;
  for (const part of path.split('/').filter(Boolean)) {
    if (node.kind !== 'dir') return { error: 'missing' };
    if (node.locked && !root) return { error: 'denied' };
    const next: FsNode | undefined = node.entries[part];
    if (!next) return { error: 'missing' };
    node = next;
  }
  if (node.kind === 'dir' && node.locked && !root) return { error: 'denied' };
  return { node, path };
}

export const shortPath = (path: string) => (path === HOME_PATH ? '~' : path.startsWith(`${HOME_PATH}/`) ? `~${path.slice(HOME_PATH.length)}` : path);
