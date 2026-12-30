import { cn } from '../../../../lib/cn';
import { HINT_CLASS, SPACING, VALUE_CLASS } from '../../utils/constants';
import type { InlineFieldValueProps } from '../../utils/types';

/** O campo fechado: o valor é um botão que abre o editor. */
export const InlineFieldValue = ({
  ref,
  label,
  display,
  emptyLabel,
  emptyContext,
  compact = false,
  onClick,
}: InlineFieldValueProps) => (
  <button
    ref={ref}
    type="button"
    onClick={onClick}
    className={cn(VALUE_CLASS, SPACING[compact ? 'compact' : 'normal'])}
  >
    {/* O nome leva o texto que se vê (WCAG 2.5.3): quem usa comando de voz fala o valor. */}
    {display ? (
      <>
        <span className="sr-only">Editar {label}: </span>
        <span className={cn('min-w-0', HINT_CLASS)}>{display}</span>
      </>
    ) : (
      // O convite é um texto fixo: numa coluna estreita ele quebra entre as palavras, e nunca
      // no meio de uma, como um valor digitado pode.
      <span className={cn('min-w-0 wrap-normal text-fg-muted', HINT_CLASS)}>
        {emptyLabel}
        {emptyContext && <span className="sr-only"> {emptyContext}</span>}
      </span>
    )}
  </button>
);
