import type { DeployReadingReason, TicketReading } from '@env/shared';
import type { RefObject } from 'react';
import { Tag } from '../../components/ui/Tag';
import { tempoRelativo } from '../../lib/tempo';
import { SettingsLink } from '../settings/components/SettingsLink';
import { PanelStates } from '../settings/components/PanelStates';
import { RefreshReading } from './RefreshReading';
import { useRefreshTicketReading, useTicketReading } from './useTicketReading';

// O que cada motivo de falha quer dizer na leitura de tarefas, em palavras de quem usa a tela.
const REASON_TEXT: Record<DeployReadingReason, string> = {
  invalid_credential: 'O gerenciador de tarefas recusou o token da conexão.',
  no_access: 'O token não tem acesso aos tickets deste projeto.',
  rate_limited: 'O gerenciador de tarefas atingiu o limite de requisições.',
  unavailable: 'Não foi possível falar com o gerenciador de tarefas.',
};

/**
 * A aba "Tarefas" das Leituras das conexões: se o .env está conseguindo ler os tickets dos
 * ambientes no gerenciador de tarefas. Uma linha por projeto. Tem a consulta própria: o erro de uma
 * aba não esconde o da outra.
 */
export function TicketReadingTab({ heading }: { heading: RefObject<HTMLHeadingElement | null> }) {
  const query = useTicketReading();

  return (
    <>
      <PanelStates
        query={query}
        subject="as leituras das tarefas"
        skeleton="rows"
        heading={heading}
      />
      {query.data && <TicketBody reading={query.data} />}
    </>
  );
}

function TicketBody({ reading }: { reading: TicketReading }) {
  const refresh = useRefreshTicketReading();

  if (!reading.available) {
    return (
      <p className="text-sm leading-normal text-fg-soft">
        O .env ainda não lê os tickets direto do gerenciador de tarefas. Escolha, em{' '}
        <SettingsLink page="projeto" />, uma conexão de tarefas que tenha leitura de tickets.
        Enquanto isso, título, status e Dev dos tickets só mudam quando alguém os edita.
      </p>
    );
  }

  const now = new Date();
  return (
    <>
      <p className="text-sm leading-normal text-fg-soft">
        O .env pergunta ao gerenciador de tarefas, de tempos em tempos, o título, o status e o
        responsável dos tickets que os ambientes seguem. Só lê: não altera nada no gerenciador.
      </p>

      {reading.ticketCount === 0 ? (
        <p className="text-sm text-fg-muted">
          Nenhum ambiente segue um ticket do gerenciador. Um ambiente passa a ser lido quando o
          ticket dele vem do gerenciador: escolhido na lista da conexão ou achado pelo deploy.
        </p>
      ) : (
        <ul aria-label="Conexão de tarefas lida" className="flex flex-col">
          <li className="flex min-h-14 flex-wrap items-center gap-x-3 gap-y-1.5 border-t border-line-subtle py-3">
            <div className="flex min-w-0 flex-[1_1_220px] flex-col gap-1">
              <p className="text-sm font-medium wrap-anywhere">{reading.connectionName}</p>
              <p className="text-[13.5px] text-fg-soft">
                {reading.ticketCount === 1
                  ? '1 ticket acompanhado'
                  : `${reading.ticketCount} tickets acompanhados`}
              </p>
            </div>
            <div className="flex min-w-0 flex-[1_1_220px] flex-col gap-1">
              <div>
                <Tag>
                  {reading.status === 'ok' && 'Lido'}
                  {reading.status === 'error' && 'Falhou'}
                  {reading.status === 'pending' && 'Aguardando a primeira leitura'}
                </Tag>
              </div>
              {reading.reason && (
                <p className="text-[13px] text-fg-soft">{REASON_TEXT[reading.reason]}</p>
              )}
            </div>
            {reading.readAt && (
              <time
                dateTime={reading.readAt}
                className="text-[13px] whitespace-nowrap text-fg-muted max-md:basis-full"
              >
                {tempoRelativo(new Date(reading.readAt), now)}
              </time>
            )}
          </li>
        </ul>
      )}

      <RefreshReading refresh={refresh} />
    </>
  );
}
