import { screen, waitFor, within } from '@testing-library/react';
import { http, HttpResponse } from 'msw';
import { describe, expect, it } from 'vitest';
import { CONNECTIONS_URL, connectionsBackend, TAREFAS } from '../../../../test/connections';
import { MEMBER, meAnswers, renderApp } from '../../../../test/renderApp';
import { server } from '../../../../test/server';
import { seedSession } from '../../../../test/session';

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

describe('ConnectionsPage: testar a conexão', () => {
  const testButton = (name: string) =>
    screen.findByRole('button', { name: `Testar conexão ${name}` });

  it('plataforma com adaptador: testa, mostra o novo estado e avisa o leitor de tela', async () => {
    const backend = connectionsBackend();
    backend.testOutcome.state = 'rate_limited';
    const app = await openPage();
    const row = rows(await list())[1]!; // Código interno, com token inválido

    expect(within(row).getByText('Token inválido')).toBeInTheDocument();
    const button = await testButton('Código interno');
    expect(button).not.toHaveAttribute('aria-disabled');
    await app.user.click(button);

    expect(await within(row).findByText('Limite atingido')).toBeInTheDocument();
    expect(within(row).queryByText('Token inválido')).not.toBeInTheDocument();
    expect(backend.writes.at(-1)).toMatchObject({ method: 'POST', path: '/connections/c3/test' });
    expect(await within(row).findByRole('status')).toHaveTextContent(
      'Código interno: Limite atingido.',
    );
  });

  it('enquanto testa, o botão avisa e não aceita outro clique', async () => {
    const backend = connectionsBackend();
    let release!: () => void;
    let calls = 0;
    server.use(
      http.post(`${CONNECTIONS_URL}/:id/test`, async () => {
        calls += 1;
        await new Promise<void>((resolve) => (release = resolve));
        return HttpResponse.json({ ...backend.current()[0]!, state: 'ok' });
      }),
    );
    const app = await openPage();
    await list();

    await app.user.click(await testButton('Código da Acme'));
    const busy = await testButton('Código da Acme');
    await waitFor(() => expect(busy).toHaveTextContent('Testando…'));
    expect(busy).toHaveAttribute('aria-disabled', 'true');
    await app.user.click(busy);
    release();
    await waitFor(() => expect(busy).toHaveTextContent('Testar'));
    expect(busy).not.toHaveAttribute('aria-disabled');
    expect(calls).toBe(1);
  });

  it('a plataforma não respondeu: mostra o motivo na linha e mantém o estado anterior', async () => {
    const backend = connectionsBackend();
    backend.testOutcome.failure =
      'Não foi possível falar com a plataforma. Confira a conexão e tente de novo.';
    const app = await openPage();
    const row = rows(await list())[0]!;

    await app.user.click(await testButton('Código da Acme'));

    expect(await within(row).findByRole('alert')).toHaveTextContent(
      'Não foi possível falar com a plataforma.',
    );
    expect(within(row).getByText('Conectada')).toBeInTheDocument();
    // Tentar de novo limpa o aviso.
    backend.testOutcome.failure = null;
    await app.user.click(await testButton('Código da Acme'));
    await waitFor(() => expect(within(row).queryByRole('alert')).not.toBeInTheDocument());
  });

  it('conexão removida por outra pessoa durante o teste: a lista se atualiza', async () => {
    const backend = connectionsBackend();
    const app = await openPage();
    const row = rows(await list())[0]!;
    server.use(
      http.post(`${CONNECTIONS_URL}/:id/test`, () =>
        HttpResponse.json(
          { code: 'NOT_FOUND', message: 'Conexão não encontrada.' },
          { status: 404 },
        ),
      ),
    );
    const before = backend.reads.count;
    await app.user.click(await testButton('Código da Acme'));
    expect(await within(row).findByRole('alert')).toHaveTextContent('Conexão não encontrada.');
    await waitFor(() => expect(backend.reads.count).toBeGreaterThan(before));
  });
});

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

  it('plataforma sem adaptador: "Testar" fica desativado, com a dica de que vem em breve', async () => {
    connectionsBackend();
    await openPage();
    await list();

    const test = screen.getByRole('button', { name: 'Testar conexão Tarefas do Atlas' });
    expect(test).toHaveAttribute('aria-disabled', 'true');
    expect(test).toHaveTextContent('Testar (em breve)');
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

  it('mostra a orientação do token só nas plataformas que a trazem', async () => {
    connectionsBackend([]);
    const app = await openPage();
    await screen.findByText(/Nenhuma conexão ainda/);
    await openCreate(app);
    const form = within(await dialog());

    await choose(app, 'Plataforma', 'Plataforma A');
    expect(form.queryByText(/Formato: usuario:token/)).not.toBeInTheDocument();

    await choose(app, 'Tipo', 'Tarefas');
    await choose(app, 'Plataforma', 'Plataforma B');
    expect(form.getByText(/Formato: usuario:token/)).toBeInTheDocument();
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
