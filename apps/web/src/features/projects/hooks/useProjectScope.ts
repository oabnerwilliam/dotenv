import { useMemo, useState } from 'react';
import { useParams } from 'react-router';
import { useProjects } from './useProjects';

export const useProjectScope = () => {
  const { projeto = '' } = useParams();
  const { data, isFetching } = useProjects();
  const project = useMemo(
    () => data?.find((candidate) => candidate.slug === projeto),
    [data, projeto],
  );
  // O último projeto que esteve na tela: se ele deixar a lista, a pessoa o estava usando.
  const [shown, setShown] = useState<string>();
  if (project && shown !== project.slug) setShown(project.slug);

  return {
    slug: projeto,
    loaded: data !== undefined,
    project,
    isFetching,
    vanished: shown === projeto,
  };
};
