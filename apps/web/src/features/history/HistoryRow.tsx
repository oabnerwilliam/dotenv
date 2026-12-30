import type { EventView } from '@env/shared';
import { EnvName } from '../../components/env/EnvName';
import { OriginTag } from '../environment/components/OriginTag';
import { eventText } from './eventText';

/** `09:03`, no fuso do navegador. */
const time = (date: Date) =>
  `${String(date.getHours()).padStart(2, '0')}:${String(date.getMinutes()).padStart(2, '0')}`;

// As mesmas colunas em todas as linhas: hora, ambiente, o que aconteceu e de onde veio.
export const ROW_GRID = 'grid grid-cols-[56px_128px_minmax(0,1fr)_84px] gap-3 px-4';

/** Uma linha do histórico. */
export function HistoryRow({ event }: { event: EventView }) {
  const { environment } = event;
  const occurredAt = new Date(event.occurredAt);

  return (
    <li
      data-fall=""
      className={`${ROW_GRID} min-h-[52px] min-w-[700px] items-center border-t border-line-subtle py-2 text-sm`}
    >
      <time dateTime={event.occurredAt} className="font-mono text-[13px] text-fg-muted">
        {time(occurredAt)}
      </time>
      <span className="flex min-w-0 flex-col items-start">
        <EnvName name={environment.name} size="inline" status={environment.status ?? undefined} />
        {environment.archived && <span className="text-xs text-fg-muted">arquivado</span>}
      </span>
      <span className="min-w-0 leading-normal wrap-anywhere">{eventText(event)}</span>
      <span className="justify-self-end">
        <OriginTag origin={event.origin} />
      </span>
    </li>
  );
}
