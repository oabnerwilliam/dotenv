import type { Project } from '@env/shared';
import { useContext } from 'react';
import { ProjectContext } from '../utils/context';

/** O projeto da página. Só vale dentro das rotas de `/p/:projeto`. */
export const useProject = (): Project => {
  const project = useContext(ProjectContext);
  if (!project) throw new Error('useProject precisa estar dentro do ProjectScope.');
  return project;
};
