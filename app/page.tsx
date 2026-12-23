'use client';

import dynamic from 'next/dynamic';
import Navigation from '@/components/ui/Navigation';
import ScrollProgress from '@/components/ui/ScrollProgress';
import ClickSpark from '@/components/ui/ClickSpark';
import ButtonFX from '@/components/ui/ButtonFX';
import Console from '@/components/ui/Console';
import StatusBar from '@/components/ui/StatusBar';
import Reticle from '@/components/ui/Reticle';
import BackToTop from '@/components/ui/BackToTop';
import HeroSection from '@/components/sections/HeroSection';
import AboutSection from '@/components/sections/AboutSection';
import ExperienceSection from '@/components/sections/ExperienceSection';
import ProjectsSection from '@/components/sections/ProjectsSection';
import SkillsSection from '@/components/sections/SkillsSection';
import CertificationsSection from '@/components/sections/CertificationsSection';
import ContactSection from '@/components/sections/ContactSection';
import Footer from '@/components/ui/Footer';
import ProjectModalProvider from '@/components/ui/ProjectModalProvider';

// WebGL (ogl), client-only and code-split: the text paints first.
const StarBackdrop = dynamic(() => import('@/components/three/StarBackdrop'), { ssr: false });

export default function HomePage() {
  return (
    <ProjectModalProvider>
    <div className="relative min-h-screen">
      {/* Backdrop: the star and its starfield, one fixed canvas for the whole page */}
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 -z-10 bg-cyber-darker"
      >
        <StarBackdrop />
      </div>

      <Navigation />
      <ScrollProgress />
      <ClickSpark sparkColor="#34D399" duration={300} />
      <ButtonFX />
      <Reticle />

      <main
        id="main"
        style={{
          willChange: 'auto',
          transform: 'translateZ(0)',
        }}
      >
        <HeroSection />
        <AboutSection />
        <ExperienceSection />
        <SkillsSection />
        <CertificationsSection />
        <ProjectsSection />
        <ContactSection />
      </main>

      <Footer />
      <BackToTop />
      <StatusBar />
      <Console />
    </div>
    </ProjectModalProvider>
  );
}
