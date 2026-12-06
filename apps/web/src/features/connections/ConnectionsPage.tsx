import { CONNECTION_KIND_LABEL, CONNECTION_STATE_LABEL, type ConnectionView } from '@env/shared';
import { Trash2 } from 'lucide-react';
import { useRef, useState } from 'react';
import { PageHeader } from '../../app/layout/PageHeader';
import { Button } from '../../components/ui/Button';
import { Panel } from '../../components/ui/Panel';
import { useMember } from '../../lib/auth';
import { cn } from '../../lib/cn';
import { useRescueFocus } from '../../lib/useRescueFocus';
import { ConnectionModal } from './ConnectionModal';
import { ConnectionsError, ConnectionsLoading, ConnectionsStale } from './ConnectionsStates';
import { RemoveConnectionModal } from './RemoveConnectionModal';
import { displayError } from '../../lib/mutations';
import { useConnections, useProviders, useTestConnection } from './useConnections';

/** O modal aberto, com a conexão como estava no momento do clique. */
type Open = { kind: 'create' } | { kind: 'edit' | 'remove'; connection: ConnectionView };

const DATE = new Intl.DateTimeFormat('pt-BR', {
  day: '2-digit',
  month: '2-digit',
  year: 'numeric',
});

// Estado por texto e ponto de cor: nunca só por cor.
const DOT: Record<ConnectionView['state'], string> = {
  ok: 'bg-livre',
  unchecked: 'bg-fg-muted',
  invalid_credential: 'bg-uso',
  no_access: 'bg-uso',
  rate_limited: 'bg-bloqueado',
};

/** Conexões da equipe. Esconder as ações é só aparência: quem recusa é a API. */
export function ConnectionsPage() {
  const member = useMember();
  const query = useConnections();
  const heading = useRef<HTMLHeadingElement>(null);
  // Os modais ficam fora do painel: continuam abertos mesmo quando a linha de origem some.
  const [open, setOpen] = useState<Open | null>(null);
  const close = () => setOpen(null);
  const canManage = member?.role === 'admin';
  // Quem deixa de ser admin perde o modal, e ele não volta se o papel voltar.
  if (!canManage && open) close();

  // A linha com o foco saiu da lista: ele vai para o título.
  const rescueRow = useRescueFocus(() => heading.current);

  if (!member) return null;

  const { data } = query;
  const retry = { retrying: query.isFetching, onRetry: () => void query.refetch() };

  return (
    <>
      <PageHeader path="~/equipe/conexoes" title="Conexões" />
      {data && query.isError && <ConnectionsStale {...retry} />}
      {!data && query.failedToLoad && <ConnectionsError {...retry} />}
      {!data && !query.failedToLoad && <ConnectionsLoading />}
      {data && (
        <Panel title="Conexões da equipe" headingRef={heading} {...rescueRow}>
          {(headingId) => (
            <>
              <p className="text-sm leading-normal text-fg-soft">
                O .env só lê. Use um token com permissão mínima e somente leitura.
              </p>
              {canManage ? (
                <Button
                  variant="accent"
                  prompt
                  className="md:self-start"
                  onClick={() => setOpen({ kind: 'create' })}
                >
                  Nova conexão
                </Button>
              ) : (
                <p className="rounded-md border border-line-strong bg-surface px-3.5 py-3 text-[13.5px] text-fg-soft">
                  Só admins criam, editam e removem conexões.
                </p>
              )}
              {data.length === 0 ? (
                <p className="border-t border-line-subtle pt-4 text-sm text-fg-muted">
                  Nenhuma conexão ainda. Conecte a plataforma de código e a de tarefas para o .env
                  descobrir sozinho o que há em cada ambiente.
                </p>
              ) : (
                <ul aria-labelledby={headingId} className="flex flex-col">
                  {data.map((connection) => (
                    <Row
                      key={connection.id}
                      connection={connection}
                      manage={
                        canManage
                          ? {
                              onEdit: () => setOpen({ kind: 'edit', connection }),
                              onRemove: () => setOpen({ kind: 'remove', connection }),
                            }
                          : undefined
                      }
                    />
                  ))}
                </ul>
              )}
            </>
          )}
        </Panel>
      )}
      {(open?.kind === 'create' || open?.kind === 'edit') && (
        <ConnectionModal
          connection={open.kind === 'edit' ? open.connection : undefined}
          sectionHeading={heading}
          onClose={close}
        />
      )}
      {open?.kind === 'remove' && (
        <RemoveConnectionModal
          connection={open.connection}
          sectionHeading={heading}
          onClose={close}
        />
      )}
    </>
  );
}

type RowProps = {
  connection: ConnectionView;
  /** Só para admin: sem elas, a linha é só de leitura. */
  manage?: { onEdit: () => void; onRemove: () => void };
};

function Row({ connection, manage }: RowProps) {
  const { name, kind, providerName, baseUrl, state, lastCheckedAt } = connection;
  const test = useTestConnection(connection.id);
  // Sem a lista de plataformas (ainda carregando ou com erro), o teste fica indisponível.
  const providers = useProviders();
  const canTest = providers.data?.find((p) => p.id === connection.provider)?.canTest === true;

  return (
    <li className="flex min-h-[52px] flex-wrap items-center gap-x-4 gap-y-2 border-t border-line-subtle py-3 last:pb-0">
      <div className="flex min-w-0 flex-1 basis-full flex-col gap-1 md:basis-[260px]">
        <p className="text-sm font-semibold wrap-anywhere">{name}</p>
        <p className="text-[13px] wrap-anywhere text-fg-muted">
          {CONNECTION_KIND_LABEL[kind]} · {providerName}
          {baseUrl && (
            <>
              {' · '}
              <span className="font-mono">{baseUrl.replace(/^https:\/\//, '')}</span>
            </>
          )}
        </p>
        <p className="text-[13px] wrap-anywhere text-fg-muted">
          Token salvo
          {lastCheckedAt && (
            <>
              {' · verificada em '}
              <time dateTime={lastCheckedAt}>{DATE.format(new Date(lastCheckedAt))}</time>
            </>
          )}
        </p>
      </div>
      <span className="inline-flex shrink-0 items-center gap-1.5 text-[13px] text-fg-soft md:ml-auto">
        <span aria-hidden="true" className={cn('size-2 rounded-full', DOT[state])} />
        {CONNECTION_STATE_LABEL[state]}
      </span>
      {test.error && (
        <p role="alert" className="basis-full text-[13px] wrap-anywhere text-uso">
          {displayError(test.error).message}
        </p>
      )}
      {test.data && (
        <p role="status" className="sr-only">
          {name}: {CONNECTION_STATE_LABEL[test.data.state]}.
        </p>
      )}
      {manage && (
        <div className="flex w-full flex-wrap gap-2 md:w-auto md:justify-end">
          {/* Só `aria-disabled`: continua focável e explica. */}
          <Button
            variant="ghost"
            size="sm"
            aria-disabled={!canTest || test.isPending ? 'true' : undefined}
            aria-label={`Testar conexão ${name}`}
            title={canTest ? undefined : 'Em breve'}
            className="flex-auto md:flex-none"
            onClick={() => {
              if (canTest && !test.isPending) test.mutate();
            }}
          >
            {!canTest ? 'Testar (em breve)' : test.isPending ? 'Testando…' : 'Testar'}
          </Button>
          <Button
            variant="ghost"
            size="sm"
            aria-label={`Editar ${name}`}
            className="flex-auto md:flex-none"
            onClick={manage.onEdit}
          >
            Editar
          </Button>
          <Button
            variant="orange"
            size="sm"
            aria-label={`Remover ${name}`}
            className="flex-auto md:flex-none"
            onClick={manage.onRemove}
          >
            <Trash2 aria-hidden="true" size={16} strokeWidth={1.8} />
            Remover
          </Button>
        </div>
      )}
    </li>
  );
}
