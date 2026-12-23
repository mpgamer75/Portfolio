/**
 * Certifications, shown in their own section. Badge art is local
 * (public/images/certs/), so the CSP needs no extra hosts: the CompTIA and
 * Cisco ones are the official badges issued on Credly; the Qualys one is our
 * own emblem until its owner has the official file.
 *
 * Optional fields are simply left out when unknown.
 */
export interface Certification {
  /** Short id: the console's file name, and the list key. */
  id: string;
  name: string;
  /** What the name stands for, or its exam. */
  subtitle?: string;
  issuer: string;
  /** Human-readable issue date, e.g. "March 2026". */
  issued?: string;
  /** Public verification page. */
  verifyUrl?: string;
  badge: string;
}

export const certifications: Certification[] = [
  {
    id: 'qualys-vmdr',
    name: 'Qualys Certified Specialist',
    subtitle: 'Vulnerability Management, Detection & Response (VMDR)',
    issuer: 'Qualys',
    badge: '/images/certs/vmdr.svg',
  },
  {
    id: 'comptia-security-plus',
    name: 'CompTIA Security+',
    subtitle: 'SY0-701',
    issuer: 'CompTIA',
    verifyUrl: 'https://www.credly.com/badges/892d3bff-6d4f-4b21-bdf7-2a14d28c5985/public_url',
    badge: '/images/certs/security-plus.png',
  },
  {
    id: 'cisco-introduction-to-cybersecurity',
    name: 'Introduction to Cybersecurity',
    subtitle: 'Cisco Networking Academy',
    issuer: 'Cisco',
    verifyUrl: 'https://www.credly.com/badges/606eed2a-e969-489e-8f0f-049aa12e36ad/public_url',
    badge: '/images/certs/cisco-intro.png',
  },
];
