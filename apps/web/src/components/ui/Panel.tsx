import { useId, type ComponentProps, type ReactNode, type Ref } from 'react';

type PanelProps = Pick<ComponentProps<'section'>, 'onFocus' | 'onBlur'> & {
  /** Recebe o `id` do título, para nomear a lista que fica no painel. */
  children: (headingId: string) => ReactNode;
} & (
    | {
        title: ReactNode;
        /** Para levar o foco ao título quando o que estava focado deixa de existir. */
        headingRef?: Ref<HTMLHeadingElement>;
        labelledBy?: never;
      }
    | {
        /** O painel é nomeado por um título de fora (o `h1` da página) e não desenha o seu. */
        labelledBy: string;
        title?: never;
        headingRef?: never;
      }
  );

/** A caixa de uma seção da tela, nomeada pelo título. */
export function Panel({ title, headingRef, labelledBy, children, ...focusEvents }: PanelProps) {
  const ownId = useId();
  const headingId = labelledBy ?? ownId;

  return (
    <section
      {...focusEvents}
      data-fall=""
      data-fall-group=""
      aria-labelledby={headingId}
      className="flex w-full max-w-[1000px] flex-col gap-4 rounded-lg border border-line bg-surface-2 p-5"
    >
      {labelledBy === undefined && (
        <h2
          id={headingId}
          ref={headingRef}
          // `-1`: aceita o foco do programa sem virar uma parada do Tab.
          tabIndex={headingRef ? -1 : undefined}
          className="text-base font-semibold"
        >
          {title}
        </h2>
      )}
      {children(headingId)}
    </section>
  );
}
