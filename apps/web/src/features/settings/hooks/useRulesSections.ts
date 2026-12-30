import type { RulesResponse } from '@env/shared';
import { useCallback, useMemo, useRef, useState } from 'react';
import { useMember } from '../../../lib/auth';
import type { RulesSectionOptions, RulesSectionsProps } from '../utils/types';
import { useLeaveGuard } from './useLeaveGuard';

/** O que é de todas as seções: o último salvo, um envio por vez e a pergunta ao sair. */
export const useRulesSections = ({ rules, refetch, heading }: RulesSectionsProps) => {
  const [savedByMe, setSavedByMe] = useState<RulesResponse | null>(null);

  const [busy, setBusy] = useState(false);
  // Uma referência, e não `busy`: vale já no segundo envio, antes de a tela mudar.
  const sending = useRef(false);
  const takeTurn = useCallback(() => {
    if (sending.current) return false;
    sending.current = true;
    setBusy(true);
    return true;
  }, []);
  const endTurn = useCallback(() => {
    sending.current = false;
    setBusy(false);
  }, []);

  const [dirty, setDirty] = useState<readonly string[]>([]);
  const onDirtyChange = useCallback((section: string, isDirty: boolean) => {
    setDirty((current) => {
      if (current.includes(section) === isDirty) return current;
      return isDirty ? [...current, section] : current.filter((name) => name !== section);
    });
  }, []);
  // Sair por um link com algo não salvo, em qualquer seção, pergunta antes.
  const leaving = useLeaveGuard(dirty.length > 0, busy, heading);

  // Só admin grava as regras (a API recusa o resto); sem a sessão carregada, nada é afirmado.
  const member = useMember();
  const canEdit = member?.role === 'admin';

  const section = useMemo<RulesSectionOptions>(
    () => ({
      rules,
      savedByMe,
      onSaved: setSavedByMe,
      refetch,
      busy,
      takeTurn,
      endTurn,
      onDirtyChange,
    }),
    [rules, savedByMe, refetch, busy, takeTurn, endTurn, onDirtyChange],
  );

  return { section, canEdit, readOnly: !!member && !canEdit, leaving };
};
