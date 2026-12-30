import { DiscardDialog } from '../../../components/ui/DiscardDialog';
import { useRulesSections } from '../hooks/useRulesSections';
import type { RulesSectionsProps } from '../utils/types';
import { AutomationSection } from './AutomationSection';
import { BranchRulesSection } from './BranchRulesSection';
import { ReleaseSection } from './ReleaseSection';
import { TrackerKeySection } from './TrackerKeySection';

/**
 * As quatro seções; as duas primeiras, na ordem em que uma depende da outra. Cada uma salva o que
 * é dela; o que é de todas fica no hook.
 */
export const RulesSections = ({ rules, refetch, heading }: RulesSectionsProps) => {
  const { section, canEdit, readOnly, leaving } = useRulesSections({ rules, refetch, heading });

  return (
    <>
      <TrackerKeySection {...section} canEdit={canEdit} />
      <ReleaseSection {...section} canEdit={canEdit} />
      <AutomationSection {...section} canEdit={canEdit} />
      <BranchRulesSection {...section} canEdit={canEdit} />
      {readOnly && (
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
};
