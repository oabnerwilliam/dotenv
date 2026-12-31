import { Tag } from '../../../components/ui/Tag';
import { tempoRelativo } from '../../../lib/tempo';
import { SettingsLink } from '../../settings/components/SettingsLink';
import { useRefreshTicketReading } from '../hooks/useRefreshTicketReading';
import { TICKET_REASON_TEXT } from '../utils/constants';
import type { TicketReadingBodyProps } from '../utils/types';
import { RefreshReading } from './RefreshReading';

export const TicketReadingBody = ({ reading }: TicketReadingBodyProps) => {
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
                <p className="text-[13px] text-fg-soft">{TICKET_REASON_TEXT[reading.reason]}</p>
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
};
