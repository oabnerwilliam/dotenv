// A consulta de uma configuração do projeto (serviços, ambientes ou regras).
import { useQuery } from '@tanstack/react-query';
import type { ZodType } from 'zod';
import { apiFetch, isNotFound } from '../../../lib/api';
import { useSession } from '../../../lib/auth';
import type { Resource } from '../utils/types';
import { useSettingsCache } from './useSettingsCache';

export const useSettingsQuery = <T>(resource: Resource, schema: ZodType<T>) => {
  const { userId } = useSession();
  const { queryKey, path, refreshProjects } = useSettingsCache<T>(resource);

  const query = useQuery({
    queryKey,
    queryFn: async ({ signal }) => {
      try {
        return await apiFetch(path, schema, { signal });
      } catch (error) {
        // Numa consulta, o único 404 possível é o do projeto.
        if (isNotFound(error)) refreshProjects();
        throw error;
      }
    },
    enabled: userId !== null,
  });

  // `errorUpdateCount` continua acima de zero durante a nova tentativa, então a faixa de erro
  // fica na tela com o botão desativado.
  return { ...query, failedToLoad: !query.data && query.errorUpdateCount > 0 };
};
