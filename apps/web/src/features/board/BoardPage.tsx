import { envStatusSchema, type EnvironmentView, type EnvStatus } from '@env/shared';
import { useQueryState } from 'nuqs';
import { useEffect, useRef, useState } from 'react';
import { useLocation, useNavigate, useParams } from 'react-router';
import { PageHeader } from '../../app/layout/PageHeader';
import { useRescueFocus } from '../../lib/useRescueFocus';
import { destaqueParser } from '../../lib/urlState';
import { EnvironmentDrawer } from '../environment/EnvironmentDrawer';
import { useProject } from '../projects/ProjectScope';
import { EnvironmentModal } from '../settings/EnvironmentModal';
import {
  BoardEmpty,
  BoardLoadError,
  BoardLoading,
  BoardStale,
  EnvironmentNotFound,
} from './BoardStates';
import { EnvCard, FROM_CARD } from './EnvCard';
import { BoardColumns, EnvColumn, revealColumn } from './EnvColumn';
import { StatusLine } from './StatusLine';
import { useBoard } from './useBoard';

/** Os ambientes de uma coluna, na ordem da API (por nome). */
const inStatus = (environments: EnvironmentView[], status: EnvStatus) =>
  environments.filter((environment) => environment.status === status);

/**
 * O board, em `/p/:projeto` e em `/p/:projeto/ambientes/:ambiente`, onde o drawer do ambiente
 * abre por cima.
 */
export function BoardPage() {
  const { name, slug } = useProject();
  const board = useBoard();
  const [highlighted, setHighlighted] = useQueryState('destaque', destaqueParser);
  const [creating, setCreating] = useState(false);
  const heading = useRef<HTMLHeadingElement>(null);
  const content = useRef<HTMLDivElement>(null);
  const columns = useRef<HTMLDivElement>(null);
  const cardLink = (id: string | null) =>
    Array.from(content.current?.querySelectorAll<HTMLElement>('[data-env]') ?? []).find(
      (link) => link.dataset.env === id,
    );
  // O elemento focado deixou de existir. O card que mudou de coluna é recriado: o foco vai ao
  // link do mesmo ambiente. Nos outros casos (arquivado, faixa que some), ao título.
  const rescue = useRescueFocus(
    (lost) => cardLink(lost.getAttribute('data-env')) ?? heading.current,
  );
  const { data } = board;
  const hasColumns = Boolean(data?.environments.length);

  const { ambiente } = useParams();
  const { search, state } = useLocation();
  const navigate = useNavigate();
  const opened = data?.environments.find((environment) => environment.slug === ambiente);
  // Só depois de uma busca que deu certo: com o board em cache, o ambiente ainda pode chegar. Em
  // andamento, em pausa (`fetchStatus`) ou com falha, não dá para afirmar que ele não existe.
  const missing = Boolean(
    ambiente && data && !opened && board.fetchStatus === 'idle' && !board.isError,
  );
  const [notFound, setNotFound] = useState(false);
  // Ajustes durante o desenho, como o React recomenda para estado que depende de outro.
  if (missing && !notFound) setNotFound(true);
  // Abrir um ambiente tira o aviso.
  if (opened && notFound) setNotFound(false);

  useEffect(() => {
    if (!missing) return;
    heading.current?.focus();
    // `replace`: voltar no histórico não cai de novo no endereço errado.
    void navigate({ pathname: `/p/${slug}`, search }, { replace: true });
  }, [missing, navigate, slug, search]);

  function closeDrawer() {
    // Aberto por um card, a entrada anterior é o board. Por link direto, não há para onde voltar
    // dentro do app.
    if ((state as typeof FROM_CARD | null)?.fromCard) void navigate(-1);
    else void navigate({ pathname: `/p/${slug}`, search }, { replace: true });
  }

  // Ao clicar num token ou abrir com `?destaque`. Uma atualização não rola de novo.
  useEffect(() => {
    if (highlighted && hasColumns && columns.current) revealColumn(columns.current, highlighted);
  }, [highlighted, hasColumns]);

  const retry = { retrying: board.isFetching, onRetry: () => void board.refetch() };

  return (
    <>
      {/* Fica em todos os estados: é o destino do foco quando o resto some. */}
      <PageHeader path={`~/projetos/${slug}`} title="Board" headingRef={heading} />
      {/* `contents`: a caixa só observa o foco, sem entrar no layout. */}
      <div ref={content} {...rescue} className="contents">
        {board.failedToLoad && <BoardLoadError {...retry} />}
        {data && board.isError && <BoardStale {...retry} />}
        {notFound && !ambiente && <EnvironmentNotFound onDismiss={() => setNotFound(false)} />}
        {!data && !board.failedToLoad && <BoardLoading slug={slug} />}
        {data && !hasColumns && <BoardEmpty name={name} slug={slug} />}
        {data && hasColumns && (
          <>
            <StatusLine
              slug={slug}
              counts={envStatusSchema.options.map((status) => ({
                status,
                count: inStatus(data.environments, status).length,
              }))}
              highlighted={highlighted}
              onHighlight={(status) => void setHighlighted(status)}
              query={board}
            />
            <BoardColumns ref={columns}>
              {envStatusSchema.options.map((status) => {
                const environments = inStatus(data.environments, status);
                return (
                  <EnvColumn
                    key={status}
                    status={status}
                    count={environments.length}
                    highlight={highlighted ? (highlighted === status ? 'on' : 'off') : undefined}
                    onNew={() => setCreating(true)}
                  >
                    {environments.map((env) => (
                      <EnvCard key={env.id} env={env} />
                    ))}
                  </EnvColumn>
                );
              })}
            </BoardColumns>
          </>
        )}
      </div>
      {/* Fora da caixa que observa o foco: o que acontece no drawer é com ele. */}
      {opened && (
        <EnvironmentDrawer
          key={opened.id}
          environment={opened}
          stale={board.isError && <BoardStale {...retry} />}
          onClose={closeDrawer}
          focusOnClose={() => cardLink(opened.id) ?? heading.current}
        />
      )}
      {/* Fora dos estados do board: o modal continua aberto se uma atualização mudar a tela. */}
      {creating && <EnvironmentModal sectionHeading={heading} onClose={() => setCreating(false)} />}
    </>
  );
}
