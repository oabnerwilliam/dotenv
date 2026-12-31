import { PanelStates } from '../../settings/components/PanelStates';
import { usePipelineNotice } from '../hooks/usePipelineNotice';
import type { ReadingTabProps } from '../utils/types';
import { CodeReadingBody } from './CodeReadingBody';

/**
 * A aba "Código" das Leituras das conexões: de onde o .env lê os deploys, serviço a serviço. Usa a
 * mesma consulta do aviso do pipeline; mostra também o carregando e a falha dela.
 */
export const CodeReadingTab = ({ heading }: ReadingTabProps) => {
  const query = usePipelineNotice();

  return (
    <>
      <PanelStates
        query={query}
        subject="as leituras do código"
        skeleton="rows"
        heading={heading}
      />
      {query.data && <CodeReadingBody reading={query.data.reading} />}
    </>
  );
};
