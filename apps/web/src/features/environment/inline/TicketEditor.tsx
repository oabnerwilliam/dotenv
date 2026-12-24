// O editor do ticket no modal: a busca no gerenciador e o título, juntos num campo só
// (história 30). Escolher na busca salva na hora; o que é digitado salva ao sair dos dois.
import { TicketField } from '../../../components/env/TicketField';
import { Field } from '../../../components/ui/Field';
import { useProjectConnections } from '../../projects/useProjectConnections';
import type { TicketValue } from './editableFields';
import type { EditorProps } from './InlineField';

const noop = () => {};

export function TicketEditor({
  draft,
  setDraft,
  pick,
  sending,
  invalid,
  describedBy,
}: EditorProps<TicketValue>) {
  const hasTracker = useProjectConnections().data?.tracker != null;
  const linked =
    draft.linked && draft.key
      ? { key: draft.key, title: draft.title || null, status: draft.status || null }
      : null;

  return (
    <div className="flex w-full flex-col gap-3">
      <TicketField
        label="Chave"
        linkedLabel="Ticket"
        hideLinkedLabel
        placeholder="AC-1234"
        hint={hasTracker ? 'Busque pela chave ou pelo título, ou digite.' : ''}
        name="ticket"
        value={draft.key ?? ''}
        onChange={(key) => setDraft({ ...draft, key })}
        onBlur={noop}
        inputRef={noop}
        readOnly={sending}
        invalid={invalid}
        describedBy={describedBy}
        linked={linked}
        onLink={({ key, title, status }) => pick({ key, title, status, linked: true })}
        onUnlink={() => setDraft({ ...draft, linked: false })}
      />
      {!linked && (
        <Field
          label="Título"
          autoComplete="off"
          spellCheck={false}
          value={draft.title ?? ''}
          onChange={(event) => setDraft({ ...draft, title: event.target.value })}
          readOnly={sending}
          aria-invalid={invalid || undefined}
          aria-describedby={describedBy}
        />
      )}
    </div>
  );
}
