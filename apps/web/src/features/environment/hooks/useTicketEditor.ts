import type { TrackerTicket } from '@env/shared';
import { useCallback, useMemo, type ChangeEvent } from 'react';
import { useProjectConnections } from '../../projects/hooks/useProjectConnections';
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
    ({ key, title, status }: TrackerTicket) => pick({ key, title, status, linked: true }),
    [pick],
  );
  const unlink = useCallback(() => setDraft({ ...draft, linked: false }), [draft, setDraft]);

  return { hasTracker, linked, changeKey, changeTitle, link, unlink };
};
