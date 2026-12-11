import type { DeployReading, DeployReadingReason } from '@env/shared';
import { useRef, useState } from 'react';
import { Banner } from '../../components/ui/Banner';
import { Button } from '../../components/ui/Button';
import { Tag } from '../../components/ui/Tag';
import { useMember } from '../../lib/auth';
import { displayError } from '../../lib/mutations';
import { tempoRelativo } from '../../lib/tempo';
import { SettingsLink } from '../settings/SettingsLink';
import { SettingsPanel } from '../settings/SettingsPanel';
import { PanelStates } from '../settings/SettingsStates';
import { usePipelineNotice, useRefreshReading } from './usePipelineNotice';

// O que cada motivo de falha quer dizer, em palavras de quem usa a tela.
const REASON_TEXT: Record<DeployReadingReason, string> = {
  invalid_credential: 'A plataforma recusou o token da conexão.',
  no_access: 'O token não tem acesso a este repositório.',
  rate_limited: 'A plataforma atingiu o limite de requisições.',
  unavailable: 'Não foi possível falar com a plataforma.',
};

/**
 * O painel "Leitura do código" das Configurações: de onde o .env lê os deploys, serviço a
 * serviço. Usa a mesma consulta do aviso do pipeline; desde que cada painel tem a própria
 * subpágina (ADR 0008), mostra também o carregando e a falha dela.
 */
export function CodeReadingPanel() {
  const query = usePipelineNotice();
  const heading = useRef<HTMLHeadingElement>(null);

  return (
    <SettingsPanel page="leituras" headingRef={heading}>
      {() => (
        <>
          <PanelStates
            query={query}
            subject="as leituras do código"
            skeleton="rows"
            heading={heading}
          />
          {query.data && <ReadingBody reading={query.data.reading} />}
        </>
      )}
    </SettingsPanel>
  );
}

function ReadingBody({ reading }: { reading: DeployReading }) {
  const member = useMember();
  // Sem a sessão carregada (`member` vazio), não se afirma nada sobre o papel.
  const isAdmin = member?.role === 'admin';
  const refresh = useRefreshReading();
  // Uma referência, e não `isPending`: vale já no segundo clique de um clique duplo.
  const locked = useRef(false);
  const [done, setDone] = useState(false);

  function update() {
    if (locked.current) return;
    locked.current = true;
    setDone(false);
    refresh.mutate(undefined, {
      onSuccess: () => setDone(true),
      onSettled: () => {
        locked.current = false;
      },
    });
  }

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

      {isAdmin ? (
        <div className="flex flex-col gap-3">
          <div className="flex flex-wrap items-center gap-3">
            <Button variant="accent" size="sm" prompt disabled={refresh.isPending} onClick={update}>
              {refresh.isPending ? 'Atualizando…' : 'Atualizar agora'}
            </Button>
            <p role="status" className="text-[13px] text-fg-muted">
              {done ? 'Leitura atualizada.' : ''}
            </p>
          </div>
          {refresh.isError && (
            <Banner status="bloqueado" title="Não foi possível atualizar a leitura">
              {displayError(refresh.error).message}
            </Banner>
          )}
        </div>
      ) : member ? (
        <p className="text-[13px] text-fg-muted">
          Só administradores atualizam a leitura na hora. Ela também roda sozinha.
        </p>
      ) : null}
    </>
  );
}
