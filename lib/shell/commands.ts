import { jobs } from '@/components/sections/experienceData';
import { projects } from '@/components/sections/projectsData';
import { certifications } from '@/components/sections/certificationsData';
import { SKILL_DOMAINS } from '@/components/sections/skillsData';
import { CHALLENGES, foundFlags, resetFlags, submitFlag } from '@/lib/flags';
import { navItems, socialLinks } from '@/lib/links';
import { FLIGHT_JUMP, goToSection, prefersReducedMotion, sendToSkills } from '@/lib/site';
import { setSound } from '@/lib/sound';
import { requestNova } from '@/lib/star';
import { FS, HOME_PATH, jobFile, lineText, lookUp, resolvePath, shortPath, slug, type DirNode, type FsNode, type Line, type Seg } from './fs';
import { VAULT, VAULT_ITERATIONS } from './vault';

/** What a command can do to the console it runs in. */
export interface Shell {
  cwd: string;
  setCwd: (path: string) => void;
  root: boolean;
  setRoot: (root: boolean) => void;
  history: string[];
  clear: () => void;
  close: () => void;
  /** Steps aside before the page moves: closes on a phone, stays docked beside it otherwise. */
  yield: () => void;
  openProject: (title: string) => void;
  /** Shows a project's screenshot in the log. */
  picture: (src: string, alt: string) => void;
  rain: () => void;
}

/** Where the shell stands: all that completing a line needs to know. */
export type Place = Pick<Shell, 'cwd' | 'root'>;

type Emit = (...lines: Line[]) => void;
interface Command {
  usage: string;
  about: string;
  /** Left out of `help`: found, not listed. */
  hidden?: boolean;
  /** Completions for its argument. */
  complete?: (shell: Place, word: string) => string[];
  run: (args: string[], io: { shell: Shell; emit: Emit; stdin: string[] | null; /** Its output is read by a person, not by the next command. */ tty: boolean }) => void | Promise<void>;
}

const sleep = (ms: number) => new Promise<void>((done) => setTimeout(done, prefersReducedMotion() ? 0 : ms));
const seg = (t: string, tone?: Seg['tone'], extra: Partial<Seg> = {}): Seg => ({ t, tone, ...extra });
const fail = (text: string): Line => [seg(text, 'warn')];

const SECTIONS = navItems.map((item) => item.href.slice(1));
const PROJECT_SLUGS = projects.map((p) => slug(p.title));
const SKILLS = SKILL_DOMAINS.flatMap((d) => d.items);
const FLY_TARGETS = [...SKILLS.map(slug), ...SKILL_DOMAINS.map((d) => slug(d.title)), ...PROJECT_SLUGS, 'charles-lantigua-jorge'];
const JOB_NAMES = jobs.map((job) => jobFile(job).replace(/^\d*-|\.log$/g, ''));
const findProject = (name: string) => projects.find((p) => slug(p.title).startsWith(slug(name.replace(/^.*\//, '').replace(/\.md$/, ''))));

/** Completes a path: the entries of the directory typed so far. */
function completePath(shell: Place, word: string): string[] {
  const cut = word.lastIndexOf('/') + 1;
  const base = word.slice(0, cut);
  const found = lookUp(resolvePath(shell.cwd, base || '.'), shell.root);
  if ('error' in found || found.node.kind !== 'dir') return [];
  const typed = word.slice(cut);
  return Object.entries(found.node.entries)
    .filter(([name]) => name.startsWith(typed) && (typed.startsWith('.') || !name.startsWith('.')))
    .map(([name, node]) => base + name + (node.kind === 'dir' ? '/' : ''));
}

/** The 3D system is not there on phones, or without motion or WebGL. */
const has3D = () => document.querySelector('.skills-host') !== null;
const NO_3D: Line = [seg('That needs the 3D system: a wider screen, with motion allowed.', 'dim')];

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

/** Input for a filter: what was piped in, or the files named. */
function textOf(args: string[], shell: Shell, stdin: string[] | null): { lines: string[] } | { error: Line } {
  if (args.length === 0) return stdin ? { lines: stdin } : { error: fail('nothing to read: name a file, or pipe something in') };
  const lines: string[] = [];
  for (const arg of args) {
    const found = lookUp(resolvePath(shell.cwd, arg), shell.root);
    if ('error' in found) return { error: fail(`${arg}: ${found.error === 'denied' ? 'Permission denied' : 'No such file or directory'}`) };
    if (found.node.kind === 'dir') return { error: fail(`${arg}: Is a directory`) };
    lines.push(...found.node.lines().map(lineText));
  }
  return { lines };
}

const rot13 = (text: string) =>
  text.replace(/[a-z]/gi, (c) => String.fromCharCode(c.charCodeAt(0) + (c.toLowerCase() < 'n' ? 13 : -13)));

async function decrypt(data: string, passphrase: string): Promise<string> {
  const bytes = Uint8Array.from(atob(data.replace(/\s/g, '')), (c) => c.charCodeAt(0));
  const base = await crypto.subtle.importKey('raw', new TextEncoder().encode(passphrase), 'PBKDF2', false, ['deriveKey']);
  const key = await crypto.subtle.deriveKey(
    { name: 'PBKDF2', hash: 'SHA-256', salt: bytes.slice(0, 16), iterations: VAULT_ITERATIONS },
    base,
    { name: 'AES-GCM', length: 256 },
    false,
    ['decrypt'],
  );
  const text = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: bytes.slice(16, 28) }, key, bytes.slice(28));
  return new TextDecoder().decode(text);
}

const LOGO = [
  '   __  _____ __       __ __ ',
  '  / / / ___// /      / / \\ \\',
  ' / / / /   / /      / /   \\ \\',
  ' \\ \\/ /___/ /___   / /    / /',
  '  \\_\\____/_____/  /_/    /_/ ',
];

export const COMMANDS: Record<string, Command> = {
  help: {
    usage: 'help [command]',
    about: 'this list, or how one command works',
    complete: (_, word) => Object.keys(COMMANDS).filter((name) => name.startsWith(word)),
    run: ([name], { emit }) => {
      if (name) {
        const command = COMMANDS[name];
        if (!command) return emit(fail(`help: no command called ${name}`));
        return emit([seg(command.usage, 'accent')], command.about);
      }
      for (const [title, names] of HELP) {
        emit([seg(title, 'dim')]);
        for (const n of names) emit([seg('  '), seg(COMMANDS[n].usage, 'accent', { run: n }), seg(' '.repeat(Math.max(2, 28 - COMMANDS[n].usage.length))), seg(COMMANDS[n].about)]);
      }
      emit('', [seg('Pipes work: ', 'dim'), seg('cat about.txt | grep security', 'accent', { run: 'cat ~/about.txt | grep security' }), seg('. Tab completes, arrows recall.', 'dim')]);
    },
  },
  ls: {
    usage: 'ls [-a] [path]',
    about: 'list a directory',
    complete: completePath,
    run: (args, { shell, emit, tty }) => {
      const all = args.some((a) => /^-\w*a/.test(a));
      const path = args.find((a) => !a.startsWith('-')) ?? '.';
      const found = lookUp(resolvePath(shell.cwd, path), shell.root);
      if ('error' in found) return emit(fail(`ls: ${path}: ${found.error === 'denied' ? 'Permission denied' : 'No such file or directory'}`));
      if (found.node.kind === 'file') return emit(path);
      const names = Object.entries(found.node.entries).filter(([name]) => all || !name.startsWith('.'));
      const hidden = Object.keys(found.node.entries).length - names.length;
      // In columns for a person, one per line for a pipe.
      const width = Math.max(...names.map(([name]) => name.length), 0) + 4;
      const across = tty ? Math.max(1, Math.floor((window.innerWidth < 768 ? 40 : 84) / width)) : 1;
      for (let i = 0; i < names.length; i += across) {
        emit(
          names.slice(i, i + across).flatMap(([name, node], k, row) => {
            const full = shortPath(`${found.path === '/' ? '' : found.path}/${name}`);
            const shown = node.kind === 'dir' ? `${name}/` : name;
            const item = node.kind === 'dir' ? seg(shown, 'accent', { run: `cd ${full} && ls` }) : seg(shown, undefined, { run: `cat ${full}` });
            return k < row.length - 1 ? [item, seg(' '.repeat(width - shown.length))] : [item];
          }),
        );
      }
      if (hidden > 0) emit([seg(`(${hidden} hidden, ls -a shows it)`, 'dim', { run: `ls -a ${shortPath(found.path)}` })]);
    },
  },
  cd: {
    usage: 'cd [path]',
    about: 'move to a directory',
    complete: (shell, word) => completePath(shell, word).filter((p) => p.endsWith('/')),
    run: ([path = '~'], { shell, emit }) => {
      const found = lookUp(resolvePath(shell.cwd, path), shell.root);
      if ('error' in found) return emit(fail(`cd: ${path}: ${found.error === 'denied' ? 'Permission denied' : 'No such file or directory'}`));
      if (found.node.kind === 'file') return emit(fail(`cd: ${path}: Not a directory`));
      shell.setCwd(found.path);
    },
  },
  pwd: { usage: 'pwd', about: 'where am I', hidden: true, run: (_, { shell, emit }) => emit(shell.cwd) },
  cat: {
    usage: 'cat <file>',
    about: 'read a file',
    complete: completePath,
    run: (args, { shell, emit, stdin }) => {
      if (args.length === 0) return stdin ? emit(...stdin) : emit(fail('cat: which file?'));
      for (const arg of args) {
        const found = lookUp(resolvePath(shell.cwd, arg), shell.root);
        if ('error' in found) emit(fail(`cat: ${arg}: ${found.error === 'denied' ? 'Permission denied' : 'No such file or directory'}`));
        else if (found.node.kind === 'dir') emit(fail(`cat: ${arg}: Is a directory`));
        else emit(...found.node.lines());
      }
    },
  },
  tree: {
    usage: 'tree [path]',
    about: 'everything below a directory',
    complete: completePath,
    run: ([path = '.'], { shell, emit }) => {
      const found = lookUp(resolvePath(shell.cwd, path), shell.root);
      if ('error' in found) return emit(fail(`tree: ${path}: No such file or directory`));
      emit([seg(shortPath(found.path), 'accent')]);
      const walk = (node: FsNode, pad: string) => {
        if (node.kind !== 'dir') return;
        const names = Object.entries(node.entries).filter(([name]) => !name.startsWith('.'));
        names.forEach(([name, child], i) => {
          const last = i === names.length - 1;
          emit([seg(`${pad}${last ? '└── ' : '├── '}`, 'dim'), seg(name, child.kind === 'dir' ? 'accent' : undefined)]);
          if (!(child.kind === 'dir' && child.locked && !shell.root)) walk(child, `${pad}${last ? '    ' : '│   '}`);
        });
      };
      walk(found.node, '');
    },
  },
  grep: {
    usage: 'grep <text> [file]',
    about: 'keep the lines that contain a text; without a file, searches everything',
    run: (args, { shell, emit, stdin }) => {
      const words = args.filter((a) => !a.startsWith('-'));
      const want = words[0]?.toLowerCase();
      if (!want) return emit(fail('grep: what for?'));
      const mark = (text: string, before: Seg[] = []) => {
        const at = text.toLowerCase().indexOf(want);
        if (at < 0) return false;
        emit([...before, seg(text.slice(0, at)), seg(text.slice(at, at + want.length), 'accent'), seg(text.slice(at + want.length))]);
        return true;
      };
      if (stdin || words.length > 1) {
        const source = textOf(words.slice(1), shell, stdin);
        if ('error' in source) return emit(source.error);
        source.lines.forEach((line) => mark(line));
        return;
      }
      // The whole home directory, file names included.
      let hits = 0;
      const walk = (node: DirNode, path: string) => {
        for (const [name, child] of Object.entries(node.entries)) {
          const full = `${path}/${name}`;
          if (name.startsWith('.')) continue;
          if (child.kind === 'dir') walk(child, full);
          else for (const line of child.lines()) if (mark(lineText(line), [seg(`${full}: `, 'dim', { run: `cat ${full}` })])) hits++;
        }
      };
      const home = lookUp(HOME_PATH, false);
      if (!('error' in home) && home.node.kind === 'dir') walk(home.node, '~');
      if (hits === 0) emit([seg(`nothing here says "${words[0]}"`, 'dim')]);
    },
  },
  head: {
    usage: 'head [-n 5] [file]',
    about: 'the first lines',
    hidden: true,
    run: (args, { shell, emit, stdin }) => {
      const n = Number(args.join(' ').match(/-n?\s*(\d+)/)?.[1] ?? 5);
      const source = textOf(args.filter((a) => !/^-|^\d+$/.test(a)), shell, stdin);
      if ('error' in source) return emit(source.error);
      emit(...source.lines.slice(0, n));
    },
  },
  sort: {
    usage: 'sort [file]',
    about: 'sort lines',
    hidden: true,
    run: (args, { shell, emit, stdin }) => {
      const source = textOf(args, shell, stdin);
      if ('error' in source) return emit(source.error);
      emit(...[...source.lines].sort((a, b) => a.localeCompare(b)));
    },
  },
  wc: {
    usage: 'wc [file]',
    about: 'count lines, words and characters',
    hidden: true,
    run: (args, { shell, emit, stdin }) => {
      const source = textOf(args.filter((a) => !a.startsWith('-')), shell, stdin);
      if ('error' in source) return emit(source.error);
      const text = source.lines.join('\n');
      emit(`${source.lines.length} lines  ${text.split(/\s+/).filter(Boolean).length} words  ${text.length} characters`);
    },
  },
  echo: { usage: 'echo <text>', about: 'say it back', hidden: true, run: (args, { emit }) => emit(args.join(' ')) },
  base64: {
    usage: 'base64 [-d] <text>',
    about: 'encode, or decode with -d',
    run: (args, { shell, emit, stdin }) => {
      const words = args.filter((a) => a !== '-d' && a !== '--decode');
      const text = stdin ? stdin.join('\n') : words.join(' ');
      if (!text) return emit(fail('base64: give it a text, or pipe one in'));
      void shell;
      try {
        if (words.length === args.length) return emit(btoa(String.fromCharCode(...new TextEncoder().encode(text))));
        const bytes = Uint8Array.from(atob(text.replace(/\s/g, '')), (c) => c.charCodeAt(0));
        emit(new TextDecoder('utf-8', { fatal: true }).decode(bytes));
      } catch {
        emit(fail('base64: that does not decode to text'));
      }
    },
  },
  rot13: {
    usage: 'rot13 <text>',
    about: 'turn every letter half way round the alphabet',
    run: (args, { emit, stdin }) => emit(...(stdin ?? [args.join(' ')]).map(rot13)),
  },
  decrypt: {
    usage: 'decrypt <file> <passphrase>',
    about: 'AES-256-GCM, for real',
    complete: completePath,
    run: async ([path, passphrase], { shell, emit }) => {
      if (!path || !passphrase) return emit(fail('usage: decrypt <file> <passphrase>'));
      const source = textOf([path], shell, null);
      if ('error' in source) return emit(source.error);
      if (source.lines.join('') !== VAULT) return emit(fail(`decrypt: ${path} is not encrypted`));
      try {
        emit([seg(await decrypt(VAULT, passphrase), 'accent')]);
      } catch {
        emit(fail('decrypt: authentication tag mismatch. Wrong passphrase.'));
      }
    },
  },
  curl: {
    usage: 'curl -I /',
    about: 'the headers this server really sends',
    run: async (args, { emit }) => {
      if (!args.includes('-I')) return emit(fail('curl: only -I here (headers). The page itself is already on your screen.'));
      const target = args.find((a) => !a.startsWith('-')) ?? '/';
      const url = new URL(target, window.location.origin);
      if (url.origin !== window.location.origin) return emit(fail('curl: this shell only talks to its own server'));
      const response = await fetch(url, { method: 'HEAD', cache: 'no-store' });
      emit([seg(`HTTP ${response.status}`, 'bright')]);
      response.headers.forEach((value, name) => emit([seg(`${name}: `, 'dim'), seg(value.length > 160 ? `${value.slice(0, 160)}…` : value)]));
    },
  },
  nmap: {
    usage: 'nmap',
    about: 'scan this portfolio',
    run: async (_, { emit }) => {
      emit([seg('Scanning portfolio (127.0.0.1), all 65535 ports', 'dim')]);
      await sleep(350);
      emit([seg('PORT      STATE  SERVICE         VERSION', 'bright')]);
      const rows: [string, string, string][] = [
        ['22/tcp', 'about', 'the short version of me'],
        ['25/tcp', 'contact', 'accepts mail'],
        ['80/tcp', 'projects', `${projects.length} shipped`],
        ['443/tcp', 'certifications', `${certifications.length} certificates`],
        ['1337/tcp', 'ctf', `${CHALLENGES.length} flags, ${foundFlags().length} found`],
        ['5000/tcp', 'experience', `${jobs.length} roles`],
        ['8080/tcp', 'skills', `${SKILLS.length} in orbit`],
      ];
      for (const [port, service, version] of rows) {
        await sleep(130);
        emit([seg(port.padEnd(10)), seg('open'.padEnd(7), 'accent'), seg(service, 'accent', { run: service }), seg(' '.repeat(16 - service.length)), seg(version, 'dim')]);
      }
      emit([seg(`${65535 - rows.length} closed ports. No vulnerabilities worth reporting.`, 'dim')]);
    },
  },
  open: {
    usage: 'open <project>',
    about: 'open a project',
    complete: (_, word) => PROJECT_SLUGS.filter((s) => s.startsWith(word)),
    run: ([name], { shell, emit }) => {
      const project = name && findProject(name);
      if (!project) return emit(fail(`open: no project called "${name ?? ''}"`), [seg('ls projects', 'accent', { run: 'ls ~/projects' })]);
      shell.close();
      shell.openProject(project.title);
    },
  },
  view: {
    usage: 'view <project>',
    about: 'decipher its screenshot, right here',
    complete: (_, word) => PROJECT_SLUGS.filter((s) => s.startsWith(word)),
    run: ([name], { shell, emit }) => {
      const project = name && findProject(name);
      if (!project) return emit(fail(`view: no project called "${name ?? ''}"`));
      if (!project.imagePaths?.length) return emit([seg(`${project.title} has no screenshot`, 'dim')]);
      shell.picture(project.imagePaths[0], project.title);
    },
  },
  fly: {
    usage: 'fly <skill>',
    about: 'fly the camera to a skill, a domain or a ship',
    complete: (_, word) => FLY_TARGETS.filter((s) => s.startsWith(word)),
    run: (args, { shell, emit }) => {
      const want = slug(args.join(' '));
      const target = want && (FLY_TARGETS.find((t) => t === want) ?? FLY_TARGETS.find((t) => t.startsWith(want)) ?? FLY_TARGETS.find((t) => t.includes(want)));
      if (!target) return emit(fail(`fly: nothing called "${args.join(' ')}" in this system`), [seg('ls ~/skills', 'accent', { run: 'ls ~/skills' })]);
      shell.yield();
      goToSection('skills');
      sendToSkills({ type: 'fly', to: target });
      emit([seg(`Course set for ${target}`, 'dim')]);
    },
  },
  pilot: {
    usage: 'pilot',
    about: 'take the controls of a ship in the skills system',
    run: (_, { shell, emit }) => {
      if (!has3D()) return emit(NO_3D);
      shell.close();
      goToSection('skills');
      sendToSkills({ type: 'pilot' });
    },
  },
  tour: {
    usage: 'tour',
    about: 'be shown round the skills system',
    run: (_, { shell, emit }) => {
      if (!has3D()) return emit(NO_3D);
      shell.yield();
      goToSection('skills');
      sendToSkills({ type: 'tour' });
    },
  },
  warp: {
    usage: 'warp <0 | 1 | 4 | 10>',
    about: 'how fast time runs up there',
    complete: (_, word) => ['0', '1', '4', '10'].filter((s) => s.startsWith(word)),
    run: ([value], { shell, emit }) => {
      const speed = Number(value);
      if (![0, 1, 4, 10].includes(speed) || value === undefined) return emit(fail('warp: 0, 1, 4 or 10'));
      if (!has3D()) return emit(NO_3D);
      shell.yield();
      goToSection('skills');
      sendToSkills({ type: 'warp', speed });
      emit([seg(speed === 0 ? 'Time stopped' : `Time runs ${speed}x`, 'dim')]);
    },
  },
  land: {
    usage: 'land <company>',
    about: 'stop the career flight at a job',
    complete: (_, word) => JOB_NAMES.filter((s) => s.startsWith(word)),
    run: ([name], { shell, emit }) => {
      const i = JOB_NAMES.findIndex((job) => name && job.includes(slug(name)));
      if (i < 0) return emit(fail(`land: no job called "${name ?? ''}"`), [seg('ls ~/experience', 'accent', { run: 'ls ~/experience' })]);
      shell.yield();
      if (document.querySelector('.flight-stage')) window.dispatchEvent(new CustomEvent(FLIGHT_JUMP, { detail: i }));
      else goToSection('experience');
      emit([seg(`Next stop: ${jobs[i].company}`, 'dim')]);
    },
  },
  nova: {
    usage: 'nova',
    about: 'blow up the star',
    run: (_, { shell, emit }) => {
      if (prefersReducedMotion()) return emit('nova: your system asks for reduced motion, so the star stays calm.');
      shell.yield();
      goToSection('home');
      requestNova();
    },
  },
  matrix: {
    usage: 'matrix',
    about: 'you know what it does',
    run: (_, { shell, emit }) => (prefersReducedMotion() ? emit('matrix: your system asks for reduced motion.') : shell.rain()),
  },
  sound: {
    usage: 'sound <on | off>',
    about: 'the page has a voice',
    complete: (_, word) => ['on', 'off'].filter((s) => s.startsWith(word)),
    run: ([value], { emit }) => {
      if (value !== 'on' && value !== 'off') return emit(fail('sound: on or off'));
      setSound(value === 'on');
      emit([seg(`Sound ${value}`, 'dim')]);
    },
  },
  ctf: {
    usage: 'ctf [reset]',
    about: 'five flags are hidden on this site',
    complete: (_, word) => ['reset'].filter((s) => s.startsWith(word)),
    run: ([what], { shell, emit }) => {
      if (what === 'reset') {
        resetFlags();
        shell.setRoot(false);
        return emit('All flags put back.');
      }
      const found = foundFlags();
      emit([seg(`${found.length} of ${CHALLENGES.length} flags found`, 'bright')], '');
      for (const c of CHALLENGES) {
        const has = found.includes(c.id);
        emit([seg(has ? '[x] ' : '[ ] ', has ? 'accent' : 'dim'), seg(c.title, has ? 'accent' : 'bright')], [seg(`    ${c.hint}`, 'dim')]);
      }
      emit('', [seg('Hand one in with ', 'dim'), seg('flag CL{...}', 'accent')]);
      if (found.length === CHALLENGES.length) emit([seg('All of them. Now try ', 'dim'), seg('sudo su', 'accent', { run: 'sudo su' })]);
    },
  },
  flag: {
    usage: 'flag CL{...}',
    about: 'hand in a flag',
    run: async ([text], { emit }) => {
      if (!text) return emit(fail('flag: which one? They look like CL{...}'));
      const { result, challenge } = await submitFlag(text);
      if (result === 'wrong') return emit(fail('Not a flag. Close does not count in this line of work.'));
      if (result === 'known') return emit([seg(`You already had ${challenge!.title}.`, 'dim')]);
      const left = CHALLENGES.length - foundFlags().length;
      emit([seg(`Flag captured: ${challenge!.title}`, 'accent')], left ? `${left} to go.` : [seg('That was the last one. You have earned ', undefined), seg('sudo su', 'accent', { run: 'sudo su' })]);
    },
  },
  sudo: {
    usage: 'sudo su',
    about: 'become root',
    hidden: true,
    run: (args, { shell, emit }) => {
      if (foundFlags().length < CHALLENGES.length) {
        return emit(fail('visitor is not in the sudoers file. This incident will be reported.'), [seg('(', 'dim'), seg('ctf', 'accent', { run: 'ctf' }), seg(' says how to get in)', 'dim')]);
      }
      if (args[0] !== 'su') return emit([seg('usage: sudo su', 'dim')]);
      shell.setRoot(true);
      shell.setCwd('/root');
      emit([seg('# ', 'accent'), seg('You are root. ', 'bright'), seg('cat letter.txt', 'accent', { run: 'cat /root/letter.txt' })]);
    },
  },
  neofetch: {
    usage: 'neofetch',
    about: 'the short version, with a logo',
    run: (_, { emit }) => {
      const facts: [string, string][] = [
        ['', 'charles@portfolio'],
        ['role', 'Cybersecurity Consultant'],
        ['at', 'HeadMind Partners, Paris'],
        ['school', 'ECE Paris'],
        ['certs', certifications.map((c) => c.issuer).join(', ')],
        ['speaks', 'French, Spanish, English'],
        ['skills', `${SKILLS.length} in ${SKILL_DOMAINS.length} domains`],
        ['projects', `${projects.length} here, more on GitHub`],
        ['you', `${window.screen.width}x${window.screen.height}, ${Intl.DateTimeFormat().resolvedOptions().timeZone}`],
      ];
      facts.forEach(([key, value], i) =>
        emit([seg((LOGO[i - 1] ?? '').padEnd(34), 'accent'), seg(key.padEnd(key ? 10 : 0), 'dim'), seg(value, key ? undefined : 'bright')]),
      );
    },
  },
  whoami: {
    usage: 'whoami',
    about: 'who you are, and who I am',
    run: (_, { shell, emit }) => emit(shell.root ? 'root' : 'visitor', [seg('(and this is ', 'dim'), seg('Charles Lantigua Jorge', 'accent', { run: 'cat ~/about.txt' }), seg('\'s machine)', 'dim')]),
  },
  cv: {
    usage: 'cv',
    about: 'download my CV',
    run: (_, { emit }) => {
      visit('/cv.pdf');
      emit([seg('Downloading cv.pdf', 'dim')]);
    },
  },
  date: {
    usage: 'date',
    about: 'the time in Paris',
    hidden: true,
    run: (_, { emit }) => emit(`${new Date().toLocaleString('en-GB', { timeZone: 'Europe/Paris', dateStyle: 'full', timeStyle: 'medium' })} (Paris)`),
  },
  uptime: {
    usage: 'uptime',
    about: 'how long you have been here',
    hidden: true,
    run: (_, { emit }) => {
      const s = Math.round(performance.now() / 1000);
      emit(`up ${s >= 60 ? `${Math.floor(s / 60)} min ` : ''}${s % 60} s, 1 visitor`);
    },
  },
  history: {
    usage: 'history',
    about: 'what you typed',
    hidden: true,
    run: (_, { shell, emit }) => emit(...shell.history.map((line, i): Line => [seg(`${String(i + 1).padStart(3)}  `, 'dim'), seg(line, undefined, { run: line })])),
  },
  clear: { usage: 'clear', about: 'an empty screen', run: (_, { shell }) => shell.clear() },
  exit: {
    usage: 'exit',
    about: 'leave (or stop being root)',
    run: (_, { shell }) => {
      if (shell.root) {
        shell.setRoot(false);
        shell.setCwd(HOME_PATH);
      } else shell.close();
    },
  },
};

for (const link of socialLinks) {
  COMMANDS[link.label.toLowerCase()] = {
    usage: link.label.toLowerCase(),
    about: link.label === 'Email' ? 'write to me' : `my ${link.label}`,
    run: (_, { emit }) => {
      visit(link.href);
      emit([seg(`Opening ${link.href.replace(/^mailto:|^https:\/\/(www\.)?/, '')}`, 'dim')]);
    },
  };
}
for (const id of SECTIONS) {
  COMMANDS[id] = {
    usage: id,
    about: `go to ${id === 'home' ? 'the top' : id}`,
    hidden: true,
    run: (_, { shell }) => {
      shell.yield();
      goToSection(id);
    },
  };
}
const ALIASES: Record<string, string> = { man: 'help', dir: 'ls', less: 'cat', more: 'cat', certs: 'certifications', quit: 'exit', logout: 'exit', reset: 'clear', id: 'whoami', submit: 'flag', su: 'sudo' };

const HELP: [string, string[]][] = [
  ['look around', ['ls', 'cd', 'cat', 'tree', 'grep']],
  ['move the site', ['fly', 'pilot', 'tour', 'warp', 'land', 'open', 'view', 'nova']],
  ['about me', ['neofetch', 'nmap', 'cv', 'email', 'linkedin', 'github']],
  ['capture the flag', ['ctf', 'flag', 'curl', 'base64', 'rot13', 'decrypt']],
  ['the console', ['sound', 'matrix', 'clear', 'exit']],
];

/** Splits a command line into words; quotes keep spaces together. */
const words = (text: string) => Array.from(text.matchAll(/"([^"]*)"|'([^']*)'|(\S+)/g), (m) => m[1] ?? m[2] ?? m[3]);

/** Runs one line: `a | b && c`. Output goes to `emit` as it is produced. */
export async function runLine(input: string, shell: Shell, emit: Emit): Promise<void> {
  for (const part of input.split('&&')) {
    const stages = part.split('|').map((stage) => words(stage.trim()));
    let stdin: string[] | null = null;
    for (let i = 0; i < stages.length; i++) {
      const [typed, ...args] = stages[i];
      if (!typed) return emit(fail('syntax error near |'));
      const name = typed.toLowerCase().replace(/^\.?\//, '');
      const command = COMMANDS[ALIASES[name] ?? name];
      if (!command) {
        const near = Object.keys(COMMANDS).find((c) => c.startsWith(name.slice(0, 3)));
        return emit([seg(`${typed}: command not found. `, 'warn'), ...(near ? [seg('Did you mean ', 'dim'), seg(near, 'accent', { run: near }), seg('?', 'dim')] : [seg('help', 'accent', { run: 'help' })])]);
      }
      const last = i === stages.length - 1;
      const piped: string[] = [];
      await command.run(args, { shell, stdin, tty: last, emit: last ? emit : (...lines) => piped.push(...lines.map(lineText)) });
      stdin = piped;
    }
  }
}

/** Everything the current line could become. */
export function completions(line: string, shell: Place): string[] {
  const cut = Math.max(line.lastIndexOf('|'), line.lastIndexOf('&')) + 1;
  const before = line.slice(0, cut);
  const rest = line.slice(cut).replace(/^\s+/, '');
  const pad = line.slice(cut).length - rest.length;
  const head = before + ' '.repeat(pad);
  const parts = rest.split(' ');
  if (parts.length === 1) {
    return [...Object.keys(COMMANDS), ...Object.keys(ALIASES)]
      .filter((name) => name.startsWith(parts[0].toLowerCase()) && !(parts[0] === '' && COMMANDS[name]?.hidden))
      .map((name) => head + name);
  }
  const command = COMMANDS[ALIASES[parts[0]] ?? parts[0]];
  const word = parts[parts.length - 1];
  const kept = parts.slice(0, -1).join(' ');
  return (command?.complete?.(shell, word) ?? []).map((option) => `${head}${kept} ${option}`);
}

export { FS };
