import { useCallback, useMemo, type ChangeEvent } from 'react';
import type { LinkedTicket } from '../../../components/env/TicketField';
import { useProjectConnections } from '../../projects/useProjectConnections';
import type { EditorProps, TicketValue } from '../utils/types';

export const useTicketEditor = ({ draft, setDraft, pick }: EditorProps<TicketValue>) => {
  const hasTracker = useProjectConnections().data?.tracker != null;
  const linked = useMemo(
    () =>
      draft.linked && draft.key
        ? { key: draft.key, title: draft.title || null, status: draft.status || null }
        : null,
    [draft],
  );
  const changeKey = useCallback((key: string) => setDraft({ ...draft, key }), [draft, setDraft]);
  const changeTitle = useCallback(
    (event: ChangeEvent<HTMLInputElement>) => setDraft({ ...draft, title: event.target.value }),
    [draft, setDraft],
  );
  const link = useCallback(
    ({ key, title, status }: LinkedTicket & { title: string }) =>
      pick({ key, title, status: status ?? '', linked: true }),
    [pick],
  );
  const unlink = useCallback(() => setDraft({ ...draft, linked: false }), [draft, setDraft]);

  return { hasTracker, linked, changeKey, changeTitle, link, unlink };
};
