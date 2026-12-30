import { describeTicket, linkedTo, readField } from '../utils/functions';
import type { OnlyEnvironmentProps, TicketValue } from '../utils/types';
import { InlineField } from './inline/InlineField';
import { TicketEditor } from './inline/TicketEditor';

/** O ticket do ambiente, editável no lugar. */
export const LinkedTicket = ({ environment }: OnlyEnvironmentProps) => {
  const { ticket } = environment;
  const { hasTicket } = linkedTo(environment);

  return (
    <InlineField<TicketValue>
      key={environment.id}
      field={{ kind: 'ticket' }}
      label="ticket"
      value={readField(environment, { kind: 'ticket' }) as TicketValue}
      describe={describeTicket}
      display={
        hasTicket ? (
          <span>
            {ticket!.title && <span className="font-mono font-bold">{ticket!.title}</span>}
            {ticket!.key && (
              <span className="text-fg-soft">
                {ticket!.title ? ' · ' : ''}
                <span className="font-mono">{ticket!.key}</span>
              </span>
            )}
          </span>
        ) : null
      }
      emptyLabel="Adicionar ticket"
      editor={(props) => <TicketEditor {...props} />}
    />
  );
};
