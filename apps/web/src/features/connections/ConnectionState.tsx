import { CONNECTION_STATE_LABEL, type ConnectionView } from '@env/shared';
import { cn } from '../../lib/cn';

// Estado por texto e ponto de cor: nunca só por cor.
const DOT: Record<ConnectionView['state'], string> = {
  ok: 'bg-livre',
  unchecked: 'bg-fg-muted',
  invalid_credential: 'bg-uso',
  no_access: 'bg-uso',
  rate_limited: 'bg-bloqueado',
};

/** O estado de uma conexão: o ponto colorido e o texto. A posição fica com quem usa. */
export function ConnectionState({
  state,
  className,
}: {
  state: ConnectionView['state'];
  className?: string;
}) {
  return (
    <span
      className={cn(
        'inline-flex shrink-0 items-center gap-1.5 text-[13px] text-fg-soft',
        className,
      )}
    >
      <span aria-hidden="true" className={cn('size-2 rounded-full', DOT[state])} />
      {CONNECTION_STATE_LABEL[state]}
    </span>
  );
}
