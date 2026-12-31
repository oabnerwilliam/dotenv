import { EnvName } from '../../../components/env/EnvName';
import { OriginTag } from '../../environment/components/OriginTag';
import { ROW_GRID } from '../utils/constants';
import { time } from '../utils/functions';
import type { HistoryRowProps } from '../utils/types';
import { EventText } from './EventText';

/** Uma linha do histórico. */
export const HistoryRow = ({ event }: HistoryRowProps) => {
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
      <span className="min-w-0 leading-normal wrap-anywhere">
        <EventText event={event} />
      </span>
      <span className="justify-self-end">
        <OriginTag origin={event.origin} />
      </span>
    </li>
  );
};
