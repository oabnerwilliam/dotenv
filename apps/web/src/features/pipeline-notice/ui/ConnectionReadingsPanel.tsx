import { Tabs } from '../../../components/ui/Tabs';
import { SettingsPanel } from '../../settings/components/SettingsPanel';
import { CodeReadingTab } from '../components/CodeReadingTab';
import { TicketReadingTab } from '../components/TicketReadingTab';
import { useConnectionReadingsPanel } from '../hooks/useConnectionReadingsPanel';

/**
 * O painel "Leituras das conexões" das Configurações: se o .env está conseguindo ler, nas
 * plataformas da empresa, os deploys (aba Código) e os tickets (aba Tarefas). A aba aberta mora no
 * endereço (`?leitura=`), então o link e o recarregar voltam para ela.
 */
export const ConnectionReadingsPanel = () => {
  const { tab, changeTab, heading } = useConnectionReadingsPanel();

  return (
    <SettingsPanel page="leituras" headingRef={heading}>
      {() => (
        <Tabs
          label="Leituras"
          value={tab}
          onValueChange={changeTab}
          tabs={[
            { value: 'codigo', label: 'Código', panel: <CodeReadingTab heading={heading} /> },
            { value: 'tarefas', label: 'Tarefas', panel: <TicketReadingTab heading={heading} /> },
          ]}
        />
      )}
    </SettingsPanel>
  );
};
