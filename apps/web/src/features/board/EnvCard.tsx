import {
  ENV_TYPE_LABEL,
  RESERVED_DEPLOY_NOTICE,
  STATUS_LABEL,
  type EnvironmentView,
} from '@env/shared';
import { GitBranch, TriangleAlert } from 'lucide-react';
import { useId, type ReactNode } from 'react';
import { Link, useLocation } from 'react-router';
import { EnvName } from '../../components/env/EnvName';
import { Avatar } from '../../components/ui/Avatar';
import { NotInformed } from '../../components/ui/NotInformed';
import { Tag } from '../../components/ui/Tag';
import { dataHora, tempoRelativo } from '../../lib/tempo';
import { ConsistencyLabel } from './ConsistencyLabel';
import { DivergenceNote } from './DivergenceNote';
import { TicketNoticeLine } from './TicketNoticeLine';

/** Vai no `state` da navegação: fechar o modal aberto por um card é voltar no histórico. */
export const FROM_CARD = { fromCard: true };

type EnvCardProps = {
  env: EnvironmentView;
  /** Os botões do card (histórias de ação). Ficam por cima do link que cobre o card. */
  actions?: ReactNode;
};

export function EnvCard({ env, actions }: EnvCardProps) {
  const headingId = useId();
  // Leva o `?destaque` junto. O caminho é relativo à rota do board.
  const { search } = useLocation();
  const now = new Date();
  const { status, ticket, consistency, block, ticketNotice } = env;
  const branch = env.services.find(({ serviceId }) => serviceId === env.mainServiceId)?.branch;
  const hasTicket = Boolean(ticket?.key || ticket?.title);
  // Em livre e bloqueado, um ticket vazio não é informação que falte.
  const showTicket = hasTicket || status === 'reservado' || status === 'uso';
  const people = [
    { role: 'Dev', person: env.dev },
    { role: 'QA', person: env.qa },
  ].flatMap(({ role, person }) => (person ? [{ role, name: person.name }] : []));

  return (
    <article
      data-status={status}
      data-fall=""
      aria-labelledby={headingId}
      className="env-card flex min-w-0 flex-col gap-3.5 p-4"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 id={headingId} className="flex min-w-0">
          {/* `data-env`: o board acha o link do mesmo ambiente quando o card muda de coluna. */}
          <Link
            to={{ pathname: `ambientes/${env.slug}`, search }}
            state={FROM_CARD}
            // O modal abre por cima: o board fica onde está.
            preventScrollReset
            data-env={env.id}
            // Segunda ativação antes de o modal cobrir o card (clique duplo, Enter repetido): o
            // `Link` ainda compara com o endereço anterior e empilharia outra entrada igual. O
            // `window.location` já mudou.
            onClick={(event) => {
              if (window.location.pathname === event.currentTarget.pathname) event.preventDefault();
            }}
            className="card-link inline-flex min-h-11 max-w-full min-w-0 items-center rounded-sm"
          >
            <EnvName name={env.name} size="md" />
          </Link>
        </h3>
        <Tag>{ENV_TYPE_LABEL[env.type]}</Tag>
      </div>

      {/* Sem botões: o clique no card abre o modal, onde se responde. */}
      {env.reservedDeployAt && (
        <p className="flex items-start gap-2 rounded-sm border border-bloqueado/32 bg-bloqueado/10 px-3 py-2.5 text-[13px] leading-normal">
          <TriangleAlert
            aria-hidden="true"
            size={16}
            strokeWidth={1.8}
            className="mt-px shrink-0 text-bloqueado"
          />
          <span className="min-w-0">{RESERVED_DEPLOY_NOTICE}</span>
        </p>
      )}

      <dl className="grid grid-cols-[84px_minmax(0,1fr)] items-baseline gap-2">
        <Field label="Status">
          <span className="font-semibold text-(--status)">{STATUS_LABEL[status]}</span>
          {status === 'reservado' && (
            <span className="text-fg-muted">
              {' '}
              · {tempoRelativo(new Date(env.statusSince), now)}
            </span>
          )}
        </Field>
        {showTicket && (
          <Field label="Ticket">
            {hasTicket ? (
              <>
                {ticket?.title && <span className="font-mono font-bold">{ticket.title}</span>}
                {ticket?.key && (
                  <span className="text-fg-soft">
                    {ticket.title ? ' · ' : ''}
                    <span className="font-mono">{ticket.key}</span>
                  </span>
                )}
              </>
            ) : (
              <NotInformed />
            )}
          </Field>
        )}
        <Field label="Branch">
          {branch ? (
            <span title={branch} className="flex min-w-0 items-center gap-1.5 text-fg-soft">
              <GitBranch aria-hidden="true" size={14} strokeWidth={1.8} className="shrink-0" />
              <span className="truncate font-mono text-[13px]">{branch}</span>
            </span>
          ) : (
            <NotInformed />
          )}
        </Field>
        <Field label="Deploy">
          {env.lastDeployAt ? (
            <time dateTime={env.lastDeployAt} title={dataHora(new Date(env.lastDeployAt), now)}>
              {tempoRelativo(new Date(env.lastDeployAt), now)}
            </time>
          ) : (
            <NotInformed />
          )}
        </Field>
        {consistency && (
          <Field label="Serviços">
            <ConsistencyLabel consistency={consistency} />
          </Field>
        )}
      </dl>

      <DivergenceNote
        environment={env}
        className="text-[13px] leading-normal wrap-anywhere text-bloqueado"
      />

      {ticketNotice && (
        <TicketNoticeLine
          notice={ticketNotice}
          className="text-[13px] leading-normal wrap-anywhere text-bloqueado"
        />
      )}

      {status === 'bloqueado' && block && (
        <p className="flex items-start gap-2 rounded-sm border border-bloqueado/32 bg-bloqueado/10 px-3 py-2.5 text-[13px] leading-normal wrap-anywhere">
          <b aria-hidden="true" className="shrink-0 font-mono text-bloqueado">
            !
          </b>
          <span className="min-w-0">
            <span className="sr-only">Bloqueio: </span>
            {block.description}
          </span>
        </p>
      )}

      {people.length > 0 && (
        <ul
          aria-label="Pessoas"
          className="flex flex-wrap gap-x-5 gap-y-3 border-t border-dashed border-(--status)/45 pt-3"
        >
          {people.map(({ role, name }) => (
            <li key={role} className="flex min-w-0 items-center gap-2">
              <Avatar name={name} status={status} />
              <span className="flex min-w-0 flex-col">
                <span className="text-xs text-fg-muted">{role}</span>
                <span className="text-sm wrap-anywhere">{name}</span>
              </span>
            </li>
          ))}
        </ul>
      )}

      {actions && <div className="card-action flex flex-wrap gap-2">{actions}</div>}
    </article>
  );
}

function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <>
      <dt className="text-[13px] text-fg-muted">{label}:</dt>
      <dd className="min-w-0 text-sm wrap-anywhere">{children}</dd>
    </>
  );
}
