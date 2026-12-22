'use client';

import { MapPin, Briefcase, GraduationCap } from 'lucide-react';
import Image from 'next/image';
import CountUp from '@/components/ui/CountUp';
import { Reveal } from '@/components/ui/Reveal';
import HoloCard from '@/components/ui/HoloCard';
import ScrollLitText from '@/components/ui/ScrollLitText';
import SectionHeading from '@/components/ui/SectionHeading';
import { BLUR_DATA_URL } from '@/lib/images';

export default function AboutSection() {
  return (
    <section id="about" className="relative py-16 sm:py-24 md:py-32">
      <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8">
        <div>
          <div className="grid md:grid-cols-[minmax(0,5fr)_minmax(0,6fr)] gap-10 md:gap-14 lg:gap-20 items-center">
            <Reveal className="order-2 md:order-1">
              <HoloCard className="mx-auto aspect-[4/5] w-full max-w-sm sm:max-w-md">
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
                  sizes="(max-width: 768px) 90vw, 45vw"
                />
              </HoloCard>
            </Reveal>

            {/* Content */}
            <div className="space-y-4 sm:space-y-6 order-1 md:order-2">
              <SectionHeading text="About Me" align="left" speed={45} className="mb-6 sm:mb-8" />
              <ScrollLitText
                className="text-xl sm:text-2xl lg:text-[1.75rem] text-white leading-snug font-medium"
                parts={[
                  { text: 'Cybersecurity consultant at HeadMind Partners in Paris and Computer Science & Cybersecurity Engineering graduate of ECE Paris — I specialize in' },
                  { text: 'offensive security,', accent: true },
                  { text: 'tool development', accent: true },
                  { text: 'and' },
                  { text: 'threat analysis.', accent: true },
                ]}
              />
              <Reveal>
              <p className="text-sm sm:text-base text-cyber-accent leading-relaxed">
                Hands-on across SOC, pentesting and secure application development, I
                constantly push to deepen my technical skills.
              </p>

              <div className="space-y-3 sm:space-y-4 pt-4 sm:pt-6">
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

              {/* Facts — a terminal-style readout instead of the stat-card trio.
                  The two numeric lines link to their sections. */}
              <ul className="pt-6 sm:pt-8 grid gap-x-8 gap-y-1 xl:grid-cols-2 font-mono text-sm sm:text-base">
                <li>
                  <a
                    href="#projects"
                    className="group inline-flex min-h-[44px] items-baseline gap-2.5 rounded-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyber-brand focus-visible:ring-offset-2 focus-visible:ring-offset-cyber-darker"
                    aria-label="20 public repos on GitHub — jump to my highlighted projects"
                  >
                    <span aria-hidden="true" className="text-cyber-brand">&gt;</span>
                    <span className="text-2xl sm:text-3xl font-bold text-cyber-primary tabular-nums">
                      <CountUp value={20} />
                    </span>
                    <span className="text-cyber-accent transition-colors group-hover:text-cyber-primary">
                      public repos on GitHub <span aria-hidden="true">→</span>
                    </span>
                  </a>
                </li>
                <li>
                  <a
                    href="#experience"
                    className="group inline-flex min-h-[44px] items-baseline gap-2.5 rounded-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyber-brand focus-visible:ring-offset-2 focus-visible:ring-offset-cyber-darker"
                    aria-label="3 internships — jump to my experience"
                  >
                    <span aria-hidden="true" className="text-cyber-brand">&gt;</span>
                    <span className="text-2xl sm:text-3xl font-bold text-cyber-primary tabular-nums">
                      <CountUp value={3} />
                    </span>
                    <span className="text-cyber-accent transition-colors group-hover:text-cyber-primary">
                      internships <span aria-hidden="true">→</span>
                    </span>
                  </a>
                </li>
                <li>
                  <a
                    href="#skills"
                    className="group inline-flex min-h-[44px] items-baseline gap-2.5 rounded-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyber-brand focus-visible:ring-offset-2 focus-visible:ring-offset-cyber-darker"
                    aria-label="3 certifications — jump to my skills and certifications"
                  >
                    <span aria-hidden="true" className="text-cyber-brand">&gt;</span>
                    <span className="text-2xl sm:text-3xl font-bold text-cyber-primary tabular-nums">
                      <CountUp value={3} />
                    </span>
                    <span className="text-cyber-accent transition-colors group-hover:text-cyber-primary">
                      certifications <span aria-hidden="true">→</span>
                    </span>
                  </a>
                </li>
                <li className="inline-flex min-h-[44px] items-baseline gap-2.5">
                  <span aria-hidden="true" className="text-cyber-brand">&gt;</span>
                  <span className="text-2xl sm:text-3xl font-bold text-cyber-primary tabular-nums">
                    <CountUp value={3} />
                  </span>
                  <span className="text-cyber-accent">
                    languages <span className="text-cyber-secondary">· French, Spanish, English</span>
                  </span>
                </li>
              </ul>
              </Reveal>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
