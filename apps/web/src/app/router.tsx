import { NuqsAdapter } from 'nuqs/adapters/react-router/v7';
import { lazy, Suspense, type ReactNode } from 'react';
import { Navigate, Outlet, type RouteObject } from 'react-router';
import { BoardPage } from '../features/board/ui/BoardPage';
import { ProjectScope } from '../features/projects/components/ProjectScope';
import { SettingsRedirect } from '../features/settings/components/SettingsRedirect';
import { SETTINGS_PAGES } from '../features/settings/utils/constants';
import type { SettingsPageSlug } from '../features/settings/utils/types';
import { AuthCallbackPage } from '../pages/AuthCallbackPage';
import { HomePage } from '../pages/HomePage';
import { LoginPage } from '../pages/LoginPage';
import { LandingGate } from './LandingGate';
import { AppShell } from './layout/AppShell';
import { lazyPage, PageChunk } from './layout/PageChunk';
import { PageEnter } from './layout/PageEnter';
import { RequireMember, RequireState } from './RequireMember';

// O que a pessoa vê logo ao entrar (board, início e login) vai no primeiro arquivo. O resto
// carrega quando é aberto, cada tela no seu.
const ConnectionReadingsPanel = lazyPage(() =>
  import('../features/pipeline-notice/ui/ConnectionReadingsPanel').then(
    (m) => m.ConnectionReadingsPanel,
  ),
);
const ConnectionsPage = lazyPage(() =>
  import('../features/connections/ui/ConnectionsPage').then((m) => m.ConnectionsPage),
);
const ChooseTeamPage = lazyPage(() =>
  import('../pages/ChooseTeamPage').then((m) => m.ChooseTeamPage),
);
const JoinTeamPage = lazyPage(() => import('../pages/JoinTeamPage').then((m) => m.JoinTeamPage));
const CreateTeamPage = lazyPage(() =>
  import('../pages/CreateTeamPage').then((m) => m.CreateTeamPage),
);
const EnvironmentsPanel = lazyPage(() =>
  import('../features/settings/ui/EnvironmentsPanel').then((m) => m.EnvironmentsPanel),
);
const HistoryPage = lazyPage(() =>
  import('../features/history/ui/HistoryPage').then((m) => m.HistoryPage),
);
const MembersPage = lazyPage(() =>
  import('../features/members/ui/MembersPage').then((m) => m.MembersPage),
);
const NoAccessPage = lazyPage(() => import('../pages/NoAccessPage').then((m) => m.NoAccessPage));
const PipelineNoticePanel = lazyPage(() =>
  import('../features/pipeline-notice/ui/PipelineNoticePanel').then((m) => m.PipelineNoticePanel),
);
const ProjectPanel = lazyPage(() =>
  import('../features/projects/ui/ProjectPanel').then((m) => m.ProjectPanel),
);
const RulesPanel = lazyPage(() =>
  import('../features/settings/ui/RulesPanel').then((m) => m.RulesPanel),
);
const ServicesPanel = lazyPage(() =>
  import('../features/settings/ui/ServicesPanel').then((m) => m.ServicesPanel),
);
const StatusPage = lazyPage(() => import('../pages/StatusPage').then((m) => m.StatusPage));
const TeamOverviewPage = lazyPage(() =>
  import('../features/team/ui/TeamOverviewPage').then((m) => m.TeamOverviewPage),
);

// Abertas, sem login: o Google exige as três para o app em produção.
const AboutPage = lazyPage(() => import('../pages/public/AboutPage').then((m) => m.AboutPage));
const PrivacyPage = lazyPage(() =>
  import('../pages/public/PrivacyPage').then((m) => m.PrivacyPage),
);
const TermsPage = lazyPage(() => import('../pages/public/TermsPage').then((m) => m.TermsPage));

// Vitrine de componentes: só em desenvolvimento. Com `import.meta.env.DEV` falso, o build de
// produção descarta o `import()` e a página nem é empacotada.
const Vitrine = import.meta.env.DEV
  ? lazy(async () => ({ default: (await import('../pages/dev/Vitrine')).Vitrine }))
  : null;

const devRoutes: RouteObject[] = Vitrine
  ? [
      {
        path: '/dev/componentes',
        element: (
          <Suspense>
            <Vitrine />
          </Suspense>
        ),
      },
    ]
  : [];

// A moldura das telas de membro, a mesma no início e nas demais: com a árvore idêntica, o React
// a mantém montada ao ir de uma rota para outra (o foco e os modais abertos sobrevivem). O
// adaptador do nuqs (estado na URL) usa os hooks do react-router: fica dentro do roteador.
function MemberShell({ home = false, children }: { home?: boolean; children: ReactNode }) {
  return (
    <LandingGate home={home}>
      <RequireMember>
        <NuqsAdapter>
          <AppShell>{children}</AppShell>
        </NuqsAdapter>
      </RequireMember>
    </LandingGate>
  );
}

// Cada subpágina das Configurações e o painel dela (ADR 0008).
const SETTINGS_PANELS: Record<SettingsPageSlug, ReactNode> = {
  projeto: (
    <PageChunk>
      <ProjectPanel />
    </PageChunk>
  ),
  ambientes: (
    <PageChunk>
      <EnvironmentsPanel />
    </PageChunk>
  ),
  servicos: (
    <PageChunk>
      <ServicesPanel />
    </PageChunk>
  ),
  regras: (
    <PageChunk>
      <RulesPanel />
    </PageChunk>
  ),
  deploys: (
    <PageChunk>
      <PipelineNoticePanel />
    </PageChunk>
  ),
  leituras: (
    <PageChunk>
      <ConnectionReadingsPanel />
    </PageChunk>
  ),
};

// Uma lista só: o app monta o roteador do navegador e os testes, um em memória.
export const routes: RouteObject[] = [
  // Rota à parte, sem filhas: é a apresentação para quem não entrou e o início de quem é membro.
  {
    path: '/',
    element: (
      <MemberShell home>
        <HomePage />
      </MemberShell>
    ),
  },
  { path: '/login', element: <LoginPage /> },
  { path: '/auth/callback', element: <AuthCallbackPage /> },
  {
    path: '/onboarding',
    element: (
      <RequireState state="no_team">
        <PageChunk frame="auth">
          <ChooseTeamPage />
        </PageChunk>
      </RequireState>
    ),
  },
  {
    path: '/onboarding/equipe',
    element: (
      <RequireState state="no_team" creating>
        <PageChunk frame="auth">
          <CreateTeamPage />
        </PageChunk>
      </RequireState>
    ),
  },
  {
    path: '/onboarding/entrar',
    element: (
      <RequireState state="no_team">
        <PageChunk frame="auth">
          <JoinTeamPage />
        </PageChunk>
      </RequireState>
    ),
  },
  {
    path: '/sem-permissao',
    element: (
      <RequireState state="email_unverified">
        <PageChunk frame="auth">
          <NoAccessPage />
        </PageChunk>
      </RequireState>
    ),
  },
  // As telas de membro dividem a mesma casca, que continua montada ao trocar de página.
  {
    element: (
      <MemberShell>
        <Outlet />
      </MemberShell>
    ),
    children: [
      {
        path: '/p/:projeto',
        element: <ProjectScope />,
        children: [
          // O board continua montado com o modal do ambiente por cima: ele mesmo lê o
          // endereço, e as filhas não desenham nada.
          {
            element: (
              <PageEnter>
                <BoardPage />
              </PageEnter>
            ),
            children: [
              { index: true, element: null },
              { path: 'ambientes/:ambiente', element: null },
            ],
          },
          {
            path: 'historico',
            element: (
              <PageChunk>
                <HistoryPage />
              </PageChunk>
            ),
          },
          {
            path: 'configuracoes',
            children: [
              // O endereço antigo (a página única) e um subcaminho desconhecido levam à primeira.
              { index: true, element: <SettingsRedirect /> },
              ...SETTINGS_PAGES.map(({ slug }) => ({ path: slug, element: SETTINGS_PANELS[slug] })),
              // A página Deploys se chamava "Aviso do pipeline": o link salvo continua valendo.
              { path: 'aviso-do-pipeline', element: <SettingsRedirect page="deploys" /> },
              { path: '*', element: <SettingsRedirect /> },
            ],
          },
        ],
      },
      {
        path: '/equipe',
        element: (
          <PageChunk>
            <TeamOverviewPage />
          </PageChunk>
        ),
      },
      {
        path: '/equipe/membros',
        element: (
          <PageChunk>
            <MembersPage />
          </PageChunk>
        ),
      },
      {
        path: '/equipe/conexoes',
        element: (
          <PageChunk>
            <ConnectionsPage />
          </PageChunk>
        ),
      },
    ],
  },
  {
    path: '/status',
    element: (
      <PageChunk frame="auth">
        <StatusPage />
      </PageChunk>
    ),
  },
  ...[
    { path: '/sobre', page: <AboutPage /> },
    { path: '/privacidade', page: <PrivacyPage /> },
    { path: '/termos', page: <TermsPage /> },
  ].map(({ path, page }) => ({
    path,
    element: <PageChunk frame="auth">{page}</PageChunk>,
  })),
  ...devRoutes,
  { path: '*', element: <Navigate to="/" replace /> },
];
