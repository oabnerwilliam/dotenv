import { serviceListSchema, type Service } from '@env/shared';
import { useMutation } from '@tanstack/react-query';
import { apiFetch } from '../../../lib/api';
import { isGone, withBody } from '../../../lib/mutations';
import { useSettingsCache } from './useSettingsCache';

/** Grava a lista inteira na ordem nova. A tela só muda com a resposta. */
export const useOrderServices = () => {
  const cache = useSettingsCache<Service[]>('services');
  return useMutation({
    mutationFn: ({ ids }: { ids: string[]; movedId: string }) =>
      apiFetch(`${cache.path}/order`, serviceListSchema, withBody('PUT', { ids })),
    // Sem rede o envio deve falhar na hora, não ficar em pausa.
    networkMode: 'always',
    onSuccess: async (ordered) => {
      await cache.write(() => ordered);
      cache.refresh();
    },
    onError: (error) => {
      if (isGone(error)) cache.refresh();
    },
  });
};
