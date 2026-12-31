import { useQueryStates } from 'nuqs';
import { useCallback, useRef } from 'react';
import { historyParsers } from '../../../lib/urlState';
import { useProject } from '../../projects/hooks/useProject';
import type { FilterChanges } from '../utils/types';
import { useHistory } from './useHistory';

export const useHistoryPage = () => {
  const { slug } = useProject();
  const [filters, setFilters] = useQueryStates(historyParsers);
  const history = useHistory(filters);
  const heading = useRef<HTMLHeadingElement>(null);

  const changeFilters = useCallback(
    (changes: FilterChanges) => void setFilters(changes),
    [setFilters],
  );
  const clearFilters = useCallback(
    () => void setFilters({ ambiente: null, tipo: null }),
    [setFilters],
  );

  return {
    slug,
    filters,
    filtered: filters.ambiente !== null || filters.tipo !== null,
    history,
    heading,
    changeFilters,
    clearFilters,
  };
};
