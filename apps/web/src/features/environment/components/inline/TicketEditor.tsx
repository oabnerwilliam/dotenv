// O editor do ticket no modal: a busca no gerenciador e o título, juntos num campo só
// (história 30). Escolher na busca salva na hora; o que é digitado salva ao sair dos dois.
import { TicketField } from '../../../../components/env/TicketField';
import { Field } from '../../../../components/ui/Field';
import { useTicketEditor } from '../../hooks/useTicketEditor';
import { noop } from '../../utils/constants';
import type { EditorProps, TicketValue } from '../../utils/types';

export const TicketEditor = (props: EditorProps<TicketValue>) => {
  const { draft, sending, invalid, describedBy } = props;
  const { hasTracker, linked, changeKey, changeTitle, link, unlink } = useTicketEditor(props);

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
        onChange={changeKey}
        onBlur={noop}
        inputRef={noop}
        readOnly={sending}
        invalid={invalid}
        describedBy={describedBy}
        linked={linked}
        onLink={link}
        onUnlink={unlink}
      />
      {!linked && (
        <Field
          label="Título"
          autoComplete="off"
          spellCheck={false}
          value={draft.title ?? ''}
          onChange={changeTitle}
          readOnly={sending}
          aria-invalid={invalid || undefined}
          aria-describedby={describedBy}
        />
      )}
    </div>
  );
};
