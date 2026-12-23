'use client';

import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { ArrowUp, Flag, Terminal, Volume2, VolumeX } from 'lucide-react';
import { CHALLENGES, useFlags } from '@/lib/flags';
import { navItems } from '@/lib/links';
import { goToSection, openConsole } from '@/lib/site';
import { setSound, useSound } from '@/lib/sound';

const clock = () => new Date().toLocaleTimeString('en-GB', { timeZone: 'Europe/Paris', hour: '2-digit', minute: '2-digit' });
const everySecond = (callback: () => void) => {
  const timer = window.setInterval(callback, 1000);
  return () => window.clearInterval(timer);
};

const ITEM = 'inline-flex h-full items-center gap-2 px-3 transition-colors hover:bg-white/10 hover:text-white';

/**
 * A terminal's status line along the bottom of the window (not on phones):
 * where the visitor is on the page as a path, which opens the console, and the
 * few things that are true everywhere. The console docks on top of it.
 */
export default function StatusBar() {
  const time = useSyncExternalStore(everySecond, clock, () => '');
  const flags = useFlags();
  const sound = useSound();
  const [section, setSection] = useState('home');
  const percentRef = useRef<HTMLSpanElement>(null);

  useEffect(() => {
    let raf = 0;
    const read = () => {
      raf = 0;
      const root = document.documentElement;
      const travel = root.scrollHeight - window.innerHeight;
      if (percentRef.current) percentRef.current.textContent = `${Math.round((travel > 0 ? window.scrollY / travel : 0) * 100)}%`;
      let current = 'home';
      for (const { href } of navItems) {
        const el = document.getElementById(href.slice(1));
        if (el && el.getBoundingClientRect().top < window.innerHeight * 0.38) current = href.slice(1);
      }
      setSection(current);
    };
    const onScroll = () => {
      if (!raf) raf = requestAnimationFrame(read);
    };
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener('scroll', onScroll);
    };
  }, []);

  return (
    <div role="group" aria-label="Status bar" className="status-bar">
      <button type="button" onClick={() => openConsole()} className={`${ITEM} bg-cyber-brand font-semibold !text-cyber-darker hover:!bg-cyber-brand2`} aria-label="Open the console (slash key)">
        <Terminal size={13} aria-hidden="true" />
        console
      </button>
      <span className="px-3 text-white">~/{section === 'home' ? '' : section}</span>
      <span className="hidden text-cyber-accent lg:inline">press / to type a command</span>

      <span className="ml-auto" />
      <button type="button" onClick={() => openConsole('ctf')} className={ITEM} aria-label={`Capture the flag: ${flags.length} of ${CHALLENGES.length} found`}>
        <Flag size={12} aria-hidden="true" className={flags.length ? 'text-cyber-brand' : undefined} />
        {flags.length}/{CHALLENGES.length} flags
      </button>
      <button type="button" onClick={() => setSound(!sound)} aria-pressed={sound} className={ITEM}>
        {sound ? <Volume2 size={13} aria-hidden="true" className="text-cyber-brand" /> : <VolumeX size={13} aria-hidden="true" />}
        sound {sound ? 'on' : 'off'}
      </button>
      <span className="px-3 tabular-nums">Paris {time}</span>
      <button type="button" onClick={() => goToSection('home')} className={`${ITEM} tabular-nums`} aria-label="Back to top">
        <span ref={percentRef} className="min-w-[2.6em] text-right">
          0%
        </span>
        <ArrowUp size={12} aria-hidden="true" />
      </button>
    </div>
  );
}
