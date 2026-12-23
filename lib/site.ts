/**
 * How the console reaches the rest of the page. Each part of the page listens
 * for its own event; a command sent before that part has loaded (the skills
 * scene is fetched lazily) waits here until it asks.
 */

export type SkillsCommand =
  | { type: 'fly'; to: string }
  | { type: 'pilot' }
  | { type: 'tour' }
  | { type: 'warp'; speed: number };

export const SKILLS_COMMAND = 'skills:command';
let waiting: SkillsCommand | null = null;

export function sendToSkills(command: SkillsCommand): void {
  waiting = command;
  window.dispatchEvent(new Event(SKILLS_COMMAND));
}

/** The skills scene takes the command that is waiting for it, if any. */
export function takeSkillsCommand(): SkillsCommand | null {
  const command = waiting;
  waiting = null;
  return command;
}

/** Asks the career flight to stop at a job; `detail` is its index. */
export const FLIGHT_JUMP = 'flight:jump';

/** Fired to open the console; `detail` may carry a command to run. */
export const CONSOLE_OPEN = 'console:open';
export const openConsole = (command?: string) =>
  window.dispatchEvent(new CustomEvent(CONSOLE_OPEN, { detail: command }));

/** Fired to open a project's sheet by title. */
export const PROJECT_OPEN = 'project:open';

export const prefersReducedMotion = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;

/** Scrolls to a section and puts it in the address bar. */
export function goToSection(id: string): void {
  const el = document.getElementById(id);
  if (!el) return;
  el.scrollIntoView({ behavior: prefersReducedMotion() ? 'instant' : 'smooth' });
  history.replaceState(null, '', `#${id}`);
}
