import DecryptedText from '@/components/ui/DecryptedText';
import SplitHeading from '@/components/ui/SplitHeading';

interface SectionHeadingProps {
  /** Heading text, rendered in the section's <h2>. */
  text: string;
  /** How the title arrives. Each section uses a different one. */
  effect?: 'decrypt' | 'rise' | 'flip';
  align?: 'left' | 'center';
  /** `xl` is for the two sections that are a show of their own (Skills, Projects). */
  size?: 'lg' | 'xl';
  /** DecryptedText tick in ms (default 50). Use ~35 for long titles. */
  speed?: number;
  /** Wrapper classes; carries the space below, so passing this replaces the default. */
  className?: string;
}

/** The shared section title: one <h2>, three entrances, two alignments, two sizes. */
export default function SectionHeading({
  text,
  effect = 'decrypt',
  align = 'center',
  size = 'lg',
  speed = 50,
  className = 'mb-6 sm:mb-8',
}: SectionHeadingProps) {
  const scale =
    size === 'xl' ? 'text-5xl sm:text-7xl lg:text-8xl' : 'text-3xl sm:text-5xl md:text-6xl';
  return (
    <div className={`${align === 'center' ? 'text-center' : 'text-left'} ${className}`}>
      <h2 className={`${scale} font-bold text-cyber-primary`}>
        {effect === 'decrypt' ? (
          <DecryptedText
            text={text}
            animateOn="view"
            speed={speed}
            encryptedClassName="text-cyber-brand/70"
          />
        ) : (
          <SplitHeading text={text} effect={effect} />
        )}
      </h2>
    </div>
  );
}
