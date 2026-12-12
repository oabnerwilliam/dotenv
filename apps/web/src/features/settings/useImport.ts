// Importar da plataforma: a sugestão de ambientes (lida na hora) e as duas gravações. Cada gravação
// põe a resposta da API no cache da lista e depois pede a lista de novo, que é a palavra final.
import {
  environmentImportResultSchema,
  environmentSuggestionsSchema,
  serviceImportResultSchema,
  type Environment,
  type EnvType,
  type Service,
} from '@env/shared';
import { useMutation, useQuery } from '@tanstack/react-query';
import { ApiError, apiFetch, SLOW_REQUEST_TIMEOUT_MS } from '../../lib/api';
import { useSession } from '../../lib/auth';
import { withBody } from '../../lib/mutations';
import { queryKeys } from '../../lib/queryKeys';
import { useProject } from '../projects/ProjectScope';
import { useSettingsCache } from './useSettingsResource';

// A mesma ordem da API: por nome, nas regras do português.
const byName = (a: Environment, b: Environment) => a.name.localeCompare(b.name, 'pt-BR');

/** 404 (projeto sumiu) ou 409 (conexão, nome ou limite): as listas da tela estão velhas. */
const isStale = (error: unknown) =>
  error instanceof ApiError && (error.status === 404 || error.status === 409);

/** Os ambientes que a plataforma tem nos repositórios dos serviços. Sempre lidos na abertura. */
export function useEnvironmentSuggestions() {
  const { userId } = useSession();
  const { slug } = useProject();
  return useQuery({
    queryKey: queryKeys.importEnvironments(userId, slug),
    queryFn: ({ signal }) =>
      apiFetch(`/projects/${slug}/import/environments`, environmentSuggestionsSchema, {
        signal,
        // A API lê os repositórios em lotes, e uma plataforma lenta passa dos 30 s.
        timeoutMs: SLOW_REQUEST_TIMEOUT_MS,
      }),
    enabled: userId !== null,
    // A plataforma pode ter mudado, e cada leitura gasta requisições dela: nada de cache nem de
    // nova tentativa automática (o botão "Tentar de novo" decide).
    gcTime: 0,
    staleTime: 0,
    retry: false,
  });
}

// `networkMode: 'always'`: sem rede o envio deve falhar na hora, não ficar em pausa.

/** Cadastra como serviços os repositórios escolhidos. `done` roda com o cache já gravado. */
export function useImportServices(done: () => void) {
  const { slug } = useProject();
  const cache = useSettingsCache<Service[]>('services');
  return useMutation({
    mutationFn: (repositories: string[]) =>
      apiFetch(
        `/projects/${slug}/import/services`,
        serviceImportResultSchema,
        withBody('POST', { repositories }),
      ),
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
}

export type EnvironmentChoice = { name: string; type: EnvType };

/** Cadastra os ambientes escolhidos; o nome na plataforma vira também o "ambiente no pipeline". */
export function useImportEnvironments(done: () => void) {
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
}
