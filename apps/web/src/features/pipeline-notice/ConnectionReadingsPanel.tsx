import { useQueryState } from 'nuqs';
import { useRef } from 'react';
import { Tabs } from '../../components/ui/Tabs';
import { leituraParser } from '../../lib/urlState';
import { SettingsPanel } from '../settings/components/SettingsPanel';
import { CodeReadingTab } from './CodeReadingTab';
import { TicketReadingTab } from './TicketReadingTab';

/**
 * O painel "Leituras das conexões" das Configurações: se o .env está conseguindo ler, nas
 * plataformas da empresa, os deploys (aba Código) e os tickets (aba Tarefas). A aba aberta mora no
 * endereço (`?leitura=`), então o link e o recarregar voltam para ela.
 */
export function ConnectionReadingsPanel() {
  const [tab, setTab] = useQueryState('leitura', leituraParser);
  const heading = useRef<HTMLHeadingElement>(null);

  return (
    <SettingsPanel page="leituras" headingRef={heading}>
      {() => (
        <Tabs
          label="Leituras"
          value={tab}
          onValueChange={(next) => void setTab(next as typeof tab, { history: 'replace' })}
          tabs={[
            { value: 'codigo', label: 'Código', panel: <CodeReadingTab heading={heading} /> },
            { value: 'tarefas', label: 'Tarefas', panel: <TicketReadingTab heading={heading} /> },
          ]}
        />
      )}
    </SettingsPanel>
  );
}
