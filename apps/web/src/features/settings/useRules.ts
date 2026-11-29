import { rulesSchema, type Rules } from '@env/shared';
import { useMutation } from '@tanstack/react-query';
import { apiFetch } from '../../lib/api';
import { withBody } from '../../lib/mutations';
import { isNotFound, useSettingsCache, useSettingsQuery } from './useSettingsResource';

/** As regras do projeto. */
export const useRules = () => useSettingsQuery('rules', rulesSchema);

/** `done` recebe as regras como a API as gravou. */
export function useSaveRules(done: (saved: Rules) => void) {
  const cache = useSettingsCache<Rules>('rules');
  return useMutation({
    mutationFn: (input: Rules) => apiFetch(cache.path, rulesSchema, withBody('PUT', input)),
    // Sem rede o envio deve falhar na hora, não ficar em pausa.
    networkMode: 'always',
    onSuccess: async (saved) => {
      await cache.write(() => saved);
      done(saved);
      cache.refresh();
    },
    onError: (error) => {
      if (isNotFound(error)) cache.refreshProjects();
    },
  });
}
