import type { EventType } from '@env/shared';
import { useCallback, useMemo } from 'react';
import { useEnvironments } from '../../settings/hooks/useEnvironments';
import { ALL } from '../utils/constants';
import type { HistoryFiltersProps, Periodo } from '../utils/types';

export const useHistoryFilters = ({
  ambiente,
  tipo,
  onChange,
}: Pick<HistoryFiltersProps, 'ambiente' | 'tipo' | 'onChange'>) => {
  const { data } = useEnvironments();

  const environmentOptions = useMemo(() => {
    const options = [
      { value: ALL, label: 'Todos' },
      ...(data ?? []).map(({ slug, name }) => ({ value: slug, label: name })),
    ];
    // Um endereço com um ambiente que não está na lista (arquivado, por exemplo) continua
    // mostrando o filtro que vale.
    if (ambiente && !options.some(({ value }) => value === ambiente)) {
      options.push({ value: ambiente, label: ambiente });
    }
    return options;
  }, [data, ambiente]);

  const changeEnvironment = useCallback(
    (value: string) => onChange({ ambiente: value === ALL ? null : value }),
    [onChange],
  );
  const changeType = useCallback(
    (value: string) => onChange({ tipo: value === ALL ? null : (value as EventType) }),
    [onChange],
  );
  const changePeriod = useCallback(
    (value: string) => onChange({ periodo: value as Periodo }),
    [onChange],
  );

  return {
    environmentValue: ambiente ?? ALL,
    typeValue: tipo ?? ALL,
    environmentOptions,
    changeEnvironment,
    changeType,
    changePeriod,
  };
};
