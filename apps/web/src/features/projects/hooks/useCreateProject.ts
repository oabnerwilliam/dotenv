import { projectSchema, type CreateProjectInput, type Project } from '@env/shared';
import { useMutation } from '@tanstack/react-query';
import { apiFetch } from '../../../lib/api';
import { withBody } from '../../../lib/mutations';
import { isTaken, upsert } from '../utils/functions';
import { useProjectsCache } from './useProjectsCache';

/** `done` roda com o cache já gravado, mesmo que quem pediu tenha saído da tela. */
export const useCreateProject = (done: (project: Project) => void) => {
  const cache = useProjectsCache();
  return useMutation({
    mutationFn: (input: CreateProjectInput) =>
      apiFetch('/projects', projectSchema, withBody('POST', input)),
    // Sem rede o envio deve falhar na hora, não ficar em pausa.
    networkMode: 'always',
    onSuccess: async (project) => {
      await cache.write(upsert(project));
      done(project);
      cache.refresh();
    },
    onError: (error) => {
      if (isTaken(error)) cache.refresh();
    },
  });
};
