import { act, screen, waitFor } from '@testing-library/react';
import { http, HttpResponse } from 'msw';
import { describe, expect, it } from 'vitest';
import { queryKeys } from '../../lib/queryKeys';
import { readReturnPath } from '../../lib/returnPath';
import { projectsAnswers } from '../../test/projects';
import {
  ME_URL,
  MEMBER,
  meAnswers,
  EMAIL_UNVERIFIED,
  NO_TEAM,
  renderApp,
} from '../../test/renderApp';
import { server } from '../../test/server';
import { fakeSession, logoutAnswers, seedSession, storedSession } from '../../test/session';

const LOGIN_BUTTON = { name: 'Continuar com Google' };

describe('rotas protegidas', () => {
  // O `/` fica de fora: sem sessão ele mostra a landing (`LandingGate.test.tsx`).
  it.each(['/p/atlas?x=1', '/onboarding', '/onboarding/equipe', '/sem-permissao'])(
    'sem sessão, %s leva ao login e guarda o destino',
    async (destination) => {
      const app = renderApp(destination);

      expect(await screen.findByRole('button', LOGIN_BUTTON)).toBeInTheDocument();
      expect(app.path()).toBe('/login');
      expect(sessionStorage.getItem('env.destino')).toBe(destination);
    },
  );

  it('enquanto carrega, mostra o esqueleto anunciado ao leitor de tela', async () => {
    seedSession();
    meAnswers(MEMBER);

    renderApp('/p/atlas');

    const loading = screen.getByRole('status');
    expect(loading).toHaveAttribute('aria-busy', 'true');
    expect(loading).toHaveTextContent('Carregando sua sessão');
    expect(screen.getByRole('heading', { level: 1, name: '.env' })).toBeInTheDocument();
    expect(await screen.findByRole('heading', { level: 1, name: 'Board' })).toBeInTheDocument();
  });

  it('membro em / vai para o projeto padrão', async () => {
    seedSession();
    meAnswers(MEMBER);

    const app = renderApp('/');

    expect(await screen.findByRole('heading', { level: 1, name: 'Board' })).toBeInTheDocument();
    expect(app.path()).toBe('/p/atlas');
  });

  it('endereço desconhecido cai em / e segue o mesmo caminho', async () => {
    seedSession();
    meAnswers(MEMBER);

    const app = renderApp('/nao-existe');

    await waitFor(() => expect(app.path()).toBe('/p/atlas'));
  });

  it('membro sem projeto ativo fica em /, sem ficar redirecionando', async () => {
    seedSession();
    meAnswers({ ...MEMBER, defaultProjectSlug: null });
    projectsAnswers([]);

    const app = renderApp('/');

    expect(
      await screen.findByRole('heading', { level: 1, name: 'Nenhum projeto ainda' }),
    ).toBeInTheDocument();
    expect(app.path()).toBe('/');
  });

  it.each([
    [NO_TEAM, '/', '/onboarding'],
    [NO_TEAM, '/p/atlas', '/onboarding'],
    [NO_TEAM, '/sem-permissao', '/onboarding'],
    [EMAIL_UNVERIFIED, '/', '/sem-permissao'],
    [EMAIL_UNVERIFIED, '/p/atlas', '/sem-permissao'],
    [EMAIL_UNVERIFIED, '/onboarding', '/sem-permissao'],
    [EMAIL_UNVERIFIED, '/onboarding/equipe', '/sem-permissao'],
    [MEMBER, '/onboarding', '/p/atlas'],
    [MEMBER, '/onboarding/equipe', '/p/atlas'],
    [MEMBER, '/sem-permissao', '/p/atlas'],
  ])('quem está em $state e abre %2$s é levado ao lugar certo', async (me, from, to) => {
    seedSession();
    meAnswers(me);

    const app = renderApp(from);

    await waitFor(() => expect(app.path()).toBe(to));
  });

  it('falha ao consultar /me mostra "Tentar de novo", que refaz a consulta', async () => {
    seedSession();
    const failed = meAnswers({ code: 'INTERNAL', message: 'Erro interno.' }, 500);
    const app = renderApp('/p/atlas');

    const alert = await screen.findByRole('alert');
    expect(alert).toHaveTextContent('Não foi possível carregar sua conta');
    expect(alert).toHaveTextContent('Confira sua conexão e tente de novo.');
    expect(
      screen.getByRole('heading', { level: 1, name: 'Falha ao carregar a conta' }),
    ).toBeInTheDocument();
    expect(failed.count).toBe(4);

    // A resposta fica presa até o teste liberar, para ver o botão durante a nova tentativa.
    let release = () => {};
    const gate = new Promise<void>((resolve) => (release = resolve));
    let retries = 0;
    server.use(
      http.get(ME_URL, async () => {
        retries += 1;
        await gate;
        return HttpResponse.json(MEMBER);
      }),
    );
    const retry = screen.getByRole('button', { name: 'Tentar de novo' });
    await app.user.tab();
    expect(retry).toHaveFocus();
    await app.user.keyboard('{Enter}');

    // Desativado só por `aria-disabled`: `disabled` tiraria o foco do botão.
    await waitFor(() => expect(retry).toHaveAttribute('aria-disabled', 'true'));
    expect(retry).not.toHaveAttribute('disabled');
    expect(retry).toHaveFocus();
    await app.user.keyboard('{Enter}');
    expect(screen.getByRole('alert')).toBeInTheDocument();
    expect(retries).toBe(1);

    release();
    expect(await screen.findByRole('heading', { level: 1, name: 'Board' })).toBeInTheDocument();
    expect(app.path()).toBe('/p/atlas');
  });

  it('429 no /me mostra a mensagem de muitas requisições', async () => {
    const tooMany = 'Muitas requisições. Aguarde um instante e tente de novo.';
    seedSession();
    const limited = meAnswers({ code: 'RATE_LIMITED', message: 'Muitas requisições.' }, 429);
    const app = renderApp('/p/atlas');

    const alert = await screen.findByRole('alert');
    expect(alert).toHaveTextContent('Não foi possível carregar sua conta');
    expect(alert).toHaveTextContent(tooMany);
    expect(alert).not.toHaveTextContent('Confira sua conexão');
    expect(limited.count).toBe(1);

    // Durante a nova tentativa o React Query esquece o erro: o texto não pode mudar.
    let release = () => {};
    const gate = new Promise<void>((resolve) => (release = resolve));
    server.use(
      http.get(ME_URL, async () => {
        await gate;
        return HttpResponse.json(MEMBER);
      }),
    );
    const retry = screen.getByRole('button', { name: 'Tentar de novo' });
    await app.user.click(retry);
    await waitFor(() => expect(retry).toHaveAttribute('aria-disabled', 'true'));
    expect(screen.getByRole('alert')).toHaveTextContent(tooMany);

    release();
    expect(await screen.findByRole('heading', { level: 1, name: 'Board' })).toBeInTheDocument();
  });

  it('na falha ao consultar /me, "Sair" encerra a sessão e leva ao login', async () => {
    seedSession();
    meAnswers({ code: 'INTERNAL', message: 'Erro interno.' }, 500);
    const logouts = logoutAnswers(204);
    const app = renderApp('/p/atlas');
    await screen.findByRole('alert');

    // Depois de "Tentar de novo", na ordem do Tab.
    await app.user.tab();
    await app.user.tab();
    expect(screen.getByRole('button', { name: 'Sair' })).toHaveFocus();
    // 44px de altura, como o outro botão da faixa.
    expect(screen.getByRole('button', { name: 'Sair' })).toHaveClass('h-11');
    await app.user.keyboard('{Enter}');

    expect(await screen.findByRole('button', LOGIN_BUTTON)).toBeInTheDocument();
    expect(app.path()).toBe('/login');
    expect(storedSession()).toBeNull();
    expect(logouts).toEqual(['local']);
  });

  it('falha numa atualização em segundo plano mantém a tela com os últimos dados', async () => {
    seedSession();
    meAnswers(MEMBER);
    const app = renderApp('/p/atlas');
    await screen.findByRole('heading', { level: 1, name: 'Board' });

    meAnswers({ code: 'INTERNAL', message: 'Erro interno.' }, 500);
    await act(() => app.client.refetchQueries({ queryKey: queryKeys.me('user-alex') }));

    expect(screen.getByRole('heading', { level: 1, name: 'Board' })).toBeInTheDocument();
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });

  it('sessão que expira leva ao login', async () => {
    seedSession();
    meAnswers(MEMBER);
    const app = renderApp('/p/atlas');
    await screen.findByRole('heading', { level: 1, name: 'Board' });

    logoutAnswers(204);
    meAnswers({ code: 'UNAUTHENTICATED', message: 'Sua sessão expirou. Entre novamente.' }, 401);
    await act(() => app.client.refetchQueries({ queryKey: queryKeys.me('user-alex') }));

    expect(await screen.findByRole('button', LOGIN_BUTTON)).toBeInTheDocument();
    expect(app.path()).toBe('/login');
    expect(storedSession()).toBeNull();
    expect(sessionStorage.getItem('env.destino')).toBe('/p/atlas');
  });

  async function signOutFromHistory() {
    seedSession();
    meAnswers(MEMBER);
    logoutAnswers(204);
    const app = renderApp('/p/atlas/historico');
    await screen.findByRole('heading', { level: 1, name: 'Histórico' });

    await app.user.click(screen.getByRole('button', { name: 'Alex Souza' }));
    await app.user.click(await screen.findByRole('menuitem', { name: 'Sair' }));
    await screen.findByRole('button', LOGIN_BUTTON);
    return app;
  }

  it('depois de "Sair", o login não volta ao endereço anterior', async () => {
    const app = await signOutFromHistory();

    expect(app.path()).toBe('/login');
    expect(readReturnPath()).toBe('/');
  });

  it('entrar de novo e a sessão expirar volta a guardar o destino', async () => {
    const app = await signOutFromHistory();

    // Entra de novo sem recarregar a página: o aviso chega pelo canal do `supabase-js`.
    const session = fakeSession();
    localStorage.setItem('env.auth', JSON.stringify(session));
    const channel = new BroadcastChannel('env.auth');
    channel.postMessage({ event: 'SIGNED_IN', session });
    await screen.findByRole('heading', { level: 1, name: 'Board' });
    channel.close();

    meAnswers({ code: 'UNAUTHENTICATED', message: 'Sua sessão expirou. Entre novamente.' }, 401);
    await act(() => app.client.refetchQueries({ queryKey: queryKeys.me('user-alex') }));

    await screen.findByRole('button', LOGIN_BUTTON);
    expect(readReturnPath()).toBe('/p/atlas');
  });

  it('401 já na primeira consulta leva ao login', async () => {
    seedSession();
    logoutAnswers(204);
    meAnswers({ code: 'UNAUTHENTICATED', message: 'Sua sessão expirou. Entre novamente.' }, 401);

    const app = renderApp('/p/atlas');

    expect(await screen.findByRole('button', LOGIN_BUTTON)).toBeInTheDocument();
    expect(app.path()).toBe('/login');
  });

  it('/status continua pública', async () => {
    server.use(
      http.get('http://localhost:3333/health', () =>
        HttpResponse.json({ status: 'ok', database: 'up' }),
      ),
    );

    const app = renderApp('/status');

    expect(await screen.findByText('API no ar')).toBeInTheDocument();
    expect(app.path()).toBe('/status');
  });
});
