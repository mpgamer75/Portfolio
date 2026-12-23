'use client';

import { MapPin, Briefcase, GraduationCap } from 'lucide-react';
import Image from 'next/image';
import CountUp from '@/components/ui/CountUp';
import { Reveal } from '@/components/ui/Reveal';
import HoloCard from '@/components/ui/HoloCard';
import ScrollLitText from '@/components/ui/ScrollLitText';
import SectionHeading from '@/components/ui/SectionHeading';
import { BLUR_DATA_URL } from '@/lib/images';
import { certifications } from './certificationsData';

const FACTS = [
  { value: 20, label: 'public repos on GitHub', href: '#projects' },
  { value: 3, label: 'internships', href: '#experience' },
  { value: certifications.length, label: 'certifications', href: '#certifications' },
  { value: 3, label: 'languages', note: 'French, Spanish, English' },
];

export default function AboutSection() {
  return (
    <section id="about" className="relative py-20 md:py-32">
      <div className="shell">
          <div className="grid items-center gap-10 md:grid-cols-[minmax(0,4fr)_minmax(0,7fr)] md:gap-[5vw]">
            <Reveal className="order-2 md:order-1">
              <HoloCard className="mx-auto aspect-[4/5] w-full max-w-sm md:max-h-[82vh] md:max-w-none">
                <Image
                  src="/images/hero/photo_hero.jpg"
                  alt="Charles Lantigua Jorge"
                  fill
                  className="object-cover"
                  // Below the fold on every viewport: let it lazy-load.
                  loading="lazy"
                  quality={75}
                  placeholder="blur"
                  blurDataURL={BLUR_DATA_URL}
                  sizes="(max-width: 768px) 90vw, 36vw"
                />
              </HoloCard>
            </Reveal>

            {/* Content */}
            <div className="space-y-4 sm:space-y-6 order-1 md:order-2">
              <SectionHeading text="About Me" align="left" size="xl" speed={45} className="mb-6 md:mb-10" />
              <ScrollLitText
                className="text-xl sm:text-2xl md:text-[length:clamp(1.4rem,2.35vw,3.4rem)] text-white leading-[1.3] sm:leading-[1.3] md:leading-[1.26] font-medium"
                parts={[
                  { text: 'Cybersecurity consultant at HeadMind Partners in Paris and Computer Science & Cybersecurity Engineering graduate of ECE Paris — I specialize in' },
                  { text: 'offensive security,', accent: true },
                  { text: 'tool development', accent: true },
                  { text: 'and' },
                  { text: 'threat analysis.', accent: true },
                ]}
              />
              <Reveal>
              <p className="max-w-[60ch] text-sm sm:text-base 2xl:text-xl leading-relaxed text-cyber-accent sm:leading-relaxed 2xl:leading-relaxed">
                Hands-on across SOC, pentesting and secure application development, I
                constantly push to deepen my technical skills.
              </p>

              <div className="flex flex-col gap-3 pt-4 sm:pt-6 xl:flex-row xl:flex-wrap xl:gap-x-10">
                <div className="flex items-center space-x-3 text-white">
                  <MapPin className="text-cyber-primary flex-shrink-0" size={20} />
                  <span className="font-medium text-sm sm:text-base">Paris, France</span>
                </div>

                <div className="flex items-center space-x-3 text-white">
                  <Briefcase className="text-cyber-primary flex-shrink-0" size={20} />
                  <span className="font-medium text-sm sm:text-base">
                    Cybersecurity Consultant · HeadMind Partners
                  </span>
                </div>

                <div className="flex items-center space-x-3 text-white">
                  <GraduationCap className="text-cyber-primary flex-shrink-0" size={20} />
                  <span className="font-medium text-sm sm:text-base">
                    ECE Paris graduate · Cybersecurity Engineering
                  </span>
                </div>
              </div>

              </Reveal>
            </div>
          </div>

          {/* Facts, across the page. The first three lead to their sections. */}
          <Reveal className="mt-14 md:mt-24">
            <ul className="grid grid-cols-2 border-t border-white/10 lg:grid-cols-4">
              {FACTS.map(({ value, label, note, href }) => {
                const inner = (
                  <>
                    <span className="block font-display text-[length:clamp(3rem,7vw,8.5rem)] font-bold leading-none tabular-nums text-white transition-colors group-hover:text-cyber-brand">
                      <CountUp value={value} />
                    </span>
                    <span className="mt-3 block font-mono text-sm text-cyber-secondary md:text-base">
                      {label} {href && <span aria-hidden="true" className="text-cyber-brand">→</span>}
                    </span>
                    {note && <span className="mt-1 block font-mono text-xs text-cyber-accent md:text-sm">{note}</span>}
                  </>
                );
                return (
                  <li key={label} className="border-b border-white/10 lg:border-b-0">
                    {href ? (
                      <a href={href} className="group block h-full py-6 pr-4 md:py-9">
                        {inner}
                      </a>
                    ) : (
                      <div className="h-full py-6 pr-4 md:py-9">{inner}</div>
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
