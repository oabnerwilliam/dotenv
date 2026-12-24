import { useId, type ReactNode } from 'react';

type EnvSectionProps = {
  title: string;
  /** À direita do título. */
  summary?: ReactNode;
  children: ReactNode;
};

/** Uma seção do modal do ambiente: título na cor do status, uma linha e o conteúdo. */
export function EnvSection({ title, summary, children }: EnvSectionProps) {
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
}
