'use client';

import { useEffect, useSyncExternalStore } from 'react';
import { MapPin, Calendar } from 'lucide-react';
import { Reveal } from '@/components/ui/Reveal';
import SectionHeading from '@/components/ui/SectionHeading';
import ExpandableList from '@/components/ui/ExpandableList';
import { TimelineNode, TimelineRail } from '@/components/ui/TimelineRail';
import TimeFlight from '@/components/ui/TimeFlight';
import SpotlightCard from '@/components/ui/SpotlightCard';
import { jobs, type Job } from './experienceData';

const currentJob = jobs.find((job) => job.current);
const pastJobs = jobs.filter((job) => !job.current);

const jobKey = (job: Job) => `${job.company}-${job.period}`;

function TypeChip({ type }: { type: Job['type'] }) {
  return (
    <span className="flex-shrink-0 rounded-md border border-cyber-primary/20 px-2 py-0.5 font-mono text-[11px] leading-5 text-cyber-accent">
      {type}
    </span>
  );
}

/** Full-width card for the role held today. Reads as complete with no highlights. */
function CurrentRoleCard({ job }: { job: Job }) {
  return (
    <SpotlightCard
      as="article"
      aria-labelledby="current-role-title"
      className="cyber-card rounded-lg"
      // .cyber-card's border colour is unlayered CSS, so a utility cannot tint
      // it; the emerald resting border and static glow are set inline.
      style={{
        borderColor: 'color-mix(in srgb, var(--accent) 50%, transparent)',
        boxShadow: 'var(--glow-primary)',
      }}
    >
      <div className="flex items-center justify-between gap-3 rounded-t-lg border-b border-cyber-brand/20 bg-cyber-brand/5 px-4 py-2.5 sm:px-6 md:px-8">
        <span className="font-mono text-xs text-cyber-brand">&gt; current_role</span>
        <span className="inline-flex items-center gap-2 rounded-full border border-cyber-brand/50 px-2.5 py-0.5 font-mono text-xs text-cyber-brand">
          <span aria-hidden="true" className="relative flex h-2 w-2">
            <span className="absolute inline-flex h-full w-full rounded-full bg-cyber-brand/60 animate-ping" />
            <span className="relative inline-flex h-2 w-2 rounded-full bg-cyber-brand" />
          </span>
          Now
        </span>
      </div>

      <div className="p-4 sm:p-6 md:p-8">
        <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
          <h3
            id="current-role-title"
            className="text-xl font-bold text-white break-words sm:text-2xl"
          >
            {job.title}
          </h3>
          <TypeChip type={job.type} />
        </div>
        <p className="mt-1 font-mono text-sm text-cyber-brand sm:text-base">{job.company}</p>

        <div className="mt-4 flex flex-col gap-2 text-sm text-cyber-accent sm:flex-row sm:flex-wrap sm:gap-x-6">
          <span className="inline-flex items-center gap-2">
            <MapPin size={14} className="flex-shrink-0 text-cyber-primary" aria-hidden="true" />
            <span className="break-words">{job.location}</span>
          </span>
          <span className="inline-flex items-center gap-2">
            <Calendar size={14} className="flex-shrink-0 text-cyber-primary" aria-hidden="true" />
            <span>{job.period}</span>
          </span>
        </div>

        {job.summary && (
          <p className="mt-4 max-w-3xl text-sm leading-relaxed text-cyber-secondary sm:text-[15px]">
            {job.summary}
          </p>
        )}

        {job.highlights.length > 0 && (
          <div className="mt-4">
            <ExpandableList items={job.highlights} label={`${job.title} at ${job.company}`} />
          </div>
        )}
      </div>
    </SpotlightCard>
  );
}

/** One stop of the flight: everything on the card, nothing folded. */
function FlightCard({ job }: { job: Job }) {
  return (
    <article className="cyber-card rounded-2xl p-8 shadow-[0_40px_120px_-30px_rgba(0,0,0,1)]">
      <div className="flex items-start justify-between gap-6">
        <div>
          <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
            <h3 className="text-2xl font-bold text-white">{job.title}</h3>
            <TypeChip type={job.type} />
          </div>
          <p className="mt-1 font-mono text-base text-cyber-brand">{job.company}</p>
        </div>
        <div className="flex-shrink-0 space-y-1 text-right font-mono text-xs leading-5 text-cyber-accent">
          <p>{job.period}</p>
          <p>{job.location}</p>
        </div>
      </div>
      {job.summary && <p className="mt-5 leading-relaxed text-cyber-secondary">{job.summary}</p>}
      {job.highlights.length > 0 && (
        <ul className="mt-5 space-y-2">
          {job.highlights.map((item) => (
            <li key={item} className="flex text-[15px] leading-relaxed text-cyber-secondary">
              <span aria-hidden="true" className="mr-2 text-cyber-brand2">
                ▹
              </span>
              {item}
            </li>
          ))}
        </ul>
      )}
    </article>
  );
}

const flightStops = jobs.map((job) => ({
  key: jobKey(job),
  label: job.company.replace('General Consulate of the Dominican Republic', 'DR Consulate').replace(' Platform', ''),
  year: job.current ? 'NOW' : (job.period.match(/\d{4}/)?.[0] ?? ''),
  content: <FlightCard job={job} />,
}));

// The flight needs room for a whole card, and motion.
const FLIGHT_QUERY =
  '(min-width: 1024px) and (min-height: 700px) and (prefers-reduced-motion: no-preference)';
const subscribeFlight = (callback: () => void) => {
  const mq = window.matchMedia(FLIGHT_QUERY);
  mq.addEventListener('change', callback);
  return () => mq.removeEventListener('change', callback);
};

export default function ExperienceSection() {
  const flight = useSyncExternalStore(
    subscribeFlight,
    () => window.matchMedia(FLIGHT_QUERY).matches,
    () => false,
  );

  // The flight is taller than the timeline in the server HTML, and the skills
  // scene settles later still, so a link straight to a later section would land
  // short: hold on to the target while the page finds its height, until the
  // visitor moves.
  useEffect(() => {
    const target = flight && window.location.hash.length > 1 && document.getElementById(window.location.hash.slice(1));
    if (!target) return;
    const ro = new ResizeObserver(() => target.scrollIntoView({ behavior: 'instant' }));
    ro.observe(document.body);
    const stop = () => ro.disconnect();
    const timer = window.setTimeout(stop, 4000);
    const inputs = ['wheel', 'touchstart', 'keydown', 'pointerdown'] as const;
    inputs.forEach((type) => window.addEventListener(type, stop, { once: true, passive: true }));
    return () => {
      stop();
      window.clearTimeout(timer);
      inputs.forEach((type) => window.removeEventListener(type, stop));
    };
  }, [flight]);

  if (flight) {
    return (
      <section id="experience" className="relative" style={{ scrollMarginTop: 0 }}>
        <TimeFlight
          heading={<SectionHeading text="Professional Experience" effect="flip" align="left" className="" />}
          stops={flightStops}
        />
      </section>
    );
  }

  return (
    <section id="experience" className="relative py-16 sm:py-24 md:py-28">
      <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8">
        <SectionHeading
          text="Professional Experience"
          effect="flip"
          align="left"
          className="mb-8 sm:mb-12 md:mb-16"
        />

        {currentJob && (
          <Reveal>
            <CurrentRoleCard job={currentJob} />
          </Reveal>
        )}

        {pastJobs.length > 0 && (
          <>
            {currentJob && (
              <div className="mb-6 mt-10 flex items-center gap-4 sm:mb-8 sm:mt-12">
                <span className="font-mono text-xs tracking-widest text-cyber-accent">
                  {'// previously'}
                </span>
                <span aria-hidden="true" className="h-px flex-1 bg-cyber-primary/10" />
              </div>
            )}

            <TimelineRail>
              <ol className="relative">
              {pastJobs.map((job) => (
                <li key={jobKey(job)} className="relative pb-8 pl-8 last:pb-0 sm:pb-10 sm:pl-10">
                  <TimelineNode />

                  <Reveal className="md:grid md:grid-cols-[9.5rem_minmax(0,1fr)] md:gap-6">
                    <p className="mb-2 font-mono text-xs leading-5 text-cyber-accent md:mb-0">
                      {job.period}
                    </p>

                    <SpotlightCard className="cyber-card rounded-lg p-4 sm:p-5 md:p-6">
                      <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
                        <h3 className="text-lg font-bold text-white break-words sm:text-xl">
                          {job.title}
                        </h3>
                        <TypeChip type={job.type} />
                      </div>
                      <p className="mt-1 text-sm font-semibold text-cyber-secondary sm:text-base">
                        {job.company}
                      </p>

                      <div className="mb-4 mt-2 flex items-center gap-2 text-xs text-cyber-accent sm:text-sm">
                        <MapPin
                          size={14}
                          className="flex-shrink-0 text-cyber-primary"
                          aria-hidden="true"
                        />
                        <span className="break-words">{job.location}</span>
                      </div>

                      {job.summary && (
                        <p className="mb-3 text-sm leading-relaxed text-cyber-secondary sm:text-[15px]">
                          {job.summary}
                        </p>
                      )}

                      <ExpandableList items={job.highlights} label={`${job.title} at ${job.company}`} />
                    </SpotlightCard>
                  </Reveal>
                </li>
              ))}
              </ol>
            </TimelineRail>
          </>
        )}
      </div>
    </section>
  );
}
