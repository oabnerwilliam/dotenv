import { Info } from 'lucide-react';
import { AnimatePresence } from 'motion/react';
import { Fragment } from 'react';
import { Link } from 'react-router';
import { PageHeader } from '../../../app/layout/PageHeader';
import { EnvName } from '../../../components/env/EnvName';
import { buttonClass } from '../../../components/ui/buttonClass';
import { Prompt } from '../../../components/ui/Button';
import { EnvModal } from '../../environment/ui/EnvModal';
import { EnvironmentModal } from '../../settings/components/EnvironmentModal';
import { ENVIRONMENT_LIMIT_MESSAGE } from '../../settings/utils/constants';
import { BoardColumns } from '../components/BoardColumns';
import { BoardEmpty } from '../components/BoardEmpty';
import { BoardLoadError } from '../components/BoardLoadError';
import { BoardLoading } from '../components/BoardLoading';
import { BoardStale } from '../components/BoardStale';
import { EnvCard } from '../components/EnvCard';
import { EnvColumn } from '../components/EnvColumn';
import { EnvironmentNotFound } from '../components/EnvironmentNotFound';
import { useBoardPage } from '../hooks/useBoardPage';
import { StatusLine } from '../components/StatusLine';
import { FROM_CARD } from '../utils/constants';

/**
 * O board, em `/p/:projeto` e em `/p/:projeto/ambientes/:ambiente`, onde o modal do ambiente
 * abre por cima.
 */
export const BoardPage = () => {
  const {
    name,
    slug,
    heading,
    content,
    columnsBox,
    rescue,
    data,
    query,
    retry,
    hasColumns,
    atLimit,
    limitId,
    newBlockedBy,
    columns,
    counts,
    highlighted,
    changeHighlight,
    reserveSearch,
    showNotFound,
    dismissNotFound,
    createdName,
    changedNotice,
    opened,
    swapped,
    action,
    closeModal,
    changeAction,
    handleChanged,
    reloadOpened,
    focusOnClose,
    clearShown,
    creating,
    openCreate,
    closeCreate,
    handleSaved,
  } = useBoardPage();

  return (
    <>
      {/* Fica em todos os estados: é o destino do foco quando o resto some. */}
      <PageHeader path={`~/projetos/${slug}`} title="Board" headingRef={heading} />
      {/* `contents`: a caixa só observa o foco, sem entrar no layout. */}
      <div ref={content} {...rescue} className="contents">
        {query.failedToLoad && <BoardLoadError {...retry} />}
        {data && query.isError && <BoardStale {...retry} />}
        {/* Espera o modal sair: atrás dele o alerta nasce escondido do leitor de tela. */}
        {showNotFound && <EnvironmentNotFound onDismiss={dismissNotFound} />}
        {!data && !query.failedToLoad && <BoardLoading slug={slug} />}
        {data && !hasColumns && <BoardEmpty name={name} slug={slug} />}
        {data && hasColumns && (
          <>
            <StatusLine
              // O que uma conferência disse não vale para outro projeto.
              key={slug}
              slug={slug}
              counts={counts}
              highlighted={highlighted}
              onHighlight={changeHighlight}
              query={query}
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
            <BoardColumns ref={columnsBox}>
              {columns.map(({ status, environments, highlight }) => (
                <EnvColumn
                  key={status}
                  status={status}
                  count={environments.length}
                  highlight={highlight}
                  onNew={openCreate}
                  newBlockedBy={newBlockedBy}
                >
                  {environments.map((env) => (
                    <EnvCard
                      key={env.id}
                      env={env}
                      actions={
                        env.status === 'livre' && (
                          <Link
                            to={{ pathname: `ambientes/${env.slug}`, search: reserveSearch }}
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
              ))}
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
      <AnimatePresence onExitComplete={clearShown}>
        {opened && (
          // Uma chave só: passar de um ambiente a outro troca o modal, sem deixar dois na tela.
          <Fragment key="ambiente">
            <EnvModal
              key={opened.id}
              environment={opened}
              swapped={swapped}
              stale={query.isError && <BoardStale {...retry} />}
              onClose={closeModal}
              action={action}
              onActionChange={changeAction}
              onChanged={handleChanged}
              onReload={reloadOpened}
              focusOnClose={focusOnClose}
            />
          </Fragment>
        )}
      </AnimatePresence>
      {/* Fora dos estados do board: o modal continua aberto se uma atualização mudar a tela. */}
      {creating && (
        <EnvironmentModal sectionHeading={heading} onClose={closeCreate} onSaved={handleSaved} />
      )}
    </>
  );
};
