import { Fragment } from 'react';
import { Outlet } from 'react-router';
import { PageEnter } from '../../../app/layout/PageEnter';
import { useProjectScope } from '../hooks/useProjectScope';
import { ProjectContext } from '../utils/context';
import { ProjectNotFound } from './ProjectNotFound';
import { ProjectsLoading } from './ProjectsLoading';

/**
 * Rota de `/p/:projeto`: acha o projeto do endereço na lista da equipe e o entrega às páginas
 * filhas. Quem mostra o carregando e a falha da primeira consulta é a casca (`AppShell`).
 */
export const ProjectScope = () => {
  const { slug, loaded, project, isFetching, vanished } = useProjectScope();

  if (!loaded) return null;
  if (!project) {
    // A lista está sendo atualizada: o projeto ainda pode aparecer.
    if (isFetching) return <ProjectsLoading />;
    return (
      <PageEnter>
        <ProjectNotFound slug={slug} vanished={vanished} />
      </PageEnter>
    );
  }

  return (
    <ProjectContext value={project}>
      {/* A `key` recria a página ao trocar de projeto: nada aberto num passa para o outro. */}
      <Fragment key={project.id}>
        <Outlet />
      </Fragment>
    </ProjectContext>
  );
};
