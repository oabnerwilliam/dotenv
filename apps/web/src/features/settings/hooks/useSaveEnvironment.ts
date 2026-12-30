// Cada gravação põe a resposta da API no cache da lista (a tela muda na hora) e depois pede a
// lista de novo, que é a palavra final.
import {
  environmentSchema,
  type Environment,
  type EnvironmentInput,
  type EnvironmentUpdate,
} from '@env/shared';
import { useMutation } from '@tanstack/react-query';
import { apiFetch } from '../../../lib/api';
import { withBody } from '../../../lib/mutations';
import { byName, isStale } from '../utils/functions';
import { useSettingsCache } from './useSettingsCache';

/**
 * Sem `slug`, cria; com ele, edita (e o envio leva a `version` que a pessoa viu). `done` recebe o
 * ambiente salvo, com o cache já gravado.
 */
export const useSaveEnvironment = (
  slug: string | undefined,
  done: (saved: Environment) => void,
) => {
  const cache = useSettingsCache<Environment[]>('environments');
  return useMutation({
    mutationFn: (input: EnvironmentInput | EnvironmentUpdate) =>
      slug === undefined
        ? apiFetch(cache.path, environmentSchema, withBody('POST', input))
        : apiFetch(`${cache.path}/${slug}`, environmentSchema, withBody('PATCH', input)),
    // Sem rede o envio deve falhar na hora, não ficar em pausa.
    networkMode: 'always',
    onSuccess: async (saved) => {
      await cache.write((list) =>
        [...list.filter(({ id }) => id !== saved.id), saved].sort(byName),
      );
      done(saved);
      cache.refresh();
    },
    onError: (error) => {
      // Aberto pelo board, é a consulta dele que descobre se o projeto sumiu.
      if (isStale(error)) cache.refresh();
    },
  });
};
