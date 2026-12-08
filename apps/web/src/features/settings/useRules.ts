import { rulesResponseSchema, type RulesResponse, type RulesUpdate } from '@env/shared';
import { useMutation } from '@tanstack/react-query';
import { apiFetch, isNotFound } from '../../lib/api';
import { withBody } from '../../lib/mutations';
import { useSettingsCache, useSettingsQuery } from './useSettingsResource';

/** As regras do projeto. */
export const useRules = () => useSettingsQuery('rules', rulesResponseSchema);

/** `done` recebe as regras como a API as gravou. O envio leva a `version` que a pessoa viu. */
export function useSaveRules(done: (saved: RulesResponse) => void) {
  const cache = useSettingsCache<RulesResponse>('rules');
  return useMutation({
    mutationFn: (input: RulesUpdate) =>
      apiFetch(cache.path, rulesResponseSchema, withBody('PUT', input)),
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
