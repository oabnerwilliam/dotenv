import { useEffect, useMemo, useRef } from 'react';
import { useMember } from '../../../lib/auth';
import { defaultProject } from '../utils/functions';
import type { ProjectNotFoundProps } from '../utils/types';
import { useProjects } from './useProjects';

export const useProjectNotFound = ({ vanished }: Pick<ProjectNotFoundProps, 'vanished'>) => {
  const defaultSlug = useMember()?.defaultProjectSlug;
  const { data } = useProjects();
  const target = useMemo(() => defaultProject(data ?? [], defaultSlug), [data, defaultSlug]);
  const heading = useRef<HTMLHeadingElement>(null);

  // Só quando o foco foi junto com a tela antiga (um card, um modal): quem está na
  // nav ou no menu continua onde está.
  useEffect(() => {
    if (vanished && document.activeElement === document.body) heading.current?.focus();
  }, [vanished]);

  return { homePath: target ? `/p/${target.slug}` : '/', heading };
};
