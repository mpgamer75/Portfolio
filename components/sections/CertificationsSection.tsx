import { ArrowUpRight, Github, GraduationCap, Terminal } from 'lucide-react';
import Medal from '@/components/ui/Medal';
import SectionHeading from '@/components/ui/SectionHeading';
import { Reveal, RevealItem } from '@/components/ui/Reveal';
import { certifications } from './certificationsData';

const PROFILES = [
  { Icon: Terminal, label: 'Hack The Box', note: 'preparing for the CPTS', href: 'https://www.hackthebox.com' },
  { Icon: Terminal, label: 'TryHackMe', note: 'ongoing labs', href: 'https://tryhackme.com' },
  { Icon: Github, label: 'GitHub', note: '20 public repos', href: 'https://github.com/mpgamer75' },
  { Icon: GraduationCap, label: 'ECE Paris', note: 'Cybersecurity Engineering graduate' },
];

/** The certifications as medals across the page, then where the practice goes on. */
export default function CertificationsSection() {
  return (
    <section id="certifications" className="relative py-20 md:py-28">
      <div className="shell">
        <SectionHeading text="Certifications" effect="rise" align="left" size="xl" className="mb-10 md:mb-16" />

        <Reveal stagger>
          <ul className="grid gap-y-14 md:grid-cols-3 md:gap-y-0 md:divide-x md:divide-white/10">
            {certifications.map(({ id, name, subtitle, issuer, issued, verifyUrl, badge }) => (
              <li key={id} className="md:px-[clamp(1.25rem,2.6vw,4rem)] md:first:pl-0 md:last:pr-0">
                <RevealItem className="flex h-full flex-col items-start gap-8 max-md:flex-row max-md:items-center max-md:gap-6">
                  <Medal src={badge} />
                  <div className="flex min-w-0 flex-1 flex-col">
                    <h3 className="font-display text-xl font-bold leading-tight text-white md:text-[clamp(1.3rem,1.9vw,2.4rem)]">
                      {name}
                    </h3>
                    {subtitle && (
                      <p className="mt-2 text-sm leading-relaxed text-cyber-secondary md:text-base 2xl:text-lg">{subtitle}</p>
                    )}
                    <p className="mt-2 font-mono text-xs text-cyber-accent md:text-sm">
                      {issuer}
                      {issued && ` · ${issued}`}
                    </p>
                    {verifyUrl && (
                      <a
                        href={verifyUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        aria-label={`Verify ${name} on Credly (opens in a new tab)`}
                        className="group mt-2 inline-flex min-h-[44px] items-center gap-1.5 self-start font-mono text-sm text-cyber-brand underline decoration-cyber-brand/40 underline-offset-4 hover:decoration-cyber-brand md:mt-auto md:pt-4"
                      >
                        Verify on Credly
                        <ArrowUpRight
                          size={15}
                          aria-hidden="true"
                          className="transition-transform group-hover:-translate-y-0.5 group-hover:translate-x-0.5"
                        />
                      </a>
                    )}
                  </div>
                </RevealItem>
              </li>
            ))}
          </ul>
        </Reveal>

        <Reveal className="mt-16 md:mt-24">
          <ul className="grid border-y border-white/10 sm:grid-cols-2 xl:grid-cols-4">
            {PROFILES.map(({ Icon, label, note, href }) => {
              const inner = (
                <>
                  <Icon size={20} className="flex-shrink-0 text-cyber-brand" aria-hidden="true" />
                  <span className="min-w-0">
                    <span className="block text-base text-white">{label}</span>
                    <span className="block text-xs text-cyber-accent">{note}</span>
                  </span>
                  {href && (
                    <ArrowUpRight size={16} aria-hidden="true" className="ml-auto flex-shrink-0 text-cyber-accent transition-colors group-hover:text-cyber-brand" />
                  )}
                </>
              );
              const row = 'group flex min-h-[76px] items-center gap-4 py-3 pr-5 font-mono';
              return (
                <li key={label}>
                  {href ? (
                    <a href={href} target="_blank" rel="noopener noreferrer" className={row}>
                      {inner}
                    </a>
                  ) : (
                    <div className={row}>{inner}</div>
                  )}
                </li>
              );
            })}
          </ul>
        </Reveal>
      </div>
    </section>
  );
}
