import { useId, type ComponentProps, type ReactNode, type Ref } from 'react';

type PanelProps = Pick<ComponentProps<'section'>, 'onFocus' | 'onBlur'> & {
  /** Recebe o `id` do título, para nomear a lista que fica no painel. */
  children: (headingId: string) => ReactNode;
  /** Sem a caixa: só o agrupamento nomeado, para quem tem as próprias caixas dentro. */
  plain?: boolean;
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
export function Panel({
  title,
  headingRef,
  labelledBy,
  plain = false,
  children,
  ...focusEvents
}: PanelProps) {
  const ownId = useId();
  const headingId = labelledBy ?? ownId;

  return (
    <section
      {...focusEvents}
      data-fall={plain ? undefined : ''}
      data-fall-group={plain ? undefined : ''}
      aria-labelledby={headingId}
      className={
        plain
          ? 'flex w-full max-w-[1000px] flex-col gap-5'
          : 'flex w-full max-w-[1000px] flex-col gap-4 rounded-lg border border-line bg-surface-2 p-5'
      }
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
