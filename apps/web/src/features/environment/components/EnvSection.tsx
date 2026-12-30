import { useId } from 'react';
import type { EnvSectionProps } from '../utils/types';

/** Uma seção do modal do ambiente: título na cor do status, uma linha e o conteúdo. */
export const EnvSection = ({ title, summary, children }: EnvSectionProps) => {
  const headingId = useId();

  return (
    <section aria-labelledby={headingId} className="flex flex-col gap-3.5">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5">
        <h3 id={headingId} className="text-sm font-semibold text-(--status)">
          {title}
        </h3>
        <span aria-hidden="true" className="h-px flex-[1_1_24px] bg-(--status)/35" />
        {summary}
      </div>
      {children}
    </section>
  );
};
