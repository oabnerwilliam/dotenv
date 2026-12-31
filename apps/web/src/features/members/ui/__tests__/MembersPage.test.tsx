import { onlineManager } from '@tanstack/react-query';
import { screen, waitFor, within } from '@testing-library/react';
import { http, HttpResponse } from 'msw';
import { afterEach, describe, expect, it } from 'vitest';
import {
  ALEX,
  BRUNO,
  CARLA,
  DAVI,
  ELISA,
  JOIN_REQUESTS_URL,
  MEMBERS_URL,
  membersBackend,
} from '../../../../test/members';
import { MEMBER, meAnswers, NO_TEAM_CLOSED, renderApp } from '../../../../test/renderApp';
import { server } from '../../../../test/server';
import { seedSession } from '../../../../test/session';

const NOTE = 'Só admins convidam pessoas, removem membros e mudam papéis.';

async function openPage(me: object = MEMBER) {
  seedSession();
  meAnswers(me);
  const app = renderApp('/equipe/membros');
  await screen.findByRole('heading', { level: 1, name: 'Membros' });
  return app;
}

const list = (name: string) => screen.findByRole('list', { name });
const rows = (element: HTMLElement) => within(element).getAllByRole('listitem');
const banner = () => screen.queryByRole('alert');
const peopleTitle = () => screen.getByRole('heading', { level: 2, name: 'Pessoas na equipe' });
const retry = () => screen.getByRole('button', { name: 'Tentar de novo' });
const serverError = () =>
  HttpResponse.json({ code: 'INTERNAL', message: 'Erro interno.' }, { status: 500 });

describe('MembersPage', () => {
  afterEach(() => onlineManager.setOnline(true));

  it('sem rede, avisa em vez de ficar carregando, e volta sozinha com a conexão', async () => {
    membersBackend();
    onlineManager.setOnline(false);
    // Sem rede o navegador também não responde: a API fica inalcançável.
    server.use(http.get(MEMBERS_URL, () => HttpResponse.error()));
    await openPage();

    expect(
      await screen.findByText('Não foi possível carregar os membros', {}, { timeout: 15000 }),
    ).toBeInTheDocument();
    expect(screen.queryByRole('status', { name: /carregando/i })).not.toBeInTheDocument();
  }, 20000);

  it('mostra membros com nome, e-mail e papel, e os convites pendentes', async () => {
    membersBackend();
    await openPage();

    const [alex, bruno, carla] = rows(await list('Pessoas na equipe'));
    expect(alex).toHaveTextContent('Alex Souza (você)');
    expect(alex).toHaveTextContent(ALEX.email);
    expect(within(alex!).getByText('Admin')).toBeInTheDocument();
    expect(bruno).toHaveTextContent(BRUNO.name);
    expect(bruno).toHaveTextContent(BRUNO.email);
    expect(within(bruno!).getByText('Membro')).toBeInTheDocument();
    expect(bruno).not.toHaveTextContent('(você)');
    expect(carla).toHaveTextContent(CARLA.name);

    const [davi, elisa] = rows(await list('Convites pendentes'));
    expect(davi).toHaveTextContent(DAVI.email);
    expect(davi).toHaveTextContent('Convidado em 24/11/2026');
    expect(within(davi!).getByText('Membro')).toBeInTheDocument();
    expect(within(davi!).getByText('24/11/2026')).toHaveAttribute('datetime', DAVI.createdAt);
    expect(elisa).toHaveTextContent(ELISA.email);
    expect(within(elisa!).getByText('Admin')).toBeInTheDocument();
  });

  it('sem convites pendentes, diz que não há nenhum', async () => {
    membersBackend({ members: [ALEX], invites: [] });
    await openPage();

    expect(await screen.findByText('Nenhum convite pendente.')).toBeInTheDocument();
    expect(screen.queryByRole('list', { name: 'Convites pendentes' })).not.toBeInTheDocument();
  });

  it('os títulos das listas aceitam foco sem virar parada do Tab, e abrir não foca nada', async () => {
    membersBackend();
    await openPage();
    await list('Pessoas na equipe');

    for (const name of ['Pessoas na equipe', 'Convites pendentes']) {
      expect(screen.getByRole('heading', { level: 2, name })).toHaveAttribute('tabindex', '-1');
    }
    expect(document.body).toHaveFocus();
  });

  it('admin vê o formulário, sem a nota de quem não pode mexer', async () => {
    membersBackend();
    await openPage();
    await list('Pessoas na equipe');

    expect(screen.getByRole('region', { name: 'Convidar pessoa' })).toBeInTheDocument();
    expect(screen.queryByText(NOTE)).not.toBeInTheDocument();
  });

  it('membro comum vê as duas listas sem formulário nem ações', async () => {
    membersBackend();
    await openPage({ ...MEMBER, role: 'member' });

    const people = await list('Pessoas na equipe');
    const invites = await list('Convites pendentes');

    expect(screen.getByText(NOTE)).toBeInTheDocument();
    expect(screen.queryByRole('region', { name: 'Convidar pessoa' })).not.toBeInTheDocument();
    expect(screen.queryByRole('textbox')).not.toBeInTheDocument();
    for (const element of [people, invites]) {
      expect(within(element).queryByRole('button')).not.toBeInTheDocument();
    }
  });

  it('enquanto carrega, mostra o esqueleto e ainda não o formulário', async () => {
    server.use(http.get(MEMBERS_URL, () => new Promise<Response>(() => {})));
    await openPage();

    // A casca tem outra região de status, a do andamento da saída.
    const loading = screen.getByRole('status', { busy: true });
    expect(loading).toHaveTextContent('Carregando membros');
    expect(loading).toHaveAttribute('aria-busy', 'true');
    expect(screen.queryByRole('textbox')).not.toBeInTheDocument();
    expect(screen.queryByRole('list', { name: 'Pessoas na equipe' })).not.toBeInTheDocument();
  });

  it('falha ao carregar mostra a faixa, e "Tentar de novo" recupera', async () => {
    server.use(
      http.get(MEMBERS_URL, serverError),
      http.get(JOIN_REQUESTS_URL, () => HttpResponse.json([])),
    );
    const app = await openPage();

    await waitFor(() => expect(banner()).toBeInTheDocument());
    expect(banner()).toHaveTextContent('Não foi possível carregar os membros');
    expect(banner()).toHaveTextContent('Confira sua conexão e tente de novo.');
    expect(screen.queryByRole('textbox')).not.toBeInTheDocument();

    let release = () => {};
    const gate = new Promise<void>((resolve) => (release = resolve));
    server.use(
      http.get(MEMBERS_URL, async () => {
        await gate;
        return HttpResponse.json({ members: [ALEX], invites: [] });
      }),
    );
    await app.user.click(retry());
    await waitFor(() => expect(retry()).toHaveAttribute('aria-disabled', 'true'));
    expect(retry()).toHaveFocus();

    release();

    expect(await list('Pessoas na equipe')).toBeInTheDocument();
    expect(banner()).not.toBeInTheDocument();
    await waitFor(() => expect(peopleTitle()).toHaveFocus());
  });

  it('nova tentativa que falha mantém o foco em "Tentar de novo"', async () => {
    server.use(http.get(MEMBERS_URL, serverError));
    const app = await openPage();
    await waitFor(() => expect(banner()).toBeInTheDocument());
    let calls = 0;
    server.use(
      http.get(MEMBERS_URL, () => {
        calls += 1;
        // 400 não é repetido: a falha da nova tentativa chega na hora.
        return HttpResponse.json({ code: 'INTERNAL', message: 'Erro interno.' }, { status: 400 });
      }),
    );

    await app.user.click(retry());

    await waitFor(() => expect(calls).toBe(1));
    await waitFor(() => expect(retry()).toHaveAttribute('aria-disabled', 'false'));
    expect(retry()).toHaveFocus();
  });

  it('falha ao atualizar avisa e mantém os dados', async () => {
    membersBackend();
    const app = await openPage();
    await list('Pessoas na equipe');
    server.use(http.get(MEMBERS_URL, serverError));

    void app.client.invalidateQueries({ queryKey: ['members'] });

    await waitFor(() => expect(banner()).toBeInTheDocument());
    expect(banner()).toHaveTextContent('Não foi possível atualizar os membros');
    expect(banner()).toHaveTextContent(
      'Mostrando os últimos dados carregados. Confira sua conexão e tente de novo.',
    );
    expect(rows(await list('Pessoas na equipe'))).toHaveLength(3);

    membersBackend();
    await app.user.click(retry());

    await waitFor(() => expect(banner()).not.toBeInTheDocument());
    await waitFor(() => expect(peopleTitle()).toHaveFocus());
  });

  it('403 NOT_INVITED na lista leva à escolha de equipe, com o foco no título', async () => {
    seedSession();
    meAnswers(MEMBER);
    server.use(
      http.get(MEMBERS_URL, () => {
        // A pessoa foi removida: daqui em diante o `/me` também muda de resposta.
        meAnswers(NO_TEAM_CLOSED);
        return HttpResponse.json(
          { code: 'NOT_INVITED', message: 'Você não faz parte da equipe.' },
          { status: 403 },
        );
      }),
    );

    const app = renderApp('/equipe/membros');

    const title = await screen.findByRole('heading', {
      level: 1,
      name: 'Você ainda não faz parte de uma equipe',
    });
    expect(app.path()).toBe('/onboarding');
    await waitFor(() => expect(title).toHaveFocus());
  });

  it('403 NOT_INVITED na lista leva à escolha de equipe mesmo se o /me falhar', async () => {
    seedSession();
    meAnswers(MEMBER);
    let asked = 0;
    server.use(
      http.get(MEMBERS_URL, () => {
        asked += 1;
        meAnswers({ code: 'INTERNAL', message: 'Erro interno.' }, 500);
        return HttpResponse.json(
          { code: 'NOT_INVITED', message: 'Você não faz parte da equipe.' },
          { status: 403 },
        );
      }),
    );

    const app = renderApp('/equipe/membros');

    const title = await screen.findByRole('heading', {
      level: 1,
      name: 'Você ainda não faz parte de uma equipe',
    });
    expect(app.path()).toBe('/onboarding');
    await waitFor(() => expect(title).toHaveFocus());
    // Sem laço: a lista recusada não é pedida de novo.
    await new Promise((resolve) => setTimeout(resolve, 50));
    expect(asked).toBe(1);
    expect(screen.getAllByRole('button').map((item) => item.textContent)).toEqual([
      '>Criar equipe',
      'Sair',
    ]);
  });
});
