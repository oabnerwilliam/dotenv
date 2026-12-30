import { useCallback, useMemo } from 'react';
import { useWatch } from 'react-hook-form';
import type { ChipOption } from '../../../components/ui/ChipCheckboxGroup';
import { statusChoiceView } from '../utils/functions';
import type { StatusChoiceProps } from '../utils/types';
import { useRulesStatuses } from './useRulesStatuses';

export const useStatusChoice = ({
  control,
  savedKey,
  canEdit,
}: Pick<StatusChoiceProps, 'control' | 'savedKey' | 'canEdit'>) => {
  const chosen = useWatch({ control, name: 'releaseStatuses' });
  const { data, isPending, isError, refetch } = useRulesStatuses(
    canEdit && savedKey !== '',
    savedKey,
  );
  const retry = useCallback(() => void refetch(), [refetch]);

  // O que foi escolhido e a plataforma não tem mais continua na lista, avisando.
  const list = useMemo(() => {
    const statuses = data?.statuses ?? [];
    const missing = chosen.filter((name) => !statuses.includes(name));
    const options: ChipOption[] = [
      ...statuses.map((value) => ({ value })),
      ...missing.map((value) => ({ value, missing: true })),
    ];
    return { options, missing, empty: statuses.length === 0 };
  }, [data, chosen]);

  return {
    chosen,
    view: statusChoiceView({ canEdit, savedKey, isPending, isError, data }),
    list,
    // Sem chips (lista ainda não veio), o título do grupo ainda diz o que se escolhe aqui.
    showTitle: !(data?.state === 'ok' && savedKey !== ''),
    retry,
  };
};
