// O que cada pessoa vê no `/`: a landing para quem chega sem sessão, o app para os demais.
import { screen, waitFor } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { projectsAnswers } from '../../test/projects';
import { MEMBER, meAnswers, renderApp } from '../../test/renderApp';
import { fakeSession, logoutAnswers, seedSession } from '../../test/session';

const LANDING = { level: 1, name: 'Qual ambiente está livre agora?' };
const HOME = { level: 1, name: 'Nenhum projeto ainda' };
const LOGIN_BUTTON = { name: 'Continuar com Google' };

/** Membro sem projeto: é quem fica no `/` com a casca do app. */
function memberWithoutProject() {
  meAnswers({ ...MEMBER, defaultProjectSlug: null });
  projectsAnswers([]);
}

describe('o "/"', () => {
  it('sem sessão, mostra a landing sem consultar a API nem guardar destino', async () => {
    const me = meAnswers({ code: 'INTERNAL', message: 'Erro interno.' }, 500);

    const app = renderApp('/');

    expect(await screen.findByRole('heading', LANDING)).toBeInTheDocument();
    expect(app.path()).toBe('/');
    expect(me.count).toBe(0);
    expect(sessionStorage.getItem('env.destino')).toBeNull();
  });

  it('com sessão, o membro vai para o projeto sem passar pela landing', async () => {
    seedSession();
    meAnswers(MEMBER);

    const app = renderApp('/');

    expect(screen.queryByRole('heading', LANDING)).not.toBeInTheDocument();
    expect(await screen.findByRole('heading', { level: 1, name: 'Board' })).toBeInTheDocument();
    expect(app.path()).toBe('/p/atlas');
  });

  it('ao sair pela tela inicial, vai para o login', async () => {
    seedSession();
    memberWithoutProject();
    logoutAnswers(204);
    const app = renderApp('/');
    await screen.findByRole('heading', HOME);

    await app.user.click(screen.getByRole('button', { name: 'Alex Souza' }));
    await app.user.click(await screen.findByRole('menuitem', { name: 'Sair' }));

    expect(await screen.findByRole('button', LOGIN_BUTTON)).toBeInTheDocument();
    expect(app.path()).toBe('/login');
  });

  it('sessão guardada que já não vale leva ao login', async () => {
    seedSession();
    logoutAnswers(204);
    meAnswers({ code: 'UNAUTHENTICATED', message: 'Sua sessão expirou. Entre novamente.' }, 401);

    const app = renderApp('/');

    expect(await screen.findByRole('button', LOGIN_BUTTON)).toBeInTheDocument();
    expect(app.path()).toBe('/login');
  });

  it('quem entra por outra aba passa ao app e, ao sair, vai para o login', async () => {
    memberWithoutProject();
    logoutAnswers(204);
    const app = renderApp('/');
    await screen.findByRole('heading', LANDING);

    const session = fakeSession();
    localStorage.setItem('env.auth', JSON.stringify(session));
    const channel = new BroadcastChannel('env.auth');
    channel.postMessage({ event: 'SIGNED_IN', session });
    await screen.findByRole('heading', HOME);
    channel.close();

    await app.user.click(screen.getByRole('button', { name: 'Alex Souza' }));
    await app.user.click(await screen.findByRole('menuitem', { name: 'Sair' }));

    await waitFor(() => expect(app.path()).toBe('/login'));
    expect(screen.queryByRole('heading', LANDING)).not.toBeInTheDocument();
  });
});
