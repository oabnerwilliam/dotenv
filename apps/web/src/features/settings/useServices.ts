// Consultar, criar, editar, ordenar e remover serviços. Cada gravação põe a resposta da API no
// cache da lista (a tela muda com ela) e depois pede a lista de novo, que é a palavra final.
import {
  serviceListSchema,
  serviceSchema,
  type Service,
  type ServiceInput,
  type ServiceUpdate,
} from '@env/shared';
import { useMutation } from '@tanstack/react-query';
import { ApiError, apiFetch } from '../../lib/api';
import { isGone, withBody } from '../../lib/mutations';
import { useSettingsCache, useSettingsQuery } from './useSettingsResource';

/** Os serviços do projeto, na ordem escolhida pela equipe. */
export const useServices = () => useSettingsQuery('services', serviceListSchema);

/** 404 (outra pessoa removeu) ou 409 (nome repetido): a lista da tela está velha. */
const isStale = (error: unknown) =>
  error instanceof ApiError && (error.status === 404 || error.status === 409);

// `networkMode: 'always'`: sem rede o envio deve falhar na hora, não ficar em pausa.

/**
 * Sem `id`, cria no fim da ordem; com ele, edita (e o envio leva a `version` que a pessoa viu).
 * `done` roda com o cache já gravado.
 */
export function useSaveService(id: string | undefined, done: () => void) {
  const cache = useSettingsCache<Service[]>('services');
  return useMutation({
    mutationFn: (input: ServiceInput | ServiceUpdate) =>
      id === undefined
        ? apiFetch(cache.path, serviceSchema, withBody('POST', input))
        : apiFetch(`${cache.path}/${id}`, serviceSchema, withBody('PATCH', input)),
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
}

/** Grava a lista inteira na ordem nova. A tela só muda com a resposta. */
export function useOrderServices() {
  const cache = useSettingsCache<Service[]>('services');
  return useMutation({
    mutationFn: ({ ids }: { ids: string[]; movedId: string }) =>
      apiFetch(`${cache.path}/order`, serviceListSchema, withBody('PUT', { ids })),
    networkMode: 'always',
    onSuccess: async (ordered) => {
      await cache.write(() => ordered);
      cache.refresh();
    },
    onError: (error) => {
      if (isGone(error)) cache.refresh();
    },
  });
}

export function useRemoveService(id: string, done: () => void) {
  const cache = useSettingsCache<Service[]>('services');
  return useMutation({
    mutationFn: () => apiFetch(`${cache.path}/${id}`, serviceSchema, { method: 'DELETE' }),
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
}
