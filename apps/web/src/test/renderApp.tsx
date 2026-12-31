// Monta o app inteiro (rotas, sessão e cache de verdade) num roteador em memória.
//
// Os imports abaixo adiantam as telas que o roteador carrega à parte. Sem eles, a primeira carga de
// cada uma (transformar e avaliar o módulo) gastaria o prazo do próprio teste, e com a máquina
// ocupada ele estoura.
import '../features/connections/ui/ConnectionsPage';
import '../features/history/ui/HistoryPage';
import '../features/landing/LandingPage';
import '../features/members/ui/MembersPage';
import '../features/pipeline-notice/ui/ConnectionReadingsPanel';
import '../features/pipeline-notice/ui/PipelineNoticePanel';
import '../features/projects/ui/ProjectPanel';
import '../features/settings/ui/EnvironmentsPanel';
import '../features/settings/ui/RulesPanel';
import '../features/settings/ui/ServicesPanel';
import '../features/team/ui/TeamOverviewPage';
import '../pages/ChooseTeamPage';
import '../pages/CreateTeamPage';
import '../pages/JoinTeamPage';
import '../pages/NoAccessPage';
import '../pages/public/AboutPage';
import '../pages/public/PrivacyPage';
import '../pages/public/TermsPage';
import '../pages/StatusPage';
import { QueryClientProvider } from '@tanstack/react-query';
import { render } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { createMemoryRouter, type InitialEntry } from 'react-router';
import { RouterProvider } from 'react-router/dom';
import { routes } from '../app/router';
import { AuthProvider } from '../lib/auth';
import { createQueryClient } from '../lib/queryClient';
import { server } from './server';
import { syncWindowUrl } from './syncWindowUrl';

export const ME_URL = 'http://localhost:3333/me';

export const MEMBER = {
  state: 'member',
  user: { id: 'u1', name: 'Alex Souza', email: 'alex@acme.example', avatarUrl: null },
  team: { id: 't1', name: 'Acme', slug: 'acme', discoverable: false },
  role: 'admin',
  defaultProjectSlug: 'atlas',
} as const;

// Sem equipe, com e-mail verificado: com a criação liberada, ou fechada (chave desligada ou limite).
export const NO_TEAM = {
  state: 'no_team',
  email: 'alex@acme.example',
  canCreateTeam: true,
  inviteCount: 0,
  joinRequest: null,
} as const;
export const NO_TEAM_CLOSED = {
  state: 'no_team',
  email: 'alex@acme.example',
  canCreateTeam: false,
  inviteCount: 0,
  joinRequest: null,
} as const;
export const EMAIL_UNVERIFIED = { state: 'email_unverified', email: 'alex@acme.example' } as const;

/** Faz o `/me` responder e devolve quantas vezes foi consultado. */
export function meAnswers(body: object, status = 200) {
  const calls = { count: 0 };
  server.use(
    http.get(ME_URL, () => {
      calls.count += 1;
      return HttpResponse.json(body, { status });
    }),
  );
  return calls;
}

export function renderApp(entry: InitialEntry) {
  const client = createQueryClient();
  // Mantém a regra de repetição do app, sem esperar entre as tentativas.
  const { queries } = client.getDefaultOptions();
  client.setDefaultOptions({ queries: { ...queries, retryDelay: 0 } });
  const router = createMemoryRouter(routes, { initialEntries: [entry] });
  syncWindowUrl(router);
  const user = userEvent.setup();
  render(
    <QueryClientProvider client={client}>
      <AuthProvider>
        <RouterProvider router={router} />
      </AuthProvider>
    </QueryClientProvider>,
  );
  return { client, router, user, path: () => router.state.location.pathname };
}
