import { useId, type ComponentProps, type ReactNode, type Ref } from 'react';

type PanelProps = Pick<ComponentProps<'section'>, 'onFocus' | 'onBlur'> & {
  title: string;
  /** Para levar o foco ao título quando o que estava focado deixa de existir. */
  headingRef?: Ref<HTMLHeadingElement>;
  /** Recebe o `id` do título, para nomear a lista que fica no painel. */
  children: (headingId: string) => ReactNode;
};

/** A caixa das seções da tela de membros, nomeada pelo título. */
export function Panel({ title, headingRef, children, ...focusEvents }: PanelProps) {
  const headingId = useId();

  return (
    <section
      {...focusEvents}
      aria-labelledby={headingId}
      className="flex w-full max-w-[1000px] flex-col gap-4 rounded-lg border border-line bg-surface-2 p-5"
    >
      <h2
        id={headingId}
        ref={headingRef}
        // `-1`: aceita o foco do programa sem virar uma parada do Tab.
        tabIndex={headingRef ? -1 : undefined}
        className="text-base font-semibold"
      >
        {title}
      </h2>
      {children(headingId)}
    </section>
  );
}
