import type { DeployReading, DeployReadingReason } from '@env/shared';
import type { RefObject } from 'react';
import { Tag } from '../../components/ui/Tag';
import { tempoRelativo } from '../../lib/tempo';
import { SettingsLink } from '../settings/components/SettingsLink';
import { PanelStates } from '../settings/components/PanelStates';
import { RefreshReading } from './RefreshReading';
import { usePipelineNotice, useRefreshReading } from './usePipelineNotice';

// O que cada motivo de falha quer dizer, em palavras de quem usa a tela.
const REASON_TEXT: Record<DeployReadingReason, string> = {
  invalid_credential: 'A plataforma recusou o token da conexão.',
  no_access: 'O token não tem acesso a este repositório.',
  rate_limited: 'A plataforma atingiu o limite de requisições.',
  unavailable: 'Não foi possível falar com a plataforma.',
};

/**
 * A aba "Código" das Leituras das conexões: de onde o .env lê os deploys, serviço a serviço. Usa a
 * mesma consulta do aviso do pipeline; mostra também o carregando e a falha dela.
 */
export function CodeReadingTab({ heading }: { heading: RefObject<HTMLHeadingElement | null> }) {
  const query = usePipelineNotice();

  return (
    <>
      <PanelStates
        query={query}
        subject="as leituras do código"
        skeleton="rows"
        heading={heading}
      />
      {query.data && <ReadingBody reading={query.data.reading} />}
    </>
  );
}

function ReadingBody({ reading }: { reading: DeployReading }) {
  const refresh = useRefreshReading();

  if (!reading.available) {
    return (
      <p className="text-sm leading-normal text-fg-soft">
        O .env ainda não lê os deploys direto da plataforma de código. Escolha, em{' '}
        <SettingsLink page="projeto" />, uma conexão de código que tenha leitura de deploys e
        informe o repositório de cada serviço. Enquanto isso, o aviso do pipeline continua valendo.
      </p>
    );
  }

  const now = new Date();
  return (
    <>
      <p className="text-sm leading-normal text-fg-soft">
        O .env pergunta à plataforma, de tempos em tempos, quais deploys cada serviço recebeu e os
        guarda junto com os avisos do pipeline. Só lê: não altera nada na plataforma nem no board.
        Para um deploy aparecer, o pipeline do repositório precisa publicar num ambiente da
        plataforma.
      </p>

      {reading.services.length === 0 ? (
        <p className="text-sm text-fg-muted">
          Nenhum serviço do projeto tem repositório informado. Informe o repositório em{' '}
          <SettingsLink page="servicos" />.
        </p>
      ) : (
        <ul aria-label="Serviços lidos" className="flex flex-col">
          {reading.services.map((service) => (
            <li
              key={service.serviceId}
              className="flex min-h-14 flex-wrap items-center gap-x-3 gap-y-1.5 border-t border-line-subtle py-3"
            >
              <div className="flex min-w-0 flex-[1_1_220px] flex-col gap-1">
                <p className="text-sm font-medium wrap-anywhere">{service.name}</p>
                <p className="font-mono text-[13.5px] text-fg-soft wrap-anywhere">
                  <span className="sr-only">Repositório </span>
                  {service.repository}
                </p>
              </div>
              <div className="flex min-w-0 flex-[1_1_220px] flex-col gap-1">
                <div>
                  <Tag>
                    {service.status === 'ok' && 'Lido'}
                    {service.status === 'error' && 'Falhou'}
                    {service.status === 'pending' && 'Aguardando a primeira leitura'}
                  </Tag>
                </div>
                {service.reason && (
                  <p className="text-[13px] text-fg-soft">{REASON_TEXT[service.reason]}</p>
                )}
              </div>
              {service.readAt && (
                <time
                  dateTime={service.readAt}
                  className="text-[13px] whitespace-nowrap text-fg-muted max-md:basis-full"
                >
                  {tempoRelativo(new Date(service.readAt), now)}
                </time>
              )}
            </li>
          ))}
        </ul>
      )}

      <RefreshReading refresh={refresh} summary={refresh.data} />
    </>
  );
}
