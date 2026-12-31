// A gravação põe a resposta da API no cache da lista e depois pede a lista de novo, que é a
// palavra final.
import { environmentImportResultSchema, type Environment } from '@env/shared';
import { useMutation } from '@tanstack/react-query';
import { apiFetch } from '../../../lib/api';
import { withBody } from '../../../lib/mutations';
import { useProject } from '../../projects/hooks/useProject';
import { byName, isStale } from '../utils/functions';
import type { EnvironmentChoice } from '../utils/types';
import { useSettingsCache } from './useSettingsCache';

/** Cadastra os ambientes escolhidos; o nome na plataforma vira também o "ambiente no pipeline". */
export const useImportEnvironments = (done: () => void) => {
  const { slug } = useProject();
  const cache = useSettingsCache<Environment[]>('environments');
  return useMutation({
    mutationFn: (choices: EnvironmentChoice[]) =>
      apiFetch(
        `/projects/${slug}/import/environments`,
        environmentImportResultSchema,
        withBody('POST', {
          items: choices.map(({ name, type }) => ({ name, type, pipelineEnvironment: name })),
        }),
      ),
    // Sem rede o envio deve falhar na hora, não ficar em pausa.
    networkMode: 'always',
    onSuccess: async ({ created }) => {
      await cache.write((list) => [...list, ...created].sort(byName));
      done();
      cache.refresh();
    },
    onError: (error) => {
      if (isStale(error)) cache.refresh();
    },
  });
};
