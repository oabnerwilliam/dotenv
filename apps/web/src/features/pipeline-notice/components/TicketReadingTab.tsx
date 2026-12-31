import { PanelStates } from '../../settings/components/PanelStates';
import { useTicketReading } from '../hooks/useTicketReading';
import type { ReadingTabProps } from '../utils/types';
import { TicketReadingBody } from './TicketReadingBody';

/**
 * A aba "Tarefas" das Leituras das conexões: se o .env está conseguindo ler os tickets dos
 * ambientes no gerenciador de tarefas. Uma linha por projeto. Tem a consulta própria: o erro de uma
 * aba não esconde o da outra.
 */
export const TicketReadingTab = ({ heading }: ReadingTabProps) => {
  const query = useTicketReading();

  return (
    <>
      <PanelStates
        query={query}
        subject="as leituras das tarefas"
        skeleton="rows"
        heading={heading}
      />
      {query.data && <TicketReadingBody reading={query.data} />}
    </>
  );
};
