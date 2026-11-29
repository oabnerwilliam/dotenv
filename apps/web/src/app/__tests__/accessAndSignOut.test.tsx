// Riscos da saída e da perda de acesso: consultas em laço e renovação de token.
import { screen, waitFor } from '@testing-library/react';
import { http, HttpResponse } from 'msw';
import { describe, expect, it } from 'vitest';
import { forgetReturnPath, readReturnPath, saveReturnPath } from '../../lib/returnPath';
import { MEMBERS_URL, membersBackend } from '../../test/members';
import { PROJECTS_URL } from '../../test/projects';
import { MEMBER, meAnswers, renderApp } from '../../test/renderApp';
import { server } from '../../test/server';
import { fakeSession, seedSession } from '../../test/session';

const pause = () => new Promise((resolve) => setTimeout(resolve, 100));

describe('perda de acesso', () => {
  it('várias recusas ao mesmo tempo, com o /me falhando, não repetem consultas em laço', async () => {
    seedSession();
    meAnswers(MEMBER);
    membersBackend();
    const asked = { members: 0, projects: 0 };
    let me = { count: 0 };
    let meBroken = false;
    const refuse = (list: keyof typeof asked) => () => {
      asked[list] += 1;
      if (!meBroken) {
        meBroken = true;
        me = meAnswers({ code: 'INTERNAL', message: 'Erro interno.' }, 500);
      }
      return HttpResponse.json(
        { code: 'NOT_INVITED', message: 'Você não faz parte de uma equipe.' },
        { status: 403 },
      );
    };
    server.use(
      http.get(MEMBERS_URL, refuse('members')),
      http.get(PROJECTS_URL, refuse('projects')),
    );

    const app = renderApp('/equipe/membros');

    await screen.findByRole('heading', {
      level: 1,
      name: 'Você não tem acesso a esta equipe',
    });
    // As repetições do `/me` não têm hora para acabar: espera as consultas pararem.
    await waitFor(() => expect(app.client.isFetching()).toBe(0));
    const settled = me.count;
    await pause();

    expect(app.path()).toBe('/sem-permissao');
    expect(asked).toEqual({ members: 1, projects: 1 });
    // Uma consulta e três repetições por recusa, no máximo; depois disso, silêncio.
    expect(me.count).toBe(settled);
    expect(me.count).toBeLessThanOrEqual(8);
  });
});

describe('marca de "Sair"', () => {
  it('sobrevive à renovação do token e some quando entra outra pessoa', async () => {
    seedSession();
    meAnswers(MEMBER);
    renderApp('/p/atlas/historico');
    await screen.findByRole('heading', { level: 1, name: 'Histórico' });
    const channel = new BroadcastChannel('env.auth');
    const announce = (event: string, session: ReturnType<typeof fakeSession>) => {
      localStorage.setItem('env.auth', JSON.stringify(session));
      channel.postMessage({ event, session });
    };

    forgetReturnPath();
    announce('TOKEN_REFRESHED', fakeSession({ accessToken: 'token-renovado' }));
    await pause();
    saveReturnPath('/p/atlas');
    expect(readReturnPath()).toBe('/');

    // Controle: o aviso chega pelo mesmo canal, e outra pessoa volta a ter o destino guardado.
    announce('SIGNED_IN', fakeSession({ userId: 'user-bia', accessToken: 'token-bia' }));
    await waitFor(() => {
      saveReturnPath('/p/atlas');
      expect(readReturnPath()).toBe('/p/atlas');
    });
    channel.close();
  });
});
