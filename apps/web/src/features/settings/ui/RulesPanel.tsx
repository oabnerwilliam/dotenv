import { PanelStates } from '../components/PanelStates';
import { RulesSections } from '../components/RulesSections';
import { SettingsPanel } from '../components/SettingsPanel';
import { useRulesPanel } from '../hooks/useRulesPanel';

export const RulesPanel = () => {
  const { query, heading, loaded } = useRulesPanel();

  return (
    // Com as regras carregadas, cada seção tem a própria caixa: a de fora deixa de ser desenhada.
    <SettingsPanel page="regras" headingRef={heading} plain={loaded}>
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
};
