import type { Project } from '@env/shared';
import { useCallback, useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router';
import { focusTitleOn } from '../../../lib/titleFocus';
import { useProject } from './useProject';
import { useProjects } from './useProjects';

export const useProjectPanel = () => {
  const project = useProject();
  const { data: projects } = useProjects();
  const navigate = useNavigate();
  const [action, setAction] = useState<'rename' | 'archive' | null>(null);
  const close = useCallback(() => setAction(null), []);
  const openRename = useCallback(() => setAction('rename'), []);
  const openArchive = useCallback(() => setAction('archive'), []);

  // Diz se a pessoa ainda está nesta tela quando a resposta do arquivamento chega.
  const onScreen = useRef(true);
  useEffect(() => {
    onScreen.current = true;
    return () => {
      onScreen.current = false;
    };
  }, []);

  const leaveArchived = useCallback(
    (remaining: Project[]) => {
      if (!onScreen.current) return;
      const next = remaining[0];
      // `replace`: o "Voltar" do navegador não leva ao arquivado. `flushSync`: a tela nova entra
      // antes de esta reagir à lista e mostrar "Projeto não encontrado".
      const destination = next ? `/p/${next.slug}` : '/';
      focusTitleOn(destination);
      void navigate(destination, { replace: true, flushSync: true });
    },
    [navigate],
  );

  return {
    project,
    isLast: projects?.length === 1,
    action,
    close,
    openRename,
    openArchive,
    leaveArchived,
  };
};
