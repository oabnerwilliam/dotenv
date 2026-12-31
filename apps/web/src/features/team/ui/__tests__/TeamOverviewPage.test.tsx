import { screen, waitFor, within } from '@testing-library/react';
import { http, HttpResponse } from 'msw';
import { describe, expect, it } from 'vitest';
import {
  CODIGO,
  CONNECTIONS_URL,
  connectionsBackend,
  INTERNA,
  TAREFAS,
} from '../../../../test/connections';
import { ALEX, BRUNO, CARLA, DAVI, MEMBERS_URL, membersBackend } from '../../../../test/members';
import { ATLAS, projectsAnswers, projectsHeld } from '../../../../test/projects';
import { MEMBER, meAnswers, renderApp } from '../../../../test/renderApp';
import { server } from '../../../../test/server';
import { seedSession } from '../../../../test/session';

async function openOverview() {
  seedSession();
  meAnswers(MEMBER);
  const app = renderApp('/equipe');
  await screen.findByRole('heading', { level: 1, name: 'Acme' });
  return app;
}

const panel = (name: string) => screen.getByRole('region', { name });
const failing = (url: string) =>
  server.use(
    http.get(url, () =>
      HttpResponse.json({ code: 'INTERNAL', message: 'Erro interno.' }, { status: 500 }),
    ),
  );

describe('TeamOverviewPage', () => {
  it('mostra o nome da equipe como título, o caminho e o endereço em mono', async () => {
    membersBackend();
    connectionsBackend();
    await openOverview();

    expect(screen.getByText('~/equipe')).toBeInTheDocument();
    const address = screen.getByText('acme');
    expect(address).toHaveClass('font-mono');
    expect(screen.getByText('Endereço')).toBeInTheDocument();
  });

  it('o painel Membros resume pessoas, admins e convites e leva à página', async () => {
    membersBackend();
    connectionsBackend();
    const app = await openOverview();

    const members = panel('Membros');
    expect(await within(members).findByText('3 pessoas · 2 admins')).toBeInTheDocument();
    expect(within(members).getByText('2 convites pendentes')).toBeInTheDocument();

    await app.user.click(within(members).getByRole('link', { name: 'Ver membros' }));
    expect(await screen.findByRole('heading', { level: 1, name: 'Membros' })).toBeInTheDocument();
    expect(app.path()).toBe('/equipe/membros');
  });

  it('usa o singular e diz quando não há convite', async () => {
    membersBackend({ members: [{ ...ALEX }], invites: [] });
    connectionsBackend();
    await openOverview();

    const members = panel('Membros');
    expect(await within(members).findByText('1 pessoa · 1 admin')).toBeInTheDocument();
    expect(within(members).getByText('Nenhum convite pendente')).toBeInTheDocument();
  });

  it('um convite e nenhum admin além de você', async () => {
    membersBackend({ members: [ALEX, BRUNO], invites: [DAVI] });
    connectionsBackend();
    await openOverview();

    const members = panel('Membros');
    expect(await within(members).findByText('2 pessoas · 1 admin')).toBeInTheDocument();
    expect(within(members).getByText('1 convite pendente')).toBeInTheDocument();
  });

  it('o painel Conexões lista nome, tipo e estado de cada conexão e leva à página', async () => {
    membersBackend();
    connectionsBackend([CODIGO, INTERNA, TAREFAS]);
    const app = await openOverview();

    const connections = panel('Conexões');
    const list = await within(connections).findByRole('list', { name: 'Conexões' });
    const rows = within(list).getAllByRole('listitem');
    expect(rows).toHaveLength(3);
    expect(rows[0]).toHaveTextContent('Código da Acme');
    expect(rows[0]).toHaveTextContent('Código · Plataforma A');
    expect(rows[0]).toHaveTextContent('Conectada');
    expect(rows[1]).toHaveTextContent('Token inválido');
    expect(rows[2]).toHaveTextContent('Tarefas · Plataforma B');
    expect(rows[2]).toHaveTextContent('Ainda não testada');

    await app.user.click(within(connections).getByRole('link', { name: 'Ver conexões' }));
    expect(await screen.findByRole('heading', { level: 1, name: 'Conexões' })).toBeInTheDocument();
    expect(app.path()).toBe('/equipe/conexoes');
  });

  it('sem conexão, diz que ainda não há nenhuma', async () => {
    membersBackend();
    connectionsBackend([]);
    await openOverview();

    const connections = panel('Conexões');
    expect(await within(connections).findByText('Nenhuma conexão ainda.')).toBeInTheDocument();
    expect(within(connections).queryByRole('list')).not.toBeInTheDocument();
  });

  it('enquanto carrega, cada painel avisa sozinho e os links já funcionam', async () => {
    let release!: () => void;
    const gate = new Promise<void>((resolve) => (release = resolve));
    server.use(
      http.get(MEMBERS_URL, async () => {
        await gate;
        return HttpResponse.json({ members: [ALEX, CARLA], invites: [] });
      }),
    );
    connectionsBackend();
    await openOverview();

    const members = panel('Membros');
    expect(within(members).getByRole('status')).toHaveAttribute('aria-busy', 'true');
    expect(within(members).getByText('Carregando membros')).toBeInTheDocument();
    expect(within(members).getByRole('link', { name: 'Ver membros' })).toHaveAttribute(
      'href',
      '/equipe/membros',
    );
    // O outro painel não espera por este.
    expect(await within(panel('Conexões')).findByText('Código da Acme')).toBeInTheDocument();

    release();
    expect(await within(members).findByText('2 pessoas · 2 admins')).toBeInTheDocument();
    expect(within(members).queryByRole('status')).not.toBeInTheDocument();
  });

  it('a falha de um painel não derruba o outro, e tentar de novo traz o resumo', async () => {
    membersBackend();
    failing(CONNECTIONS_URL);
    const app = await openOverview();

    const connections = panel('Conexões');
    expect(
      await within(connections).findByText('Não foi possível carregar o resumo.'),
    ).toBeInTheDocument();
    expect(within(panel('Membros')).getByText('3 pessoas · 2 admins')).toBeInTheDocument();
    expect(within(connections).getByRole('link', { name: 'Ver conexões' })).toBeInTheDocument();

    connectionsBackend([CODIGO]);
    await app.user.click(within(connections).getByRole('button', { name: 'Tentar de novo' }));
    expect(await within(connections).findByText('Código da Acme')).toBeInTheDocument();
    expect(within(connections).queryByText('Não foi possível carregar o resumo.')).toBeNull();
  });

  it('a falha dos membros aparece só no painel deles', async () => {
    failing(MEMBERS_URL);
    connectionsBackend();
    await openOverview();

    expect(
      await within(panel('Membros')).findByText('Não foi possível carregar o resumo.'),
    ).toBeInTheDocument();
    expect(within(panel('Conexões')).getByText('Código da Acme')).toBeInTheDocument();
  });

  it('aparece sem esperar a lista de projetos, e com ela falhando', async () => {
    membersBackend();
    connectionsBackend();
    projectsHeld([ATLAS]);
    await openOverview();
    expect(screen.queryByText('Carregando projetos')).not.toBeInTheDocument();
  });

  it('com a lista de projetos falhando, mostra a faixa sem outro título', async () => {
    membersBackend();
    connectionsBackend();
    projectsAnswers({ code: 'INTERNAL', message: 'Erro interno.' }, 500);
    await openOverview();

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Não foi possível carregar os projetos',
    );
    await waitFor(() =>
      expect(screen.getAllByRole('heading', { level: 1 }).map((h) => h.textContent)).toEqual([
        'Acme',
      ]),
    );
  });
});
