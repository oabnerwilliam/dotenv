import { useScroll, useTransform } from 'motion/react';
import * as m from 'motion/react-m';
import { usePrefersReducedMotion } from '../../lib/usePrefersReducedMotion';

/** A linha sob o topo que mostra quanto da página já passou. */
export function ScrollProgress() {
  return usePrefersReducedMotion() ? null : <Bar />;
}

function Bar() {
  const { scrollYProgress } = useScroll();
  const transform = useTransform(scrollYProgress, [0, 1], ['scaleX(0)', 'scaleX(1)']);
  return (
    <m.div
      aria-hidden="true"
      className="landing-progress absolute inset-x-0 -bottom-px h-0.5 origin-left bg-accent"
      style={{ transform }}
    />
  );
}
