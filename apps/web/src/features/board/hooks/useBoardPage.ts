import { ENVIRONMENT_LIMIT, type EnvStatus } from '@env/shared';
import { useQueryState } from 'nuqs';
import { useCallback, useEffect, useId, useMemo, useRef, useState } from 'react';
import { useLocation, useNavigate, useParams } from 'react-router';
import { useRescueFocus } from '../../../lib/useRescueFocus';
import { acaoParser, destaqueParser } from '../../../lib/urlState';
import { STATE_CHANGED_NOTICE } from '../../actions/useEnvironmentAction';
import { useProject } from '../../projects/ProjectScope';
import { FROM_CARD } from '../utils/constants';
import {
  findCardLink,
  revealColumn,
  toBoardColumns,
  withAcao,
  withoutAcao,
} from '../utils/functions';
import { useBoard } from './useBoard';

/** A lógica do `BoardPage`: os dados do board, o que está na URL, o foco, os avisos e os modais. */
export const useBoardPage = () => {
  const { name, slug } = useProject();
  const query = useBoard();
  const { data, isError, isFetching, fetchStatus, refetch } = query;
  const [highlighted, setHighlighted] = useQueryState('destaque', destaqueParser);
  const [action, setAction] = useQueryState('acao', acaoParser);
  const [creating, setCreating] = useState(false);
  // O aviso de que um ambiente mudou durante a decisão, para o leitor de tela e para a tela.
  const [changedNotice, setChangedNotice] = useState('');
  // O nome do último ambiente criado pelo "Novo", para o leitor de tela.
  const [createdName, setCreatedName] = useState<string>();

  const heading = useRef<HTMLHeadingElement>(null);
  const content = useRef<HTMLDivElement>(null);
  const columnsBox = useRef<HTMLDivElement>(null);
  // O elemento focado deixou de existir. O card que mudou de coluna é recriado: o foco vai ao
  // link do mesmo ambiente. Nos outros casos (arquivado, faixa que some), ao título.
  const rescueTarget = useCallback(
    (lost: Element) =>
      findCardLink(content.current, lost.getAttribute('data-env')) ?? heading.current,
    [],
  );
  const rescue = useRescueFocus(rescueTarget);

  const hasColumns = Boolean(data?.environments.length);
  // Vale o último dado carregado, mesmo que a atualização seguinte tenha falhado.
  const atLimit = Boolean(data && data.environments.length >= ENVIRONMENT_LIMIT);
  const limitId = useId();
  // No limite, o "Novo" aponta para a frase que diz por que não abre.
  const newBlockedBy = atLimit ? limitId : undefined;
  const columns = useMemo(
    () => toBoardColumns(data?.environments ?? [], highlighted),
    [data, highlighted],
  );
  const counts = useMemo(
    () => columns.map(({ status, environments }) => ({ status, count: environments.length })),
    [columns],
  );
  const retry = useMemo(
    () => ({ retrying: isFetching, onRetry: () => void refetch() }),
    [isFetching, refetch],
  );

  const { ambiente } = useParams();
  const { search, state } = useLocation();
  const navigate = useNavigate();
  const opened = useMemo(
    () => data?.environments.find((environment) => environment.slug === ambiente),
    [data, ambiente],
  );
  const openedId = opened?.id;
  // O ambiente do modal que está na tela, inclusive saindo (só `onExitComplete` o limpa), e se ele
  // tomou o lugar de outro.
  const [shown, setShown] = useState<{ id: string; swapped: boolean }>();
  if (opened && shown?.id !== opened.id) {
    setShown({ id: opened.id, swapped: shown !== undefined });
  }
  // Só depois de uma busca que deu certo: com o board em cache, o ambiente ainda pode chegar. Em
  // andamento, em pausa (`fetchStatus`) ou com falha, não dá para afirmar que ele não existe.
  const missing = Boolean(ambiente && data && !opened && fetchStatus === 'idle' && !isError);
  const [notFound, setNotFound] = useState(false);
  // Ajustes durante o desenho, como o React recomenda para estado que depende de outro.
  if (missing && !notFound) setNotFound(true);
  // Abrir um ambiente tira o aviso.
  if (opened && notFound) setNotFound(false);

  /** Troca o endereço pelo do board. */
  const goToBoard = useCallback(() => {
    // `replace`: voltar no histórico não cai de novo no endereço que ficou para trás.
    void navigate(
      { pathname: `/p/${slug}`, search: withoutAcao(search) },
      { replace: true, preventScrollReset: true },
    );
  }, [navigate, slug, search]);

  useEffect(() => {
    if (!missing) return;
    heading.current?.focus();
    goToBoard();
  }, [missing, goToBoard]);

  // Ao clicar num token ou abrir com `?destaque`. Uma atualização não rola de novo.
  useEffect(() => {
    if (highlighted && hasColumns && columnsBox.current) {
      revealColumn(columnsBox.current, highlighted);
    }
  }, [highlighted, hasColumns]);

  const changeHighlight = useCallback(
    (status: EnvStatus | null) => void setHighlighted(status),
    [setHighlighted],
  );
  const dismissNotFound = useCallback(() => setNotFound(false), []);

  const closeModal = useCallback(() => {
    setChangedNotice('');
    // Aberto por um card, a entrada anterior é o board. Por link direto, não há para onde voltar
    // dentro do app.
    if ((state as typeof FROM_CARD | null)?.fromCard) void navigate(-1);
    else goToBoard();
  }, [state, navigate, goToBoard]);
  const changeAction = useCallback(
    (next: typeof action) => {
      setChangedNotice('');
      void setAction(next, { history: 'replace' });
    },
    [setAction],
  );
  const handleChanged = useCallback(() => {
    void setAction(null, { history: 'replace' });
    // Esvaziado antes: o aviso repetido volta a ser anunciado.
    setCreatedName(undefined);
    setChangedNotice(STATE_CHANGED_NOTICE);
  }, [setAction]);
  const reloadOpened = useCallback(async () => {
    const { data: fresh } = await refetch();
    return fresh?.environments.find((environment) => environment.id === openedId);
  }, [refetch, openedId]);
  const focusOnClose = useCallback(
    () => findCardLink(content.current, openedId ?? null) ?? heading.current,
    [openedId],
  );
  const clearShown = useCallback(() => setShown(undefined), []);

  const openCreate = useCallback(() => {
    // Esvaziada, a linha volta a anunciar mesmo que o próximo nome repita o anterior.
    setCreatedName(undefined);
    setChangedNotice('');
    setCreating(true);
  }, []);
  const closeCreate = useCallback(() => setCreating(false), []);
  const handleSaved = useCallback((saved: { name: string }) => setCreatedName(saved.name), []);

  return {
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
    reserveSearch: withAcao(search, 'reservar'),
    showNotFound: notFound && !ambiente && !shown,
    dismissNotFound,
    createdName,
    changedNotice,
    opened,
    swapped: shown?.swapped,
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
  };
};
