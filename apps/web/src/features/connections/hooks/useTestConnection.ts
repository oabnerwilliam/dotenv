import { connectionViewSchema } from '@env/shared';
import { useMutation } from '@tanstack/react-query';
import { apiFetch } from '../../../lib/api';
import { isGone } from '../../../lib/mutations';
import { useConnectionsCache } from './useConnectionsCache';

/** Pede à API que teste o token na plataforma. A resposta traz o novo estado, que entra na lista. */
export const useTestConnection = (id: string) => {
  const cache = useConnectionsCache();
  return useMutation({
    mutationFn: () => apiFetch(`/connections/${id}/test`, connectionViewSchema, { method: 'POST' }),
    // Sem rede o envio deve falhar na hora, não ficar em pausa.
    networkMode: 'always',
    onSuccess: async (tested) => {
      await cache.write((list) =>
        list.map((connection) => (connection.id === tested.id ? tested : connection)),
      );
      cache.refresh();
    },
    onError: (error) => {
      if (isGone(error)) cache.refresh();
    },
  });
};
