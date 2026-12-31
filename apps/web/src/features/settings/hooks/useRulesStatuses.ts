import { rulesStatusesSchema } from '@env/shared';
import { useQuery } from '@tanstack/react-query';
import { apiFetch } from '../../../lib/api';
import { useSession } from '../../../lib/auth';
import { queryKeys } from '../../../lib/queryKeys';
import { useProject } from '../../projects/hooks/useProject';

/**
 * Os status da plataforma de tarefas, para os chips da liberação automática. A API os busca pela
 * chave do projeto já gravada; a chave está na chave da consulta (`savedKey`) para a lista ser
 * pedida de novo quando as regras forem salvas com outra. Só pergunta com a regra ligada.
 */
export const useRulesStatuses = (enabled: boolean, savedKey: string) => {
  const { userId } = useSession();
  const { slug } = useProject();

  return useQuery({
    // Começa pela chave das regras: gravar as regras invalida a lista junto.
    queryKey: [...queryKeys.rules(userId, slug), 'statuses', savedKey] as const,
    queryFn: ({ signal }) =>
      apiFetch(`/projects/${slug}/rules/statuses`, rulesStatusesSchema, { signal }),
    enabled: enabled && userId !== null,
    // A plataforma pode mudar os status a qualquer hora: não vale um cache longo.
    staleTime: 30_000,
  });
};
