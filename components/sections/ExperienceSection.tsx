'use client';

import { MapPin, Calendar } from 'lucide-react';
import { Reveal } from '@/components/ui/Reveal';
import SectionHeading from '@/components/ui/SectionHeading';
import ExpandableList from '@/components/ui/ExpandableList';
import { TimelineNode, TimelineRail } from '@/components/ui/TimelineRail';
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

export default function ExperienceSection() {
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
