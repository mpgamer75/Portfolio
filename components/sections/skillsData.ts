type GlyphShape = 'circle' | 'diamond' | 'hexagon' | 'triangle';

export interface SkillDomain {
  title: string;
  context: string;
  /** Domain emblem + tint. Mirrors the constellation's clusters (skillsGraph.ts). */
  glyph: GlyphShape;
  color: string;
  /** The domain's planet, as in the 3D scene (constellationData.ts). */
  texture: string;
  items: string[];
}

// The accessible, on-page source of truth for the skill lists. The constellation
// keeps its own copy in components/three/skillsGraph.ts — keep the two in sync.
export const SKILL_DOMAINS: SkillDomain[] = [
  {
    title: 'Security & Systems',
    context: 'Applied across SOC and vulnerability-management work',
    glyph: 'circle',
    color: '#34D399',
    texture: '/images/space/terran.webp',
    items: [
      'Vulnerability Management',
      'Qualys',
      'Kali Linux',
      'Linux',
      'Nmap',
      'Wireshark',
      'Metasploit',
      'Fortinet',
      'Trellix EDR',
      'OSINT',
    ],
  },
  {
    title: 'Programming',
    context: 'Languages behind my tooling & automation work',
    glyph: 'diamond',
    color: '#A7F3D0',
    texture: '/images/space/ice.webp',
    items: ['C', 'C#', 'Java', 'JavaScript', 'TypeScript', 'PowerShell', 'Python', 'SQL', 'Bash'],
  },
  {
    title: 'Web Development',
    context: 'Shipped Mi SaludRD, lisatejada.com and SABER',
    glyph: 'hexagon',
    color: '#2DD4BF',
    texture: '/images/space/gas.webp',
    items: ['Next.js', 'React', 'Node.js', 'Supabase', 'Stripe', 'Vercel', 'REST API'],
  },
  {
    title: 'Tools & Platforms',
    context: 'Daily drivers for builds, labs and AD',
    glyph: 'triangle',
    color: '#059669',
    texture: '/images/space/forge.webp',
    items: ['Git', 'GitHub', 'Docker', 'Flutter', 'Tauri', 'TryHackMe', 'Hack The Box', 'Active Directory'],
  },
];
