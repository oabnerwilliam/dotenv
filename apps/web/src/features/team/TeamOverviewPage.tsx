import { CONNECTION_KIND_LABEL, type ConnectionView, type Members } from '@env/shared';
import { ArrowRight, TriangleAlert } from 'lucide-react';
import type { ReactNode } from 'react';
import { Link } from 'react-router';
import { PageHeader } from '../../app/layout/PageHeader';
import { buttonClass } from '../../components/ui/buttonClass';
import { Panel } from '../../components/ui/Panel';
import { RetryButton } from '../../components/ui/RetryButton';
import { Skeleton } from '../../components/ui/Skeleton';
import { useMember } from '../../lib/auth';
import { ConnectionState } from '../connections/components/ConnectionState';
import { useConnections } from '../connections/hooks/useConnections';
import { useMembers } from '../members/hooks/useMembers';
import { LeaveTeamPanel } from './LeaveTeamPanel';
import { VisibilityPanel } from './VisibilityPanel';

/** "1 pessoa", "3 pessoas": o número com a palavra no singular ou no plural. */
const count = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

/**
 * A página da equipe: o nome, o endereço e um resumo de Membros e Conexões, com atalhos, mais
 * a visibilidade na busca (só admin muda) e a saída da equipe.
 */
export function TeamOverviewPage() {
  const member = useMember();
  if (!member) return null;
  const { team } = member;

  return (
    <>
      <PageHeader path="~/equipe" title={team.name} />
      <dl className="flex flex-wrap gap-x-2 gap-y-1 text-[13px]">
        <dt className="text-fg-muted">Endereço</dt>
        <dd className="font-mono text-fg-soft">{team.slug}</dd>
      </dl>
      <div className="flex w-full max-w-[1000px] flex-col gap-5 md:grid md:grid-cols-2">
        <MembersSummary />
        <ConnectionsSummary />
        <VisibilityPanel />
        <LeaveTeamPanel />
      </div>
    </>
  );
}

/** Uma consulta que alimenta um painel: os dados, ou carregando, ou a falha sem dados. */
type Summary<T> = {
  data: T | undefined;
  failedToLoad: boolean;
  isFetching: boolean;
  refetch: () => unknown;
};

/**
 * O painel com um resumo e o atalho para a página. Cada um cuida do próprio carregando e da
 * própria falha, e o atalho funciona em qualquer estado.
 */
function SummaryPanel<T>({
  title,
  loadingText,
  query,
  link,
  children,
}: {
  title: string;
  /** O texto do carregando, para o leitor de tela. */
  loadingText: string;
  query: Summary<T>;
  link: { to: string; label: string };
  children: (data: T, headingId: string) => ReactNode;
}) {
  const { data, failedToLoad } = query;

  return (
    <Panel title={title}>
      {(headingId) => (
        <>
          {data !== undefined && children(data, headingId)}
          {data === undefined && !failedToLoad && (
            <div role="status" aria-busy="true" className="flex flex-col gap-2.5">
              <span className="sr-only">{loadingText}</span>
              <Skeleton className="h-3.5 w-[45%]" />
              <Skeleton className="h-3 w-[35%]" />
            </div>
          )}
          {data === undefined && failedToLoad && (
            <div className="flex flex-wrap items-center gap-x-3 gap-y-2 text-[13.5px] text-fg-soft">
              <TriangleAlert
                aria-hidden="true"
                size={16}
                strokeWidth={1.8}
                className="shrink-0 text-bloqueado"
              />
              <span>Não foi possível carregar o resumo.</span>
              <RetryButton retrying={query.isFetching} onRetry={() => void query.refetch()} />
            </div>
          )}
          <Link
            to={link.to}
            className={buttonClass({ variant: 'ghost', size: 'sm', className: 'self-start' })}
          >
            {link.label}
            <ArrowRight aria-hidden="true" size={16} strokeWidth={1.8} />
          </Link>
        </>
      )}
    </Panel>
  );
}

function MembersSummary() {
  return (
    <SummaryPanel
      title="Membros"
      loadingText="Carregando membros"
      query={useMembers()}
      link={{ to: '/equipe/membros', label: 'Ver membros' }}
    >
      {({ members, invites }: Members) => {
        const admins = members.filter(({ role }) => role === 'admin').length;
        return (
          <div className="flex flex-col gap-1.5">
            <p className="text-sm text-fg">
              {count(members.length, 'pessoa', 'pessoas')} · {count(admins, 'admin', 'admins')}
            </p>
            <p className="text-[13.5px] text-fg-muted">
              {invites.length === 0
                ? 'Nenhum convite pendente'
                : count(invites.length, 'convite pendente', 'convites pendentes')}
            </p>
          </div>
        );
      }}
    </SummaryPanel>
  );
}

function ConnectionsSummary() {
  return (
    <SummaryPanel
      title="Conexões"
      loadingText="Carregando conexões"
      query={useConnections()}
      link={{ to: '/equipe/conexoes', label: 'Ver conexões' }}
    >
      {(connections: ConnectionView[], headingId) =>
        connections.length === 0 ? (
          <p className="text-[13.5px] text-fg-muted">Nenhuma conexão ainda.</p>
        ) : (
          <ul aria-labelledby={headingId} className="flex flex-col">
            {connections.map(({ id, name, kind, providerName, state }) => (
              <li
                key={id}
                className="flex min-h-13 flex-wrap items-center gap-x-4 gap-y-1 border-t border-line-subtle py-2.5"
              >
                <div className="flex min-w-0 flex-1 basis-55 flex-col gap-0.5">
                  <p className="text-sm font-semibold wrap-anywhere">{name}</p>
                  <p className="text-[13px] wrap-anywhere text-fg-muted">
                    {CONNECTION_KIND_LABEL[kind]} · {providerName}
                  </p>
                </div>
                <ConnectionState state={state} />
              </li>
            ))}
          </ul>
        )
      }
    </SummaryPanel>
  );
}
