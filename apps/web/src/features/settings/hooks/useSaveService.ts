// Cada gravação põe a resposta da API no cache da lista (a tela muda com ela) e depois pede a
// lista de novo, que é a palavra final.
import { serviceSchema, type Service, type ServiceInput, type ServiceUpdate } from '@env/shared';
import { useMutation } from '@tanstack/react-query';
import { apiFetch } from '../../../lib/api';
import { withBody } from '../../../lib/mutations';
import { isStale } from '../utils/functions';
import { useSettingsCache } from './useSettingsCache';

/**
 * Sem `id`, cria no fim da ordem; com ele, edita (e o envio leva a `version` que a pessoa viu).
 * `done` roda com o cache já gravado.
 */
export const useSaveService = (id: string | undefined, done: () => void) => {
  const cache = useSettingsCache<Service[]>('services');
  return useMutation({
    mutationFn: (input: ServiceInput | ServiceUpdate) =>
      id === undefined
        ? apiFetch(cache.path, serviceSchema, withBody('POST', input))
        : apiFetch(`${cache.path}/${id}`, serviceSchema, withBody('PATCH', input)),
    // Sem rede o envio deve falhar na hora, não ficar em pausa.
    networkMode: 'always',
    onSuccess: async (saved) => {
      await cache.write((list) =>
        list.some((service) => service.id === saved.id)
          ? list.map((service) => (service.id === saved.id ? saved : service))
          : [...list, saved],
      );
      done();
      cache.refresh();
    },
    onError: (error) => {
      if (isStale(error)) cache.refresh();
    },
  });
};
