import { useId, type ReactNode } from 'react';

type DrawerSectionProps = {
  title: string;
  /** Quando outro elemento precisa apontar para o título (`aria-labelledby`). */
  headingId?: string;
  /** À direita do título. */
  summary?: ReactNode;
  children: ReactNode;
};

/** Uma seção do corpo do drawer: título na cor do status, uma linha e o conteúdo. */
export function DrawerSection({ title, headingId: given, summary, children }: DrawerSectionProps) {
  const generatedId = useId();
  const headingId = given ?? generatedId;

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
