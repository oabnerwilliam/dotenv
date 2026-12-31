import { useCallback, useRef, useState, type ReactNode } from 'react';
import { type Location, ScrollRestoration, useMatch } from 'react-router';
import { ProjectsError } from '../../features/projects/components/ProjectsError';
import { ProjectsLoading } from '../../features/projects/components/ProjectsLoading';
import { ProjectsStale } from '../../features/projects/components/ProjectsStale';
import { useCurrentProject } from '../../features/projects/hooks/useCurrentProject';
import { useProjects } from '../../features/projects/hooks/useProjects';
import { useMember } from '../../lib/auth';
import { useAccountNotice } from '../../lib/useAccountNotice';
import { useRescueFocus } from '../../lib/useRescueFocus';
import { AccountNotice } from './AccountNotice';
import { PageReadyContext } from './PageChunk';
import { PageShownContext } from './PageEnter';
import { SubmitFailureNotice } from './SubmitFailureNotice';
import { SideNav } from './SideNav';
import { TopNav } from './TopNav';

// As posições de rolagem só valem no carregamento da página em que foram salvas. A recuperação na
// montagem não serve para nada (a tela ainda está carregando) e chega numa transição que faz o menu
// e a página redesenharem em momentos separados: o resgate do foco falha. Além disso, a primeira
// entrada do histórico tem a mesma chave em toda visita.
const PAGE_LOAD = Date.now().toString(36);
const scrollKey = (location: Location) => `${PAGE_LOAD}:${location.key}`;

/**
 * A moldura das telas de membro: nav no topo, menu lateral e conteúdo. Não depende de haver um
 * projeto aberto. O conteúdo só aparece depois que a lista de projetos chega, menos nas páginas
 * que não usam a lista (as da equipe).
 */
export function AppShell({ children }: { children: ReactNode }) {
  const member = useMember();
  const projects = useProjects();
  const current = useCurrentProject();
  // As páginas da equipe (visão geral, membros, conexões) aparecem mesmo sem a lista de projetos,
  // e já têm o `h1` delas.
  const standalone = useMatch('/equipe/*') !== null;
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
  // O mesmo quando uma tela carregada à parte entra: o título dela só existe a partir daí.
  const [, setPagesShown] = useState(0);
  const pageReady = useCallback(() => setPagesShown((count) => count + 1), []);
  // O projeto da última página: diz ao `PageEnter` se a próxima é uma troca ou uma entrada.
  const [lastProject, setLastProject] = useState<string | null>();
  if (!member) return null;

  const retry = { retrying: projects.isFetching, onRetry: () => void projects.refetch() };

  return (
    <div className="flex min-h-dvh flex-col">
      {/* Página nova no topo; ao voltar, onde a pessoa estava. O que só abre algo por cima usa
          `preventScrollReset`. */}
      <ScrollRestoration getKey={scrollKey} />
      <div aria-hidden="true" className="scanline" />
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
            <PageReadyContext value={pageReady}>
              <PageShownContext value={{ last: lastProject, show: setLastProject }}>
                {(projects.data || standalone) && children}
              </PageShownContext>
            </PageReadyContext>
            {!projects.data && !projects.failedToLoad && !standalone && <ProjectsLoading />}
          </div>
        </main>
      </div>
    </div>
  );
}
