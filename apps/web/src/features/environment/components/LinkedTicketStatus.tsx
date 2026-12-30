import { Field } from '../../../components/ui/Field';
import { NotInformed } from '../../../components/ui/NotInformed';
import { linkedTo, readField } from '../utils/functions';
import type { OnlyEnvironmentProps } from '../utils/types';
import { InlineField } from './inline/InlineField';

/** O status do ticket: vem do gerenciador quando o ticket é ligado; senão, é digitado. */
export const LinkedTicketStatus = ({ environment }: OnlyEnvironmentProps) => {
  const { ticket } = environment;
  const { tracked } = linkedTo(environment);
  const status = ticket?.status && <span className="font-mono">{ticket.status}</span>;

  if (tracked) return status || <NotInformed />;

  return (
    <InlineField<string>
      key={environment.id}
      field={{ kind: 'ticketStatus' }}
      label="status do ticket"
      value={readField(environment, { kind: 'ticketStatus' }) as string}
      describe={(value) => value}
      display={status || null}
      emptyLabel="Adicionar status"
      emptyContext="do ticket"
      editor={({ draft, setDraft, sending, invalid, describedBy }) => (
        <Field
          label="Status do ticket"
          hideLabel
          mono
          autoComplete="off"
          autoCapitalize="none"
          autoCorrect="off"
          spellCheck={false}
          value={draft}
          onChange={(event) => setDraft(event.target.value)}
          readOnly={sending}
          aria-invalid={invalid || undefined}
          aria-describedby={describedBy}
        />
      )}
    />
  );
};
