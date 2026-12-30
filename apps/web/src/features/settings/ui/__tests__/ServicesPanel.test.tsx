import type { Service } from '@env/shared';
import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { http, HttpResponse } from 'msw';
import { describe, expect, it } from 'vitest';
import { ATLAS, projectsBackend } from '../../../../test/projects';
import { MEMBER, meAnswers, renderApp } from '../../../../test/renderApp';
import { server } from '../../../../test/server';
import { seedSession } from '../../../../test/session';
import {
  BATCH,
  REPOSITORIES,
  SERVER,
  SERVICES_URL,
  settingsBackend,
  UI,
} from '../../../../test/settings';

const LIMIT_MESSAGE = 'Um projeto pode ter no máximo 50 serviços.';

const panel = () => screen.getByRole('region', { name: 'Serviços' });
const heading = () => screen.getByRole('heading', { level: 1, name: 'Serviços' });
const button = (name: string) => within(panel()).getByRole('button', { name });
const status = () => within(panel()).getByRole('status');
const list = () => within(panel()).getByRole('list', { name: 'Serviços' });
const rows = () => within(list()).getAllByRole('listitem');
// A primeira célula é a posição; a segunda, o nome.
const rowNames = () => rows().map((row) => row.children[1]?.textContent);

async function openPanel(
  services: Service[] = [UI, SERVER, BATCH],
  extra: Parameters<typeof settingsBackend>[0] = {},
) {
  const backend = settingsBackend({ services, ...extra });
  seedSession();
  meAnswers(MEMBER);
  projectsBackend([ATLAS]);
  const app = renderApp('/p/atlas/configuracoes/servicos');
  await screen.findByRole('button', { name: 'Novo serviço' });
  return { ...app, backend };
}

type App = Awaited<ReturnType<typeof openPanel>>;

async function openModal(app: App, trigger: string, title: string) {
  await app.user.click(button(trigger));
  const dialog = await screen.findByRole('dialog', { name: title });
  const modal = within(dialog);
  return {
    dialog,
    name: modal.getByRole('textbox', { name: 'Nome do serviço' }),
    repository: modal.getByRole('textbox', { name: 'Caminho do repositório (opcional)' }),
    branch: modal.getByRole('textbox', { name: 'Branch base' }),
    submit: modal.getByRole('button', { name: /^(Criar serviço|Salvar)$/ }),
    cancel: modal.getByRole('button', { name: 'Cancelar' }),
    status: modal.getByRole('status'),
    banner: () => modal.queryByRole('alert'),
  };
}

const openNew = (app: App) => openModal(app, 'Novo serviço', 'Novo serviço');
const openEdit = (app: App) => openModal(app, 'Editar server', 'Editar serviço');

async function openRemove(app: App) {
  await app.user.click(button('Remover server'));
  const dialog = await screen.findByRole('dialog', { name: 'Remover serviço' });
  const modal = within(dialog);
  return {
    dialog,
    confirm: modal.getByRole('button', { name: 'Remover serviço' }),
    cancel: modal.getByRole('button', { name: 'Cancelar' }),
    close: modal.getByRole('button', { name: 'Fechar' }),
    status: modal.getByRole('status'),
    banner: () => modal.queryByRole('alert'),
  };
}

const closed = () => waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());

const failure = (code: string, message: string, status: number, fields?: object) => () =>
  HttpResponse.json({ code, message, fields }, { status });

/** Segura a resposta até o teste liberar, contando os pedidos. */
function held(method: 'post' | 'put' | 'delete', url: string, respond: () => Response) {
  let release = () => {};
  const gate = new Promise<void>((resolve) => (release = resolve));
  const calls = { count: 0 };
  server.use(
    http[method](url, async () => {
      calls.count += 1;
      await gate;
      return respond();
    }),
  );
  return { calls, release: () => release() };
}

const isOff = (name: string) => {
  expect(button(name)).toHaveAttribute('aria-disabled', 'true');
  // `disabled` tiraria o foco do botão.
  expect(button(name)).toBeEnabled();
};
const isOn = (name: string) => expect(button(name)).toHaveAttribute('aria-disabled', 'false');

describe('ServicesPanel: repositórios da conexão', () => {
  const picker = (dialog: HTMLElement) =>
    within(dialog).findByRole('combobox', { name: 'Escolher da conexão' });

  it('escolher um repositório da lista preenche o caminho e o endereço', async () => {
    const app = await openPanel([UI]);
    const form = await openNew(app);
    await app.user.type(form.name, 'batch');
    await app.user.click(await picker(form.dialog));
    await app.user.click(await screen.findByRole('option', { name: 'acme/atlas-batch' }));

    expect(form.repository).toHaveValue('acme/atlas-batch');
    expect(
      within(form.dialog).getByRole('textbox', { name: 'Endereço do repositório (opcional)' }),
    ).toHaveValue('https://git.acme.example/acme/atlas-batch');

    await app.user.click(form.submit);
    await waitFor(() => expect(app.backend.writes).toHaveLength(1));
    expect(app.backend.writes[0]!.body).toMatchObject({
      name: 'batch',
      repositoryExternalId: 'acme/atlas-batch',
      repositoryUrl: 'https://git.acme.example/acme/atlas-batch',
    });
  });

  it('só com o teclado: escolher da lista deixa o foco dentro do modal, no seletor', async () => {
    const app = await openPanel([UI]);
    const form = await openNew(app);
    const combo = await picker(form.dialog);
    combo.focus();

    // Abrir destaca o primeiro (atlas-ui); a seta desce para o segundo.
    await app.user.keyboard('{Enter}');
    await screen.findByRole('option', { name: 'acme/atlas-server' });
    await app.user.keyboard('{ArrowDown}{Enter}');

    await waitFor(() => expect(form.repository).toHaveValue('acme/atlas-server'));
    expect(screen.queryByRole('option')).not.toBeInTheDocument();
    // O foco não some para o `body`: continua dentro do modal, no seletor.
    expect(form.dialog).toContainElement(document.activeElement as HTMLElement);
    expect(document.activeElement).toBe(combo);
  });

  it('digitar o caminho continua possível, com a lista à mão', async () => {
    const app = await openPanel([UI]);
    const form = await openNew(app);
    await picker(form.dialog);
    await app.user.type(form.name, 'x');
    await app.user.type(form.repository, 'acme/outro');
    expect(form.repository).toHaveValue('acme/outro');
  });

  it('lista incompleta: avisa que há mais repositórios do que os mostrados', async () => {
    const app = await openPanel([UI], {
      repositories: { ...REPOSITORIES, complete: false },
    });
    const form = await openNew(app);
    expect(await within(form.dialog).findByText(/Há mais repositórios/)).toBeInTheDocument();
  });

  it('a plataforma não respondeu: explica e deixa digitar', async () => {
    const app = await openPanel([UI], { repositories: null });
    const form = await openNew(app);
    expect(
      await within(form.dialog).findByText(/Não foi possível ler a lista da conexão/),
    ).toBeInTheDocument();
    expect(
      within(form.dialog).queryByRole('combobox', { name: 'Escolher da conexão' }),
    ).not.toBeInTheDocument();
    await app.user.type(form.repository, 'acme/qualquer');
    expect(form.repository).toHaveValue('acme/qualquer');
  });

  it('sem conexão de código, nem pede a lista', async () => {
    const backend = settingsBackend({ services: [UI], connections: { code: null, tracker: null } });
    seedSession();
    meAnswers(MEMBER);
    projectsBackend([ATLAS]);
    const app = renderApp('/p/atlas/configuracoes/servicos');
    await screen.findByRole('button', { name: 'Novo serviço' });
    await app.user.click(button('Novo serviço'));
    const dialog = await screen.findByRole('dialog', { name: 'Novo serviço' });
    expect(
      within(dialog).queryByRole('combobox', { name: 'Escolher da conexão' }),
    ).not.toBeInTheDocument();
    expect(backend.reads.repositories).toBe(0);
  });

  it('marca "conferir" no serviço cujo repositório não está na lista completa', async () => {
    const missing = { ...SERVER, repositoryExternalId: 'acme/sumiu' };
    await openPanel([UI, missing, BATCH]);
    await waitFor(() =>
      expect(within(rows()[1]!).getByText(/Fora da lista da conexão/)).toBeVisible(),
    );
    expect(within(rows()[0]!).queryByText(/Fora da lista/)).not.toBeInTheDocument();
    // Sem caminho informado, não há o que conferir.
    expect(within(rows()[2]!).queryByText(/Fora da lista/)).not.toBeInTheDocument();
  });

  it('não marca o caminho que só difere nas maiúsculas', async () => {
    const mixed = { ...SERVER, repositoryExternalId: 'Acme/Atlas-Server' };
    const app = await openPanel([mixed]);
    await waitFor(() => expect(app.backend.reads.repositories).toBeGreaterThan(0));
    await new Promise((resolve) => setTimeout(resolve, 50));
    expect(within(rows()[0]!).queryByText(/Fora da lista/)).not.toBeInTheDocument();
    expect(rows()[0]).toHaveTextContent('Acme/Atlas-Server');
  });

  it.each([
    ['incompleta', { ...REPOSITORIES, complete: false }],
    ['com falha', null],
  ])('não marca nada quando a lista veio %s', async (_name, repositories) => {
    const missing = { ...SERVER, repositoryExternalId: 'acme/sumiu' };
    const app = await openPanel([missing], { repositories });
    await waitFor(() => expect(app.backend.reads.repositories).toBeGreaterThan(0));
    await new Promise((resolve) => setTimeout(resolve, 50));
    expect(within(rows()[0]!).queryByText(/Fora da lista/)).not.toBeInTheDocument();
  });
});

describe('ServicesPanel: repositório e conexão de código', () => {
  it('sem conexão de código no projeto, os campos do repositório só leem e explicam', async () => {
    const backend = settingsBackend({
      services: [SERVER],
      connections: { code: null, tracker: null },
    });
    seedSession();
    meAnswers(MEMBER);
    projectsBackend([ATLAS]);
    const app = renderApp('/p/atlas/configuracoes/servicos');
    await screen.findByRole('button', { name: 'Novo serviço' });
    await app.user.click(button('Editar server'));
    const dialog = await screen.findByRole('dialog', { name: 'Editar serviço' });
    const repo = within(dialog).getByRole('textbox', { name: 'Caminho do repositório (opcional)' });

    await waitFor(() => expect(repo).toHaveAttribute('readonly'));
    expect(repo).toHaveValue('acme/atlas-server');
    expect(repo).toHaveAccessibleDescription(/Escolha a conexão de código do projeto/);
    expect(backend.writes).toEqual([]);
  });

  it('com conexão, grava o caminho e o endereço do repositório', async () => {
    const app = await openPanel([SERVER]);
    await app.user.click(button('Editar server'));
    const dialog = await screen.findByRole('dialog', { name: 'Editar serviço' });
    const modal = within(dialog);
    const url = modal.getByRole('textbox', { name: 'Endereço do repositório (opcional)' });

    await app.user.type(url, 'https://example.com/acme/atlas-server');
    await app.user.click(modal.getByRole('button', { name: 'Salvar' }));

    await waitFor(() => expect(app.backend.writes).toHaveLength(1));
    expect(app.backend.writes[0]!.body).toEqual({
      name: 'server',
      repositoryExternalId: 'acme/atlas-server',
      repositoryUrl: 'https://example.com/acme/atlas-server',
      baseBranch: 'main',
      version: 0,
    });
  });

  it('endereço sem https é recusado no campo', async () => {
    const app = await openPanel([SERVER]);
    await app.user.click(button('Editar server'));
    const dialog = await screen.findByRole('dialog', { name: 'Editar serviço' });
    const modal = within(dialog);

    await app.user.type(
      modal.getByRole('textbox', { name: 'Endereço do repositório (opcional)' }),
      'http://example.com/x',
    );
    await app.user.click(modal.getByRole('button', { name: 'Salvar' }));

    expect(await modal.findByText('O endereço do repositório precisa usar https.')).toBeVisible();
    expect(app.backend.writes).toEqual([]);
  });
});

describe('ServicesPanel', () => {
  it('lista na ordem, com repositório "—" quando vazio', async () => {
    await openPanel();

    expect(list().tagName).toBe('OL');
    expect(rowNames()).toEqual(['ui', 'server', 'batch']);
    const [ui, , batch] = rows();
    expect(ui!.children[0]).toHaveTextContent('1');
    expect(ui!.children[0]).toHaveAttribute('aria-hidden', 'true');
    expect(
      within(ui!)
        .getAllByRole('term')
        .map((term) => term.textContent),
    ).toEqual(['Repositório', 'Branch base']);
    expect(within(ui!).getByText('acme/atlas-ui')).toHaveClass('font-mono');
    expect(within(batch!).getByText('—')).toHaveAttribute('aria-hidden', 'true');
    expect(within(batch!).getByText('Não informado')).toHaveClass('sr-only');
    expect(within(batch!).getByText('master')).toHaveClass('font-mono');
    expect(
      within(ui!)
        .getAllByRole('button')
        .map((item) => item.getAttribute('aria-label')),
    ).toEqual(['Subir ui', 'Descer ui', 'Editar ui', 'Remover ui']);
    expect(button('Subir ui')).toHaveAttribute('title', 'Subir');
    expect(button('Descer ui')).toHaveAttribute('title', 'Descer');
    expect(status()).toBeEmptyDOMElement();
    expect(heading()).toHaveAttribute('tabindex', '-1');
  });

  it('vazio mostra o aviso e o botão de incluir', async () => {
    await openPanel([]);

    expect(within(panel()).getByText('Nenhum serviço cadastrado.')).toBeInTheDocument();
    expect(within(panel()).queryByRole('list')).not.toBeInTheDocument();
    expect(button('Novo serviço')).toBeInTheDocument();
  });

  it('com 50 serviços, "Novo serviço" fica desativado e explica por quê', async () => {
    const many = Array.from({ length: 50 }, (_, index) => ({
      ...UI,
      id: `s${index}`,
      name: `modulo-${index + 1}`,
      order: index,
    }));
    const app = await openPanel(many);

    isOff('Novo serviço');
    expect(button('Novo serviço')).toHaveAccessibleDescription(LIMIT_MESSAGE);
    await app.user.click(button('Novo serviço'));

    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });
});

describe('ordenar', () => {
  it('as pontas ficam desativadas e não enviam nada', async () => {
    const app = await openPanel();

    isOff('Subir ui');
    isOff('Descer batch');
    isOn('Descer ui');
    isOn('Subir batch');
    await app.user.click(button('Subir ui'));
    await app.user.click(button('Descer batch'));

    expect(app.backend.writes).toEqual([]);
  });

  it('descer troca a ordem, anuncia a posição e mantém o foco', async () => {
    const app = await openPanel();
    const down = button('Descer ui');

    await app.user.click(down);

    await waitFor(() => expect(rowNames()).toEqual(['server', 'ui', 'batch']));
    expect(app.backend.writes).toEqual([
      { method: 'PUT', path: '/projects/atlas/services/order', body: { ids: ['s2', 's1', 's3'] } },
    ]);
    expect(status()).toHaveTextContent('ui movido para a posição 2 de 3.');
    expect(button('Descer ui')).toBe(down);
    expect(down).toHaveFocus();
  });

  it('ao chegar na ponta, o botão fica desativado sem perder o foco', async () => {
    const app = await openPanel();
    const up = button('Subir server');

    await app.user.click(up);

    await waitFor(() => expect(rowNames()).toEqual(['server', 'ui', 'batch']));
    isOff('Subir server');
    expect(up).toHaveFocus();
  });

  it('a lista só muda com a resposta, e dois cliques enviam um pedido só', async () => {
    const app = await openPanel();
    const swapped = [{ ...SERVER, order: 0 }, { ...UI, order: 1 }, BATCH];
    const request = held('put', `${SERVICES_URL}/order`, () => {
      app.backend.set({ services: swapped });
      return HttpResponse.json(swapped);
    });

    await app.user.dblClick(button('Descer ui'));
    await app.user.click(button('Subir batch'));

    await waitFor(() => expect(status()).toHaveTextContent('Salvando a ordem…'));
    expect(rowNames()).toEqual(['ui', 'server', 'batch']);
    for (const name of ['ui', 'server', 'batch']) {
      isOff(`Subir ${name}`);
      isOff(`Descer ${name}`);
    }
    for (const name of ['Editar ui', 'Remover ui', 'Novo serviço']) {
      expect(button(name)).not.toHaveAttribute('aria-disabled', 'true');
    }
    request.release();
    await waitFor(() => expect(rowNames()).toEqual(['server', 'ui', 'batch']));
    expect(request.calls.count).toBe(1);
  });

  it.each([
    ['STATE_CHANGED', 409, 'A lista de serviços mudou. Confira e tente de novo.'],
    ['NOT_FOUND', 404, 'Serviço não encontrado.'],
  ])('falha %s mostra o aviso e a ordem do servidor', async (code, httpStatus, message) => {
    const app = await openPanel();
    server.use(http.put(`${SERVICES_URL}/order`, failure(code, message, httpStatus)));
    app.backend.set({ services: [BATCH, UI, SERVER] });

    await app.user.click(button('Descer ui'));

    const banner = await within(panel()).findByRole('alert');
    expect(banner).toHaveTextContent('Não foi possível mudar a ordem');
    expect(banner).toHaveTextContent(message);
    expect(within(banner).queryByRole('button')).not.toBeInTheDocument();
    await waitFor(() => expect(rowNames()).toEqual(['batch', 'ui', 'server']));
    expect(button('Descer ui')).toHaveFocus();
    expect(status()).toBeEmptyDOMElement();
  });

  it('sem resposta, avisa da conexão, e o aviso some no próximo pedido', async () => {
    const app = await openPanel();
    server.use(http.put(`${SERVICES_URL}/order`, () => HttpResponse.error(), { once: true }));
    await app.user.click(button('Descer ui'));
    const banner = await within(panel()).findByRole('alert');
    expect(banner).toHaveTextContent('Confira sua conexão e tente de novo.');
    expect(rowNames()).toEqual(['ui', 'server', 'batch']);
    expect(button('Descer ui')).toHaveFocus();

    await app.user.click(button('Descer ui'));

    await waitFor(() => expect(rowNames()).toEqual(['server', 'ui', 'batch']));
    expect(within(panel()).queryByRole('alert')).not.toBeInTheDocument();
  });

  it('se a linha movida sumiu da lista atualizada, o foco vai ao título', async () => {
    const app = await openPanel();
    server.use(http.put(`${SERVICES_URL}/order`, failure('STATE_CHANGED', 'A lista mudou.', 409)));
    app.backend.set({ services: [SERVER, BATCH] });

    await app.user.click(button('Descer ui'));

    await waitFor(() => expect(rowNames()).toEqual(['server', 'batch']));
    await waitFor(() => expect(heading()).toHaveFocus());
  });
});

describe('ServiceModal', () => {
  it('criar começa com branch base main e o foco no nome', async () => {
    const app = await openPanel();

    const modal = await openNew(app);

    expect(modal.name).toHaveValue('');
    expect(modal.name).toHaveFocus();
    expect(modal.repository).toHaveValue('');
    expect(modal.branch).toHaveValue('main');
    for (const field of [modal.name, modal.repository, modal.branch]) {
      expect(field).toHaveClass('font-mono');
    }
    expect(modal.name).toHaveAccessibleDescription(
      'Por exemplo, ui ou server. Não pode repetir no projeto.',
    );
    expect(modal.repository).toHaveAccessibleDescription(
      'Na conexão de código do projeto, como a plataforma o chama. Por exemplo, acme/atlas-ui.',
    );
    expect(modal.branch).toHaveAccessibleDescription(
      'Branch em que o serviço fica quando o ambiente está livre.',
    );
  });

  it('criar envia, fecha e põe a linha no fim, com o foco no botão', async () => {
    const app = await openPanel();
    const modal = await openNew(app);
    await app.user.type(modal.name, 'Menu');

    await app.user.click(modal.submit);

    await closed();
    expect(app.backend.writes).toEqual([
      {
        method: 'POST',
        path: '/projects/atlas/services',
        body: { name: 'Menu', repositoryExternalId: null, repositoryUrl: null, baseBranch: 'main' },
      },
    ]);
    await waitFor(() => expect(rowNames()).toEqual(['ui', 'server', 'batch', 'Menu']));
    await waitFor(() => expect(button('Novo serviço')).toHaveFocus());
  });

  describe('outra pessoa alterou o serviço', () => {
    it('recusa sem perder o que foi digitado; Recarregar traz o atual e a gravação passa', async () => {
      const app = await openPanel();
      const modal = await openEdit(app);
      await app.user.clear(modal.branch);
      await app.user.type(modal.branch, 'develop');
      // Outra pessoa salvou o serviço depois de o formulário abrir.
      app.backend.set({ services: [UI, { ...SERVER, baseBranch: 'release', version: 1 }, BATCH] });

      await app.user.click(modal.submit);

      const banner = await within(modal.dialog).findByRole('alert');
      expect(banner).toHaveTextContent('Outra pessoa alterou este serviço');
      expect(banner).toHaveTextContent('Nada foi salvo');
      // O que foi digitado fica, e o modal continua aberto.
      expect(modal.branch).toHaveValue('develop');
      const reload = within(banner).getByRole('button', { name: 'Recarregar' });
      expect(reload).toHaveFocus();

      await app.user.click(reload);

      await waitFor(() => expect(modal.branch).toHaveValue('release'));
      expect(within(modal.dialog).queryByRole('alert')).not.toBeInTheDocument();
      await app.user.clear(modal.branch);
      await app.user.type(modal.branch, 'develop');
      await app.user.click(modal.submit);

      await closed();
      // A primeira tentativa levou a versão antiga; a segunda, a que veio do Recarregar.
      expect(app.backend.writes.map(({ body }) => (body as { version: number }).version)).toEqual([
        0, 1,
      ]);
      await waitFor(() => expect(rowNames()).toEqual(['ui', 'server', 'batch']));
    });

    it('sem mudança nenhuma, a versão velha também é recusada', async () => {
      const app = await openPanel();
      const modal = await openEdit(app);
      app.backend.set({ services: [UI, { ...SERVER, version: 1 }, BATCH] });

      await app.user.click(modal.submit);

      expect(await within(modal.dialog).findByRole('alert')).toHaveTextContent(
        'Outra pessoa alterou este serviço',
      );
    });

    it('serviço removido enquanto isso: Recarregar avisa que ele não existe mais', async () => {
      const app = await openPanel();
      const modal = await openEdit(app);
      // Outra pessoa editou e depois removeu: o pedido ainda chega como conflito de versão.
      server.use(
        http.patch(`${SERVICES_URL}/:id`, () =>
          HttpResponse.json(
            { code: 'VERSION_CONFLICT', message: 'Outra pessoa alterou este serviço.' },
            { status: 409 },
          ),
        ),
      );
      app.backend.set({ services: [UI, BATCH] });
      await app.user.click(modal.submit);
      const banner = await within(modal.dialog).findByRole('alert');

      await app.user.click(within(banner).getByRole('button', { name: 'Recarregar' }));

      expect(await within(modal.dialog).findByRole('alert')).toHaveTextContent(
        'Este serviço não existe mais',
      );
    });
  });

  it('editar abre preenchido e atualiza a linha no mesmo lugar', async () => {
    const app = await openPanel();
    const trigger = button('Editar server');
    const modal = await openEdit(app);
    expect(modal.name).toHaveValue('server');
    expect(modal.name).toHaveFocus();
    expect(modal.repository).toHaveValue('acme/atlas-server');
    expect(modal.branch).toHaveValue('main');

    await app.user.clear(modal.name);
    await app.user.type(modal.name, 'api');
    await app.user.clear(modal.repository);
    await app.user.click(modal.submit);

    await closed();
    expect(app.backend.writes).toEqual([
      {
        method: 'PATCH',
        path: '/projects/atlas/services/s2',
        body: {
          name: 'api',
          repositoryExternalId: null,
          repositoryUrl: null,
          baseBranch: 'main',
          version: 0,
        },
      },
    ]);
    await waitFor(() => expect(rowNames()).toEqual(['ui', 'api', 'batch']));
    await waitFor(() => expect(trigger).toHaveFocus());
  });

  it('campos vazios mostram os erros, com o foco no primeiro, sem enviar', async () => {
    const app = await openPanel();
    const modal = await openNew(app);
    await app.user.clear(modal.branch);

    await app.user.click(modal.submit);

    await waitFor(() => expect(modal.name).toHaveAttribute('aria-invalid', 'true'));
    expect(modal.name).toHaveAccessibleDescription(
      expect.stringContaining('Informe o nome do serviço.'),
    );
    expect(modal.branch).toHaveAccessibleDescription(
      expect.stringContaining('Informe a branch base.'),
    );
    expect(modal.name).toHaveFocus();
    expect(app.backend.writes).toEqual([]);
  });

  it('nome repetido aparece no campo, sem faixa', async () => {
    const app = await openPanel();
    const message = 'Já existe um serviço com este nome.';
    server.use(http.post(SERVICES_URL, failure('CONFLICT', message, 409, { name: message })));
    const modal = await openNew(app);
    await app.user.type(modal.name, 'UI');

    await app.user.click(modal.submit);

    await waitFor(() =>
      expect(modal.name).toHaveAccessibleDescription(expect.stringContaining(message)),
    );
    expect(modal.name).toHaveFocus();
    expect(modal.banner()).not.toBeInTheDocument();
    expect(modal.submit).toBeEnabled();
  });

  it('com a lista desatualizada, a recusa do limite aparece na faixa', async () => {
    const app = await openPanel();
    server.use(http.post(SERVICES_URL, failure('VALIDATION', LIMIT_MESSAGE, 400)));
    const modal = await openNew(app);
    await app.user.type(modal.name, 'menu');

    await app.user.click(modal.submit);

    await waitFor(() => expect(modal.banner()).toHaveTextContent(LIMIT_MESSAGE));
    expect(modal.banner()).toHaveTextContent('Não foi possível criar o serviço');
    expect(modal.name).toHaveValue('menu');
  });

  it('dois envios no mesmo instante mandam um pedido só', async () => {
    const app = await openPanel();
    const request = held('post', SERVICES_URL, () =>
      HttpResponse.json({ ...UI, id: 's9', name: 'menu', order: 3 }, { status: 201 }),
    );
    const modal = await openNew(app);
    await app.user.type(modal.name, 'menu');

    const form = modal.dialog.querySelector('form')!;
    fireEvent.submit(form);
    fireEvent.submit(form);

    await waitFor(() => expect(modal.status).toHaveTextContent('Criando o serviço…'));
    expect(modal.submit).toBeDisabled();
    request.release();
    await closed();
    expect(request.calls.count).toBe(1);
  });

  it('serviço removido por outra pessoa: faixa, botão desativado e foco no título', async () => {
    const app = await openPanel();
    const modal = await openEdit(app);
    app.backend.set({ services: [UI, BATCH] });

    await app.user.click(modal.submit);

    await waitFor(() => expect(modal.banner()).toHaveTextContent('Serviço não encontrado.'));
    expect(modal.banner()).toHaveTextContent('Não foi possível salvar o serviço');
    expect(modal.submit).toBeDisabled();
    await app.user.click(modal.cancel);
    await closed();
    await waitFor(() => expect(rowNames()).toEqual(['ui', 'batch']));
    await waitFor(() => expect(heading()).toHaveFocus());
  });
});

describe('RemoveServiceModal', () => {
  it('pede confirmação, avisa das branches e leva o foco ao título do painel', async () => {
    const app = await openPanel();

    const modal = await openRemove(app);

    expect(modal.close).toHaveFocus();
    expect(modal.dialog).toHaveTextContent('Remover o serviço server do projeto?');
    expect(modal.dialog).toHaveTextContent(
      'As branches registradas deste serviço são apagadas em todos os ambientes. Não dá para desfazer.',
    );
    expect(app.backend.writes).toEqual([]);

    await app.user.click(modal.confirm);

    await closed();
    expect(app.backend.writes).toEqual([
      { method: 'DELETE', path: '/projects/atlas/services/s2', body: null },
    ]);
    await waitFor(() => expect(rowNames()).toEqual(['ui', 'batch']));
    await waitFor(() => expect(heading()).toHaveFocus());
  });

  it('dois cliques mandam um pedido só', async () => {
    const app = await openPanel();
    const request = held('delete', `${SERVICES_URL}/s2`, () => HttpResponse.json(SERVER));
    const modal = await openRemove(app);

    await app.user.dblClick(modal.confirm);

    await waitFor(() => expect(modal.status).toHaveTextContent('Removendo o serviço…'));
    request.release();
    await closed();
    expect(request.calls.count).toBe(1);
  });

  it('falha mostra a faixa e deixa tentar de novo', async () => {
    const app = await openPanel();
    server.use(http.delete(`${SERVICES_URL}/s2`, () => HttpResponse.error(), { once: true }));
    const modal = await openRemove(app);

    await app.user.click(modal.confirm);

    await waitFor(() => expect(modal.banner()).toBeInTheDocument());
    expect(modal.banner()).toHaveTextContent('Não foi possível remover o serviço');
    expect(modal.banner()).toHaveTextContent('Confira sua conexão e tente de novo.');
    await app.user.click(modal.confirm);
    await closed();
  });

  it('já removido por outra pessoa: aviso, lista atualizada e botão desativado', async () => {
    const app = await openPanel();
    const modal = await openRemove(app);
    app.backend.set({ services: [UI, BATCH] });

    await app.user.click(modal.confirm);

    await waitFor(() => expect(modal.banner()).toHaveTextContent('Serviço não encontrado.'));
    expect(modal.confirm).toBeDisabled();
    expect(modal.cancel).toHaveFocus();
    await app.user.click(modal.cancel);
    await closed();
    await waitFor(() => expect(rowNames()).toEqual(['ui', 'batch']));
    await waitFor(() => expect(heading()).toHaveFocus());
  });
});
