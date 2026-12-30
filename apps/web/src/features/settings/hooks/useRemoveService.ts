import { serviceSchema, type Service } from '@env/shared';
import { useMutation } from '@tanstack/react-query';
import { apiFetch } from '../../../lib/api';
import { isGone } from '../../../lib/mutations';
import { useSettingsCache } from './useSettingsCache';

export const useRemoveService = (id: string, done: () => void) => {
  const cache = useSettingsCache<Service[]>('services');
  return useMutation({
    mutationFn: () => apiFetch(`${cache.path}/${id}`, serviceSchema, { method: 'DELETE' }),
    // Sem rede o envio deve falhar na hora, não ficar em pausa.
    networkMode: 'always',
    onSuccess: async (removed) => {
      await cache.write((list) => list.filter((service) => service.id !== removed.id));
      done();
      cache.refresh();
    },
    onError: (error) => {
      if (isGone(error)) cache.refresh();
    },
  });
};
