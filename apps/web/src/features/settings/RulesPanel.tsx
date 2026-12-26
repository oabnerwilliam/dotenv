import type { RulesResponse } from '@env/shared';
import { useCallback, useRef, useState, type RefObject } from 'react';
import { DiscardDialog } from '../../components/ui/DiscardDialog';
import { useMember } from '../../lib/auth';
import { AutomationSection } from './AutomationSection';
import { BranchRulesSection } from './BranchRulesSection';
import { ReleaseSection } from './ReleaseSection';
import { SettingsPanel } from './SettingsPanel';
import { PanelStates } from './SettingsStates';
import { TrackerKeySection } from './TrackerKeySection';
import { useLeaveGuard } from './useLeaveGuard';
import { useRules } from './useRules';

export function RulesPanel() {
  const query = useRules();
  const heading = useRef<HTMLHeadingElement>(null);

  return (
    // Com as regras carregadas, cada seção tem a própria caixa: a de fora deixa de ser desenhada.
    <SettingsPanel page="regras" headingRef={heading} plain={query.data !== undefined}>
      {() => (
        <>
          <PanelStates query={query} subject="as regras" skeleton="rules" heading={heading} />
          {query.data && (
            <RulesSections rules={query.data} refetch={query.refetch} heading={heading} />
          )}
        </>
      )}
    </SettingsPanel>
  );
}

type RulesSectionsProps = {
  /** O que está salvo no servidor, como a última consulta o trouxe. */
  rules: RulesResponse;
  refetch: ReturnType<typeof useRules>['refetch'];
  /** O título da página: recebe o foco quando quem o tinha some. */
  heading: RefObject<HTMLHeadingElement | null>;
};

/**
 * As quatro seções; as duas primeiras, na ordem em que uma depende da outra. Cada uma salva o que é dela; o que é de
 * todas fica aqui: o último salvo, um envio por vez e a pergunta ao sair.
 */
function RulesSections({ rules, refetch, heading }: RulesSectionsProps) {
  const [savedByMe, setSavedByMe] = useState<RulesResponse | null>(null);

  const [busy, setBusy] = useState(false);
  // Uma referência, e não `busy`: vale já no segundo envio, antes de a tela mudar.
  const sending = useRef(false);
  function takeTurn() {
    if (sending.current) return false;
    sending.current = true;
    setBusy(true);
    return true;
  }
  function endTurn() {
    sending.current = false;
    setBusy(false);
  }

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

  const section = {
    rules,
    savedByMe,
    onSaved: setSavedByMe,
    refetch,
    busy,
    takeTurn,
    endTurn,
    onDirtyChange,
    canEdit,
  };

  return (
    <>
      <TrackerKeySection {...section} />
      <ReleaseSection {...section} />
      <AutomationSection {...section} />
      <BranchRulesSection {...section} />
      {member && !canEdit && (
        <p className="text-[13px] text-fg-muted">
          Só administradores alteram as regras. Você pode ver como estão.
        </p>
      )}
      {leaving.asking && (
        <DiscardDialog {...leaving.dialog}>
          O que você alterou nas regras ainda não foi salvo e será perdido.
        </DiscardDialog>
      )}
    </>
  );
}
