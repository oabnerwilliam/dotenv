import {
  ENVIRONMENT_LIMIT,
  envStatusSchema,
  type EnvironmentView,
  type EnvStatus,
} from '@env/shared';
import { Info } from 'lucide-react';
import { AnimatePresence } from 'motion/react';
import { useQueryState } from 'nuqs';
import { Fragment, useEffect, useId, useRef, useState } from 'react';
import { Link, useLocation, useNavigate, useParams } from 'react-router';
import { PageHeader } from '../../app/layout/PageHeader';
import { EnvName } from '../../components/env/EnvName';
import { buttonClass } from '../../components/ui/buttonClass';
import { Prompt } from '../../components/ui/Button';
import { useRescueFocus } from '../../lib/useRescueFocus';
import { acaoParser, destaqueParser } from '../../lib/urlState';
import { STATE_CHANGED_NOTICE } from '../actions/useEnvironmentAction';
import { EnvModal } from '../environment/EnvModal';
import { useProject } from '../projects/ProjectScope';
import { EnvironmentModal } from '../settings/EnvironmentModal';
import { ENVIRONMENT_LIMIT_MESSAGE } from '../settings/environmentLimit';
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

/** O endereço sem `?acao`: o formulário de um ambiente não vai para outro nem sobrevive ao modal. */
function withoutAcao(search: string): string {
  const params = new URLSearchParams(search);
  params.delete('acao');
  const text = params.toString();
  return text ? `?${text}` : '';
}

/** O endereço com `?acao=<ação>`, mantendo o resto (como o destaque). */
function withAcao(search: string, acao: string): string {
  const params = new URLSearchParams(search);
  params.set('acao', acao);
  return `?${params.toString()}`;
}

/** Os ambientes de uma coluna, na ordem da API (por nome). */
const inStatus = (environments: EnvironmentView[], status: EnvStatus) =>
  environments.filter((environment) => environment.status === status);

/**
 * O board, em `/p/:projeto` e em `/p/:projeto/ambientes/:ambiente`, onde o modal do ambiente
 * abre por cima.
 */
export function BoardPage() {
  const { name, slug } = useProject();
  const board = useBoard();
  const [highlighted, setHighlighted] = useQueryState('destaque', destaqueParser);
  const [acao, setAcao] = useQueryState('acao', acaoParser);
  const [creating, setCreating] = useState(false);
  // O aviso de que um ambiente mudou durante a decisão, para o leitor de tela e para a tela.
  const [changedNotice, setChangedNotice] = useState('');
  // O nome do último ambiente criado pelo "Novo", para o leitor de tela.
  const [createdName, setCreatedName] = useState<string>();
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
  // Vale o último dado carregado, mesmo que a atualização seguinte tenha falhado.
  const atLimit = Boolean(data && data.environments.length >= ENVIRONMENT_LIMIT);
  const limitId = useId();

  const { ambiente } = useParams();
  const { search, state } = useLocation();
  const navigate = useNavigate();
  const opened = data?.environments.find((environment) => environment.slug === ambiente);
  // O ambiente do modal que está na tela, inclusive saindo (só `onExitComplete` o limpa), e se ele
  // tomou o lugar de outro.
  const [shown, setShown] = useState<{ id: string; swapped: boolean }>();
  if (opened && shown?.id !== opened.id) {
    setShown({ id: opened.id, swapped: shown !== undefined });
  }
  // O formulário só abre com o modal aberto.
  const editing = Boolean(opened) && acao === 'editar';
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
    void navigate(
      { pathname: `/p/${slug}`, search: withoutAcao(search) },
      { replace: true, preventScrollReset: true },
    );
  }, [missing, navigate, slug, search]);

  function closeModal() {
    setChangedNotice('');
    // Aberto por um card, a entrada anterior é o board. Por link direto, não há para onde voltar
    // dentro do app.
    if ((state as typeof FROM_CARD | null)?.fromCard) void navigate(-1);
    else {
      void navigate(
        { pathname: `/p/${slug}`, search: withoutAcao(search) },
        { replace: true, preventScrollReset: true },
      );
    }
  }

  // Ao clicar num token ou abrir com `?destaque`. Uma atualização não rola de novo.
  useEffect(() => {
    if (highlighted && hasColumns && columns.current) revealColumn(columns.current, highlighted);
  }, [highlighted, hasColumns]);

  const retry = { retrying: board.isFetching, onRetry: () => void board.refetch() };

  function openCreate() {
    // Esvaziada, a linha volta a anunciar mesmo que o próximo nome repita o anterior.
    setCreatedName(undefined);
    setChangedNotice('');
    setCreating(true);
  }

  return (
    <>
      {/* Fica em todos os estados: é o destino do foco quando o resto some. */}
      <PageHeader path={`~/projetos/${slug}`} title="Board" headingRef={heading} />
      {/* `contents`: a caixa só observa o foco, sem entrar no layout. */}
      <div ref={content} {...rescue} className="contents">
        {board.failedToLoad && <BoardLoadError {...retry} />}
        {data && board.isError && <BoardStale {...retry} />}
        {/* Espera o modal sair: atrás dele o alerta nasce escondido do leitor de tela. */}
        {notFound && !ambiente && !shown && (
          <EnvironmentNotFound onDismiss={() => setNotFound(false)} />
        )}
        {!data && !board.failedToLoad && <BoardLoading slug={slug} />}
        {data && !hasColumns && <BoardEmpty name={name} slug={slug} />}
        {data && hasColumns && (
          <>
            <StatusLine
              // O que uma conferência disse não vale para outro projeto.
              key={slug}
              slug={slug}
              counts={envStatusSchema.options.map((status) => ({
                status,
                count: inStatus(data.environments, status).length,
              }))}
              highlighted={highlighted}
              onHighlight={(status) => void setHighlighted(status)}
              query={board}
            />
            {/* Existe antes de ter texto, para o leitor de tela anunciar quando o limite chega.
                Vazia, o `-mt-5` anula o espaço que a página daria a ela. */}
            <p
              id={limitId}
              role="status"
              className="flex items-start gap-2 text-[13.5px] text-fg-muted empty:-mt-5"
            >
              {atLimit && (
                <>
                  <Info
                    aria-hidden="true"
                    size={14}
                    strokeWidth={1.8}
                    className="mt-[3px] shrink-0"
                  />
                  <span className="min-w-0">{ENVIRONMENT_LIMIT_MESSAGE}</span>
                </>
              )}
            </p>
            <BoardColumns ref={columns}>
              {envStatusSchema.options.map((status) => {
                const environments = inStatus(data.environments, status);
                return (
                  <EnvColumn
                    key={status}
                    status={status}
                    count={environments.length}
                    highlight={highlighted ? (highlighted === status ? 'on' : 'off') : undefined}
                    onNew={openCreate}
                    newBlockedBy={atLimit ? limitId : undefined}
                  >
                    {environments.map((env) => (
                      <EnvCard
                        key={env.id}
                        env={env}
                        actions={
                          env.status === 'livre' && (
                            <Link
                              to={{
                                pathname: `ambientes/${env.slug}`,
                                search: withAcao(search, 'reservar'),
                              }}
                              state={FROM_CARD}
                              preventScrollReset
                              aria-label={`Reservar ${env.name}`}
                              className={buttonClass({ variant: 'blue', size: 'sm' })}
                            >
                              <Prompt />
                              Reservar
                            </Link>
                          )
                        }
                      />
                    ))}
                  </EnvColumn>
                );
              })}
            </BoardColumns>
          </>
        )}
      </div>
      {/* Existe em todos os estados do board, vazia: o anúncio chega mesmo que a tela tenha mudado
          durante a criação. Na tela, quem mostra o resultado é o card novo. */}
      <p role="status" className={changedNotice ? 'px-1 text-[13.5px] text-fg-muted' : 'sr-only'}>
        {createdName !== undefined && (
          <>
            <EnvName name={createdName} size="inline" /> criado em Livres.
          </>
        )}
        {changedNotice}
      </p>
      {/* Fora da caixa que observa o foco: o que acontece no modal é com ele. */}
      {/* Segura o modal na tela enquanto ele sai. */}
      <AnimatePresence onExitComplete={() => setShown(undefined)}>
        {opened && (
          // Uma chave só: passar de um ambiente a outro troca o modal, sem deixar dois na tela.
          <Fragment key="ambiente">
            <EnvModal
              key={opened.id}
              environment={opened}
              swapped={shown?.swapped}
              stale={board.isError && <BoardStale {...retry} />}
              onClose={closeModal}
              editing={editing}
              // `replace`: abrir e fechar o formulário não enche o histórico.
              onEditingChange={(open) =>
                void setAcao(open ? 'editar' : null, { history: 'replace' })
              }
              action={
                acao === 'reservar' || acao === 'liberar' || acao === 'bloquear' ? acao : null
              }
              onActionChange={(next) => {
                setChangedNotice('');
                void setAcao(next, { history: 'replace' });
              }}
              onChanged={() => {
                void setAcao(null, { history: 'replace' });
                // Esvaziado antes: o aviso repetido volta a ser anunciado.
                setCreatedName(undefined);
                setChangedNotice(STATE_CHANGED_NOTICE);
              }}
              onReload={async () => {
                const { data: fresh } = await board.refetch();
                return fresh?.environments.find((environment) => environment.id === opened.id);
              }}
              focusOnClose={() => cardLink(opened.id) ?? heading.current}
            />
          </Fragment>
        )}
      </AnimatePresence>
      {/* Fora dos estados do board: o modal continua aberto se uma atualização mudar a tela. */}
      {creating && (
        <EnvironmentModal
          sectionHeading={heading}
          onClose={() => setCreating(false)}
          onSaved={(saved) => setCreatedName(saved.name)}
        />
      )}
    </>
  );
}
