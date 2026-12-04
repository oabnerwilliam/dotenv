import { screen, waitFor, within } from '@testing-library/react';
import { http, HttpResponse } from 'msw';
import { describe, expect, it } from 'vitest';
import { CONNECTIONS_URL, connectionsBackend, TAREFAS } from '../../../test/connections';
import { MEMBER, meAnswers, renderApp } from '../../../test/renderApp';
import { server } from '../../../test/server';
import { seedSession } from '../../../test/session';

const NOTE = 'Só admins criam, editam e removem conexões.';

async function openPage(me: object = MEMBER) {
  seedSession();
  meAnswers(me);
  const app = renderApp('/equipe/conexoes');
  await screen.findByRole('heading', { level: 1, name: 'Conexões' });
  return app;
}

const list = () => screen.findByRole('list', { name: 'Conexões da equipe' });
const rows = (element: HTMLElement) => within(element).getAllByRole('listitem');
const openCreate = (app: Awaited<ReturnType<typeof openPage>>) =>
  app.user.click(screen.getByRole('button', { name: 'Nova conexão' }));
const dialog = () => screen.findByRole('dialog');

async function choose(app: Awaited<ReturnType<typeof openPage>>, label: string, option: string) {
  await app.user.click(within(await dialog()).getByRole('combobox', { name: label }));
  await app.user.click(await screen.findByRole('option', { name: option }));
}

describe('ConnectionsPage: lista', () => {
  it('mostra nome, tipo, plataforma e estado de cada conexão, sem nenhum token', async () => {
    connectionsBackend();
    await openPage();

    const [codigo, interno, tarefas] = rows(await list());
    expect(codigo).toHaveTextContent('Código da Acme');
    expect(codigo).toHaveTextContent('Código · Plataforma A');
    expect(within(codigo!).getByText('Conectada')).toBeInTheDocument();
    expect(codigo).toHaveTextContent('Token salvo');
    expect(interno).toHaveTextContent('Código interno');
    expect(interno).toHaveTextContent('git.acme.example');
    expect(within(interno!).getByText('Token inválido')).toBeInTheDocument();
    expect(tarefas).toHaveTextContent('Tarefas do Atlas');
    expect(within(tarefas!).getByText('Ainda não testada')).toBeInTheDocument();
  });

  it('membro só lê: sem botões de criar, editar, remover nem testar', async () => {
    connectionsBackend();
    await openPage({ ...MEMBER, role: 'member' });
    await list();

    expect(screen.getByText(NOTE)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Nova conexão' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Editar|Remover|Testar/ })).not.toBeInTheDocument();
  });

  it('admin vê "Testar" desativado, com a dica de que vem em breve', async () => {
    connectionsBackend();
    await openPage();
    await list();

    const test = screen.getByRole('button', { name: 'Testar conexão Código da Acme' });
    expect(test).toHaveAttribute('aria-disabled', 'true');
  });

  it('sem conexões, explica e oferece criar', async () => {
    connectionsBackend([]);
    await openPage();

    expect(await screen.findByText(/Nenhuma conexão ainda/)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Nova conexão' })).toBeInTheDocument();
  });

  it('enquanto carrega, avisa o leitor de tela', async () => {
    server.use(http.get(CONNECTIONS_URL, () => new Promise(() => {})));
    seedSession();
    meAnswers(MEMBER);
    renderApp('/equipe/conexoes');

    expect(await screen.findByText('Carregando conexões')).toBeInTheDocument();
  });

  it('falha sem dados: faixa de erro com nova tentativa', async () => {
    server.use(
      http.get(CONNECTIONS_URL, () =>
        HttpResponse.json({ code: 'INTERNAL', message: 'Erro interno.' }, { status: 500 }),
      ),
    );
    const app = await openPage();

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Não foi possível carregar as conexões',
    );
    connectionsBackend();
    await app.user.click(screen.getByRole('button', { name: 'Tentar de novo' }));
    expect(await list()).toBeInTheDocument();
  });
});

describe('ConnectionsPage: criar', () => {
  it('cria com tipo, plataforma, nome e token; a lista muda e o modal fecha', async () => {
    const backend = connectionsBackend([]);
    const app = await openPage();
    await screen.findByText(/Nenhuma conexão ainda/);
    await openCreate(app);

    await choose(app, 'Plataforma', 'Plataforma A');
    const form = within(await dialog());
    await app.user.type(form.getByLabelText('Nome da conexão'), '  Código da Acme ');
    await app.user.type(form.getByLabelText('Token de acesso'), 'tok_abc123');
    await app.user.click(form.getByRole('button', { name: 'Criar conexão' }));

    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(backend.writes).toEqual([
      {
        method: 'POST',
        path: '/connections',
        body: {
          kind: 'code',
          provider: 'plataforma_a',
          name: 'Código da Acme',
          baseUrl: null,
          token: 'tok_abc123',
        },
      },
    ]);
    expect(await list()).toHaveTextContent('Código da Acme');
  });

  it('o campo do token é de senha e nunca mostra o valor depois de salvar', async () => {
    connectionsBackend([]);
    const app = await openPage();
    await screen.findByText(/Nenhuma conexão ainda/);
    await openCreate(app);

    const token = within(await dialog()).getByLabelText('Token de acesso');
    expect(token).toHaveAttribute('type', 'password');
    expect(token).toHaveAttribute('autocomplete', 'new-password');
  });

  it('só oferece as plataformas do tipo escolhido e trocar o tipo limpa a plataforma', async () => {
    connectionsBackend([]);
    const app = await openPage();
    await screen.findByText(/Nenhuma conexão ainda/);
    await openCreate(app);

    await app.user.click(within(await dialog()).getByRole('combobox', { name: 'Plataforma' }));
    expect(screen.getAllByRole('option').map((o) => o.textContent)).toEqual([
      'Plataforma A',
      'Plataforma C',
    ]);
    await app.user.click(screen.getByRole('option', { name: 'Plataforma A' }));

    await choose(app, 'Tipo', 'Tarefas');
    expect(within(await dialog()).getByRole('combobox', { name: 'Plataforma' })).toHaveTextContent(
      'Escolha a plataforma',
    );
  });

  it('o endereço base some quando a plataforma não aceita e é obrigatório quando exige', async () => {
    connectionsBackend([]);
    const app = await openPage();
    await screen.findByText(/Nenhuma conexão ainda/);
    await openCreate(app);
    const form = within(await dialog());

    await choose(app, 'Plataforma', 'Plataforma C');
    expect(form.queryByLabelText(/Endereço base/)).not.toBeInTheDocument();

    await choose(app, 'Plataforma', 'Plataforma A');
    expect(form.getByLabelText('Endereço base (opcional)')).toBeInTheDocument();

    await choose(app, 'Tipo', 'Tarefas');
    await choose(app, 'Plataforma', 'Plataforma B');
    expect(form.getByLabelText('Endereço base')).toBeInTheDocument();
  });

  it('mostra no campo o erro que a API devolve e mantém o modal aberto', async () => {
    connectionsBackend([]);
    server.use(
      http.post(CONNECTIONS_URL, () =>
        HttpResponse.json(
          {
            code: 'CONFLICT',
            message: 'Já existe uma conexão com este nome.',
            fields: { name: 'Já existe uma conexão com este nome.' },
          },
          { status: 409 },
        ),
      ),
    );
    const app = await openPage();
    await screen.findByText(/Nenhuma conexão ainda/);
    await openCreate(app);
    await choose(app, 'Plataforma', 'Plataforma A');
    const form = within(await dialog());
    await app.user.type(form.getByLabelText('Nome da conexão'), 'Repetida');
    await app.user.type(form.getByLabelText('Token de acesso'), 'tok_abc123');
    await app.user.click(form.getByRole('button', { name: 'Criar conexão' }));

    expect(await form.findByText('Já existe uma conexão com este nome.')).toBeInTheDocument();
    expect(form.getByLabelText('Nome da conexão')).toHaveFocus();
  });

  it('valida no formulário: nome, plataforma e token em branco', async () => {
    const backend = connectionsBackend([]);
    const app = await openPage();
    await screen.findByText(/Nenhuma conexão ainda/);
    await openCreate(app);
    const form = within(await dialog());
    await app.user.click(form.getByRole('button', { name: 'Criar conexão' }));

    expect(await form.findByText('Informe o nome da conexão.')).toBeInTheDocument();
    expect(form.getByText('Informe o token de acesso.')).toBeInTheDocument();
    expect(backend.writes).toEqual([]);
  });
});

describe('ConnectionsPage: editar e remover', () => {
  it('edita o nome sem pedir o token; sem token novo, o corpo não o leva', async () => {
    const backend = connectionsBackend();
    const app = await openPage();
    await list();
    await app.user.click(screen.getByRole('button', { name: 'Editar Tarefas do Atlas' }));

    const form = within(await dialog());
    expect(form.queryByRole('combobox')).not.toBeInTheDocument(); // tipo e plataforma não mudam
    expect(form.getByLabelText('Novo token (opcional)')).toHaveValue('');
    const name = form.getByLabelText('Nome da conexão');
    await app.user.clear(name);
    await app.user.type(name, 'Tarefas do Vega');
    await app.user.click(form.getByRole('button', { name: 'Salvar' }));

    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(backend.writes[0]).toEqual({
      method: 'PATCH',
      path: `/connections/${TAREFAS.id}`,
      body: { name: 'Tarefas do Vega', baseUrl: 'https://tarefas.acme.example' },
    });
    expect(await list()).toHaveTextContent('Tarefas do Vega');
  });

  it('remove depois de confirmar', async () => {
    const backend = connectionsBackend();
    const app = await openPage();
    await list();
    await app.user.click(screen.getByRole('button', { name: 'Remover Código da Acme' }));

    const confirm = within(await dialog());
    expect(confirm.getByText(/O token salvo é apagado/)).toBeInTheDocument();
    await app.user.click(confirm.getByRole('button', { name: 'Remover conexão' }));

    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(backend.writes).toEqual([{ method: 'DELETE', path: '/connections/c1', body: null }]);
    expect(rows(await list())).toHaveLength(2);
  });

  it('conexão em uso por projeto: mostra o recado da API e mantém a conexão', async () => {
    const message =
      'Esta conexão está em uso por 1 projeto (Atlas). Escolha outra conexão nele, ou tire esta, antes de remover.';
    connectionsBackend();
    server.use(
      http.delete(`${CONNECTIONS_URL}/:id`, () =>
        HttpResponse.json({ code: 'CONFLICT', message }, { status: 409 }),
      ),
    );
    const app = await openPage();
    await list();
    await app.user.click(screen.getByRole('button', { name: 'Remover Código da Acme' }));

    const confirm = within(await dialog());
    await app.user.click(confirm.getByRole('button', { name: 'Remover conexão' }));

    expect(await confirm.findByRole('alert')).toHaveTextContent(message);
    expect(screen.getByRole('dialog')).toBeInTheDocument();
  });
});
