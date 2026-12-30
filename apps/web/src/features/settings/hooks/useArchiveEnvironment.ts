import { environmentSchema, type Environment } from '@env/shared';
import { useMutation } from '@tanstack/react-query';
import { apiFetch } from '../../../lib/api';
import { isGone } from '../../../lib/mutations';
import { useSettingsCache } from './useSettingsCache';

export const useArchiveEnvironment = (slug: string, done: () => void) => {
  const cache = useSettingsCache<Environment[]>('environments');
  return useMutation({
    mutationFn: () =>
      apiFetch(`${cache.path}/${slug}/archive`, environmentSchema, { method: 'POST' }),
    // Sem rede o envio deve falhar na hora, não ficar em pausa.
    networkMode: 'always',
    onSuccess: async (archived) => {
      await cache.write((list) => list.filter(({ id }) => id !== archived.id));
      done();
      cache.refresh();
    },
    onError: (error) => {
      if (isGone(error)) cache.refresh();
    },
  });
};
