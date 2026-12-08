import { useRef, type ReactNode } from 'react';
import { useMatch } from 'react-router';
import {
  ProjectsError,
  ProjectsLoading,
  ProjectsStale,
} from '../../features/projects/ProjectsStates';
import { useCurrentProject, useProjects } from '../../features/projects/useProjects';
import { useMember } from '../../lib/auth';
import { useAccountNotice } from '../../lib/useAccountNotice';
import { useRescueFocus } from '../../lib/useRescueFocus';
import { AccountNotice } from './AccountNotice';
import { SubmitFailureNotice } from './SubmitFailureNotice';
import { SideNav } from './SideNav';
import { TopNav } from './TopNav';

/**
 * A moldura das telas de membro: nav no topo, menu lateral e conteúdo. Não depende de haver um
 * projeto aberto. O conteúdo só aparece depois que a lista de projetos chega, menos nas páginas
 * que não usam a lista (membros).
 */
export function AppShell({ children }: { children: ReactNode }) {
  const member = useMember();
  const projects = useProjects();
  const current = useCurrentProject();
  // As páginas de membros e de conexões são da equipe: aparece mesmo sem a lista de projetos, e já tem o `h1` dela.
  const onMembers = useMatch('/equipe/membros') !== null;
  const onConnections = useMatch('/equipe/conexoes') !== null;
  const standalone = onMembers || onConnections;
  // A nav e o menu lateral são irmãos: a referência do botão passa por aqui.
  const menuButton = useRef<HTMLButtonElement>(null);
  // Uma faixa sumiu com o foco nela (a nova tentativa deu certo, o aviso foi fechado): ele vai
  // para o título da página. Só um `h1` que aceite foco: o do carregamento não aceita, e a
  // conferência se repete até o da página aparecer.
  const content = useRef<HTMLDivElement>(null);
  const rescueBanner = useRescueFocus(
    () => content.current?.querySelector<HTMLElement>('h1[tabindex]') ?? null,
  );
  // Fechar o aviso precisa redesenhar a casca, para o foco ser conferido.
  useAccountNotice((state) => state.visible);
  if (!member) return null;

  const retry = { retrying: projects.isFetching, onRetry: () => void projects.refetch() };

  return (
    <div className="flex min-h-dvh flex-col">
      <div aria-hidden="true" className="scanline" />
      <div aria-hidden="true" className="accent-line" />
      <TopNav
        member={member}
        projects={projects.data}
        failed={projects.failedToLoad}
        current={current}
        menuButtonRef={menuButton}
      />
      <div className="flex flex-1 flex-col md:flex-row">
        <SideNav
          menuButtonRef={menuButton}
          team={member.team}
          projects={projects.data}
          failed={projects.failedToLoad}
          current={current}
        />
        <main className="min-w-0 flex-1 px-4 pt-5 pb-12 md:px-6">
          <div ref={content} className="mx-auto flex w-full max-w-content flex-col gap-5">
            {/* `contents`: a caixa só observa o foco, sem entrar no layout. */}
            <div {...rescueBanner} className="contents">
              <AccountNotice />
              <SubmitFailureNotice />
              {projects.data && projects.isError && <ProjectsStale {...retry} />}
              {!projects.data && projects.failedToLoad && (
                <ProjectsError {...retry} pageHasTitle={standalone} />
              )}
            </div>
            {(projects.data || standalone) && children}
            {!projects.data && !projects.failedToLoad && !standalone && <ProjectsLoading />}
          </div>
        </main>
      </div>
    </div>
  );
}
