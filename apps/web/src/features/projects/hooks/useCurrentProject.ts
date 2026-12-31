import type { Project } from '@env/shared';
import { useMemo } from 'react';
import { useMatch } from 'react-router';
import { useProjects } from './useProjects';

/** O projeto do endereço aberto, se houver um e ele estiver na lista. */
export const useCurrentProject = (): Project | undefined => {
  const slug = useMatch('/p/:projeto/*')?.params.projeto;
  const { data } = useProjects();
  return useMemo(() => data?.find((project) => project.slug === slug), [data, slug]);
};
