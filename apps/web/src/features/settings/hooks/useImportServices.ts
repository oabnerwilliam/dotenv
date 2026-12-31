// A gravação põe a resposta da API no cache da lista e depois pede a lista de novo, que é a
// palavra final.
import { serviceImportResultSchema, type Service } from '@env/shared';
import { useMutation } from '@tanstack/react-query';
import { apiFetch } from '../../../lib/api';
import { withBody } from '../../../lib/mutations';
import { useProject } from '../../projects/hooks/useProject';
import { isStale } from '../utils/functions';
import { useSettingsCache } from './useSettingsCache';

/** Cadastra como serviços os repositórios escolhidos. `done` roda com o cache já gravado. */
export const useImportServices = (done: () => void) => {
  const { slug } = useProject();
  const cache = useSettingsCache<Service[]>('services');
  return useMutation({
    mutationFn: (repositories: string[]) =>
      apiFetch(
        `/projects/${slug}/import/services`,
        serviceImportResultSchema,
        withBody('POST', { repositories }),
      ),
    // Sem rede o envio deve falhar na hora, não ficar em pausa.
    networkMode: 'always',
    onSuccess: async ({ created }) => {
      await cache.write((list) => [...list, ...created]);
      done();
      cache.refresh();
    },
    onError: (error) => {
      if (isStale(error)) cache.refresh();
    },
  });
};
