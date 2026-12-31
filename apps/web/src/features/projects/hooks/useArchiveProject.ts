import { projectSchema, type Project } from '@env/shared';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { apiFetch } from '../../../lib/api';
import { useSession } from '../../../lib/auth';
import { queryKeys } from '../../../lib/queryKeys';
import { isGone } from '../utils/functions';
import { useProjectsCache } from './useProjectsCache';

/** `done` recebe os projetos que sobraram, mesmo que quem pediu tenha saído da tela. */
export const useArchiveProject = (slug: string, done: (remaining: Project[]) => void) => {
  const { userId } = useSession();
  const queryClient = useQueryClient();
  const cache = useProjectsCache();
  return useMutation({
    mutationFn: () => apiFetch(`/projects/${slug}/archive`, projectSchema, { method: 'POST' }),
    // Sem rede o envio deve falhar na hora, não ficar em pausa.
    networkMode: 'always',
    onSuccess: async (archived) => {
      await cache.write((list) => list.filter(({ id }) => id !== archived.id));
      done(queryClient.getQueryData<Project[]>(queryKeys.projects(userId)) ?? []);
      cache.refresh();
    },
    onError: (error) => {
      if (isGone(error)) cache.refresh();
    },
  });
};
