import { screen, waitFor, within } from '@testing-library/react';
import { http, HttpResponse } from 'msw';
import { describe, expect, it } from 'vitest';
import { DIANA, ENZO, JOIN_REQUESTS_URL, membersBackend } from '../../../../test/members';
import { MEMBER, meAnswers, renderApp } from '../../../../test/renderApp';
import { server } from '../../../../test/server';
import { seedSession } from '../../../../test/session';

const MEMBERS = {
  members: [
    {
      id: 'm1',
      userId: 'u1',
      name: 'Alex Souza',
      email: 'alex@acme.example',
      role: 'admin' as const,
    },
  ],
  invites: [],
};

async function openPage(me: object = MEMBER) {
  seedSession();
  meAnswers(me);
  const app = renderApp('/equipe/membros');
  await screen.findByRole('heading', { level: 1, name: 'Membros' });
  return app;
}

const panel = () => screen.findByRole('list', { name: /Pedidos de entrada/ });

describe('Pedidos de entrada na tela de Membros', () => {
  it('o admin vê quem pediu, com e-mail e data, e a contagem no título', async () => {
    membersBackend(MEMBERS, [DIANA, ENZO]);
    await openPage();

    const [diana, enzo] = within(await panel()).getAllByRole('listitem');
    expect(diana).toHaveTextContent('Diana Mota');
    expect(diana).toHaveTextContent('diana@lyra.example');
    expect(diana).toHaveTextContent('Pediu em 14/12/2026');
    expect(enzo).toHaveTextContent('Enzo Vaz');
    expect(screen.getByRole('heading', { level: 2, name: 'Pedidos de entrada 2' })).toBeVisible();
    // O pedido aparece antes do convite: é o que espera uma decisão.
    const titles = screen.getAllByRole('heading', { level: 2 }).map((item) => item.textContent);
    expect(titles.indexOf('Pedidos de entrada 2')).toBeLessThan(titles.indexOf('Convidar pessoa'));
  });

  it('sem pedidos, explica por que a lista está vazia', async () => {
    membersBackend(MEMBERS, []);
    await openPage();

    expect(await screen.findByText(/Nenhum pedido esperando/)).toBeVisible();
  });

  it('quem é membro comum não vê o painel nem consulta a lista', async () => {
    membersBackend(MEMBERS, [DIANA]);
    let asked = 0;
    server.use(
      http.get(JOIN_REQUESTS_URL, () => {
        asked += 1;
        return HttpResponse.json([DIANA]);
      }),
    );
    await openPage({ ...MEMBER, role: 'member' });
    await screen.findByRole('list', { name: 'Pessoas na equipe' });
    await new Promise((resolve) => setTimeout(resolve, 100));

    expect(screen.queryByRole('heading', { name: /Pedidos de entrada/ })).toBeNull();
    expect(asked).toBe(0);
  });

  it('aprovar pede o papel (padrão Membro), envia e tira o pedido da lista', async () => {
    const backend = membersBackend(MEMBERS, [DIANA, ENZO]);
    const { user } = await openPage();

    await user.click(await screen.findByRole('button', { name: /Aprovar o pedido de Diana Mota/ }));
    const dialog = await screen.findByRole('dialog', { name: 'Aprovar pedido' });
    expect(within(dialog).getByRole('radio', { name: 'Membro' })).toBeChecked();
    await user.click(within(dialog).getByRole('radio', { name: 'Admin' }));
    await user.click(within(dialog).getByRole('button', { name: 'Aprovar' }));

    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(backend.writes).toEqual([
      { method: 'POST', path: '/join-requests/r1/approve', body: { role: 'admin' } },
    ]);
    expect(within(await panel()).getAllByRole('listitem')).toHaveLength(1);
    // A pessoa já está entre os membros.
    const people = await screen.findByRole('list', { name: 'Pessoas na equipe' });
    await waitFor(() => expect(people).toHaveTextContent('Diana Mota'));
    // O foco não se perde com a linha que sumiu.
    await waitFor(() => expect(document.body).not.toHaveFocus());
  });

  it('recusar confirma, envia e avisa que nada é enviado à pessoa', async () => {
    const backend = membersBackend(MEMBERS, [DIANA]);
    const { user } = await openPage();

    await user.click(await screen.findByRole('button', { name: /Recusar o pedido de Diana Mota/ }));
    const dialog = await screen.findByRole('dialog', { name: 'Recusar pedido' });
    expect(dialog).toHaveTextContent('Nenhum aviso é enviado.');
    await user.click(within(dialog).getByRole('button', { name: 'Recusar pedido' }));

    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(backend.writes).toEqual([
      { method: 'POST', path: '/join-requests/r1/reject', body: null },
    ]);
    expect(await screen.findByText(/Nenhum pedido esperando/)).toBeVisible();
    expect(screen.getByRole('heading', { level: 2, name: 'Pedidos de entrada' })).toHaveFocus();
  });

  it('se a pessoa já entrou em outra equipe, mostra o motivo e não deixa tentar de novo', async () => {
    membersBackend(MEMBERS, [DIANA]);
    const { user } = await openPage();
    server.use(
      http.post(`${JOIN_REQUESTS_URL}/r1/approve`, () => {
        server.use(http.get(JOIN_REQUESTS_URL, () => HttpResponse.json([])));
        return HttpResponse.json(
          {
            code: 'STATE_CHANGED',
            message: 'Esta pessoa já entrou em outra equipe. O pedido foi cancelado.',
          },
          { status: 409 },
        );
      }),
    );

    await user.click(await screen.findByRole('button', { name: /Aprovar o pedido de Diana Mota/ }));
    const dialog = await screen.findByRole('dialog', { name: 'Aprovar pedido' });
    await user.click(within(dialog).getByRole('button', { name: 'Aprovar' }));

    expect(await within(dialog).findByText(/já entrou em outra equipe/)).toBeVisible();
    expect(within(dialog).getByRole('button', { name: 'Aprovar' })).toBeDisabled();
    // A lista foi atualizada por trás do modal.
    await waitFor(() => expect(screen.getByText(/Nenhum pedido esperando/)).toBeVisible());
  });

  it('pedido que outro admin já decidiu some da lista com o aviso no modal', async () => {
    const backend = membersBackend(MEMBERS, [DIANA]);
    const { user } = await openPage();
    await screen.findByRole('button', { name: /Recusar o pedido de Diana Mota/ });
    backend.setRequests([]);

    await user.click(screen.getByRole('button', { name: /Recusar o pedido de Diana Mota/ }));
    const dialog = await screen.findByRole('dialog', { name: 'Recusar pedido' });
    await user.click(within(dialog).getByRole('button', { name: 'Recusar pedido' }));

    expect(await within(dialog).findByRole('alert')).toBeVisible();
    await waitFor(() => expect(screen.getByText(/Nenhum pedido esperando/)).toBeVisible());
  });

  it('se a lista de pedidos falhar, mostra a faixa e deixa tentar de novo', async () => {
    membersBackend(MEMBERS, []);
    server.use(
      http.get(JOIN_REQUESTS_URL, () =>
        HttpResponse.json({ code: 'INTERNAL', message: 'Erro interno.' }, { status: 500 }),
      ),
    );
    const { user } = await openPage();

    expect(
      await screen.findByText('Não foi possível carregar os pedidos de entrada'),
    ).toBeVisible();
    server.use(http.get(JOIN_REQUESTS_URL, () => HttpResponse.json([DIANA])));
    await user.click(screen.getByRole('button', { name: 'Tentar de novo' }));

    expect(await panel()).toBeVisible();
  });
});
