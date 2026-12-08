// Consultar, criar, editar e arquivar ambientes. Cada gravação põe a resposta da API no cache da
// lista (a tela muda na hora) e depois pede a lista de novo, que é a palavra final.
import {
  environmentListSchema,
  environmentSchema,
  type Environment,
  type EnvironmentInput,
  type EnvironmentUpdate,
} from '@env/shared';
import { useMutation } from '@tanstack/react-query';
import { ApiError, apiFetch } from '../../lib/api';
import { isGone, withBody } from '../../lib/mutations';
import { useSettingsCache, useSettingsQuery } from './useSettingsResource';

/** Os ambientes ativos do projeto, na ordem da API (por nome). */
export const useEnvironments = () => useSettingsQuery('environments', environmentListSchema);

// A mesma ordem da API: por nome, nas regras do português.
const byName = (a: Environment, b: Environment) => a.name.localeCompare(b.name, 'pt-BR');

/** 404 (outra pessoa arquivou) ou 409 (nome repetido): a lista da tela está velha. */
const isStale = (error: unknown) =>
  error instanceof ApiError && (error.status === 404 || error.status === 409);

// `networkMode: 'always'`: sem rede o envio deve falhar na hora, não ficar em pausa.

/**
 * Sem `slug`, cria; com ele, edita (e o envio leva a `version` que a pessoa viu). `done` recebe o
 * ambiente salvo, com o cache já gravado.
 */
export function useSaveEnvironment(slug: string | undefined, done: (saved: Environment) => void) {
  const cache = useSettingsCache<Environment[]>('environments');
  return useMutation({
    mutationFn: (input: EnvironmentInput | EnvironmentUpdate) =>
      slug === undefined
        ? apiFetch(cache.path, environmentSchema, withBody('POST', input))
        : apiFetch(`${cache.path}/${slug}`, environmentSchema, withBody('PATCH', input)),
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
}

export function useArchiveEnvironment(slug: string, done: () => void) {
  const cache = useSettingsCache<Environment[]>('environments');
  return useMutation({
    mutationFn: () =>
      apiFetch(`${cache.path}/${slug}/archive`, environmentSchema, { method: 'POST' }),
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
}
