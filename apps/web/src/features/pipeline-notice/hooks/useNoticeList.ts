import { useQueryState } from 'nuqs';
import { useCallback, useEffect, useState } from 'react';
import { avisosParser } from '../../../lib/urlState';
import { useRescueFocus } from '../../../lib/useRescueFocus';
import { rangeText } from '../utils/functions';
import type { NoticeListProps } from '../utils/types';
import { useDeployObservations } from './useDeployObservations';

export const useNoticeList = ({ headingRef }: Pick<NoticeListProps, 'headingRef'>) => {
  const [page, setPage] = useQueryState('avisos', avisosParser);
  const query = useDeployObservations(page);
  const { data, failedToLoad, isError, isFetching, isPlaceholderData, refetch } = query;
  const rescueTarget = useCallback(() => headingRef.current, [headingRef]);
  const rescueRetry = useRescueFocus(rescueTarget);

  // O total de páginas continua valendo quando uma falha, para a pessoa poder voltar.
  const [knownPages, setKnownPages] = useState(0);
  if (data && data.pages !== knownPages) setKnownPages(data.pages);
  const pages = data?.pages ?? knownPages;

  // Pedida além do fim, a API devolve a última: a URL passa a dizer a que está na tela. Só com
  // uma resposta que acabou de dar certo, e não com o que sobrou de antes.
  const settled = data && !isPlaceholderData && !isFetching && !isError;
  const redirect = settled && data.page !== page ? data : null;
  const { adopt } = query;
  useEffect(() => {
    if (!redirect) return;
    adopt(redirect);
    void setPage(redirect.page);
  }, [redirect, adopt, setPage]);

  const retry = useCallback(() => void refetch(), [refetch]);
  const goToPage = useCallback((next: number) => void setPage(next), [setPage]);

  const shown = failedToLoad ? undefined : data;

  return {
    failedToLoad,
    stale: !!shown && isError,
    loading: !data && !failedToLoad,
    fetching: isFetching,
    busy: isPlaceholderData && !failedToLoad,
    shown,
    range: shown && shown.total > 0 ? rangeText(shown) : '',
    page: Math.min(page, pages),
    pages,
    rescueRetry,
    retry,
    goToPage,
  };
};
