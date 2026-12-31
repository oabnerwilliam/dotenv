import { PanelStates } from '../../settings/components/PanelStates';
import { SettingsPanel } from '../../settings/components/SettingsPanel';
import { NoticeBody } from '../components/NoticeBody';
import { usePipelineNoticePanel } from '../hooks/usePipelineNoticePanel';

/** A página "Deploys" das Configurações. */
export const PipelineNoticePanel = () => {
  const { query, heading } = usePipelineNoticePanel();

  return (
    // Com os dados, cada assunto tem o próprio card: a caixa de fora deixa de ser desenhada.
    <SettingsPanel page="deploys" headingRef={heading} plain={query.data !== undefined}>
      {() => (
        <>
          <PanelStates query={query} subject="os deploys" skeleton="rows" heading={heading} />
          {query.data && <NoticeBody view={query.data} heading={heading} />}
        </>
      )}
    </SettingsPanel>
  );
};
