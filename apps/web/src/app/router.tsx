import { NuqsAdapter } from 'nuqs/adapters/react-router/v7';
import { lazy, Suspense, type ReactNode } from 'react';
import { Navigate, Outlet, type RouteObject } from 'react-router';
import { BoardPage } from '../features/board/BoardPage';
import { HistoryPage } from '../features/history/HistoryPage';
import { ConnectionsPage } from '../features/connections/ConnectionsPage';
import { MembersPage } from '../features/members/MembersPage';
import { ProjectScope } from '../features/projects/ProjectScope';
import { ConnectionReadingsPanel } from '../features/pipeline-notice/ConnectionReadingsPanel';
import { PipelineNoticePanel } from '../features/pipeline-notice/PipelineNoticePanel';
import { ProjectPanel } from '../features/projects/ProjectPanel';
import { EnvironmentsPanel } from '../features/settings/EnvironmentsPanel';
import { RulesPanel } from '../features/settings/RulesPanel';
import { ServicesPanel } from '../features/settings/ServicesPanel';
import { SettingsRedirect } from '../features/settings/SettingsRedirect';
import { type SettingsPageSlug, SETTINGS_PAGES } from '../features/settings/settingsPages';
import { TeamOverviewPage } from '../features/team/TeamOverviewPage';
import { AuthCallbackPage } from '../pages/AuthCallbackPage';
import { CreateTeamPage } from '../pages/CreateTeamPage';
import { HomePage } from '../pages/HomePage';
import { LoginPage } from '../pages/LoginPage';
import { NoAccessPage } from '../pages/NoAccessPage';
import { StatusPage } from '../pages/StatusPage';
import { AppShell } from './layout/AppShell';
import { RequireMember, RequireState } from './RequireMember';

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
function MemberShell({ children }: { children: ReactNode }) {
  return (
    <RequireMember>
      <NuqsAdapter>
        <AppShell>{children}</AppShell>
      </NuqsAdapter>
    </RequireMember>
  );
}

// Cada subpágina das Configurações e o painel dela (ADR 0008).
const SETTINGS_PANELS: Record<SettingsPageSlug, ReactNode> = {
  projeto: <ProjectPanel />,
  ambientes: <EnvironmentsPanel />,
  servicos: <ServicesPanel />,
  regras: <RulesPanel />,
  'aviso-do-pipeline': <PipelineNoticePanel />,
  leituras: <ConnectionReadingsPanel />,
};

// Uma lista só: o app monta o roteador do navegador e os testes, um em memória.
export const routes: RouteObject[] = [
  // Rota à parte, sem filhas: se um dia virar página pública de apresentação, basta trocar o
  // elemento, sem mexer nas outras.
  {
    path: '/',
    element: (
      <MemberShell>
        <HomePage />
      </MemberShell>
    ),
  },
  { path: '/login', element: <LoginPage /> },
  { path: '/auth/callback', element: <AuthCallbackPage /> },
  {
    path: '/onboarding/equipe',
    element: (
      <RequireState state="needs_team">
        <CreateTeamPage />
      </RequireState>
    ),
  },
  {
    path: '/sem-permissao',
    element: (
      <RequireState state="not_invited">
        <NoAccessPage />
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
          // O board continua montado com o drawer do ambiente por cima: ele mesmo lê o
          // endereço, e as filhas não desenham nada.
          {
            element: <BoardPage />,
            children: [
              { index: true, element: null },
              { path: 'ambientes/:ambiente', element: null },
            ],
          },
          { path: 'historico', element: <HistoryPage /> },
          {
            path: 'configuracoes',
            children: [
              // O endereço antigo (a página única) e um subcaminho desconhecido levam à primeira.
              { index: true, element: <SettingsRedirect /> },
              ...SETTINGS_PAGES.map(({ slug }) => ({ path: slug, element: SETTINGS_PANELS[slug] })),
              { path: '*', element: <SettingsRedirect /> },
            ],
          },
        ],
      },
      { path: '/equipe', element: <TeamOverviewPage /> },
      { path: '/equipe/membros', element: <MembersPage /> },
      { path: '/equipe/conexoes', element: <ConnectionsPage /> },
    ],
  },
  { path: '/status', element: <StatusPage /> },
  ...devRoutes,
  { path: '*', element: <Navigate to="/" replace /> },
];
