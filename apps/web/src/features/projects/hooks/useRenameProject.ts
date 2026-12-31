import { projectSchema, type Project, type UpdateProjectInput } from '@env/shared';
import { useMutation } from '@tanstack/react-query';
import { apiFetch } from '../../../lib/api';
import { withBody } from '../../../lib/mutations';
import { isGone, upsert } from '../utils/functions';
import { useProjectsCache } from './useProjectsCache';

/** `done` roda com o cache já gravado, mesmo que quem pediu tenha saído da tela. */
export const useRenameProject = (slug: string, done: (project: Project) => void) => {
  const cache = useProjectsCache();
  return useMutation({
    mutationFn: (input: UpdateProjectInput) =>
      apiFetch(`/projects/${slug}`, projectSchema, withBody('PATCH', input)),
    // Sem rede o envio deve falhar na hora, não ficar em pausa.
    networkMode: 'always',
    onSuccess: async (project) => {
      await cache.write(upsert(project));
      done(project);
      cache.refresh();
    },
    onError: (error) => {
      if (isGone(error)) cache.refresh();
    },
  });
};
