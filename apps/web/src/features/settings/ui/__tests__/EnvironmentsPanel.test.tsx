import type { Environment } from '@env/shared';
import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { http, HttpResponse } from 'msw';
import { describe, expect, it } from 'vitest';
import { ATLAS, projectsBackend } from '../../../../test/projects';
import { MEMBER, meAnswers, renderApp } from '../../../../test/renderApp';
import { server } from '../../../../test/server';
import { seedSession } from '../../../../test/session';
import { ENVIRONMENTS_URL, HYDRA_ENV, settingsBackend, VEGA_ENV } from '../../../../test/settings';

const panel = () => screen.getByRole('region', { name: 'Ambientes' });
const heading = () => screen.getByRole('heading', { level: 1, name: 'Ambientes' });
const button = (name: string) => within(panel()).getByRole('button', { name });
const list = () => within(panel()).getByRole('list', { name: 'Ambientes' });
const rows = () => within(list()).getAllByRole('listitem');
const rowNames = () => rows().map((row) => row.firstElementChild?.textContent);

const LIMIT_MESSAGE = 'Um projeto pode ter no máximo 50 ambientes.';

/** `count` ambientes, com ids, endereços e nomes diferentes. */
const manyEnvironments = (count: number): Environment[] =>
  Array.from({ length: count }, (_, index) => ({
    ...VEGA_ENV,
    id: `m${index}`,
    slug: `env-${index}`,
    name: `Env ${index}`,
  }));

async function openPanel(environments: Environment[] = [HYDRA_ENV, VEGA_ENV]) {
  const backend = settingsBackend({ environments });
  seedSession();
  meAnswers(MEMBER);
  projectsBackend([ATLAS]);
  const app = renderApp('/p/atlas/configuracoes/ambientes');
  await screen.findByRole('button', { name: 'Novo ambiente' });
  return { ...app, backend };
}

type App = Awaited<ReturnType<typeof openPanel>>;

async function openModal(app: App, trigger: string, title: string) {
  await app.user.click(button(trigger));
  const dialog = await screen.findByRole('dialog', { name: title });
  const modal = within(dialog);
  return {
    dialog,
    name: modal.getByRole('textbox', { name: 'Nome do ambiente' }),
    type: modal.getByRole('combobox', { name: 'Tipo' }),
    pipeline: modal.getByRole('textbox', { name: 'Ambiente no pipeline (opcional)' }),
    submit: modal.getByRole('button', { name: /^(Criar ambiente|Salvar)$/ }),
    cancel: modal.getByRole('button', { name: 'Cancelar' }),
    status: modal.getByRole('status'),
    banner: () => modal.queryByRole('alert'),
  };
}

const openNew = (app: App) => openModal(app, 'Novo ambiente', 'Novo ambiente');
const openEdit = (app: App) => openModal(app, 'Editar Vega', 'Editar Vega');

async function openArchive(app: App) {
  await app.user.click(button('Arquivar Vega'));
  const dialog = await screen.findByRole('dialog', { name: 'Arquivar Vega' });
  const modal = within(dialog);
  return {
    dialog,
    confirm: modal.getByRole('button', { name: 'Arquivar ambiente' }),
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
function held(method: 'post' | 'patch', url: string, respond: () => Response) {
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

describe('EnvironmentsPanel', () => {
  it('lista os ambientes com tipo e ambiente no pipeline', async () => {
    await openPanel();

    expect(rowNames()).toEqual(['Hydra', 'Vega']);
    const [hydra, vega] = rows();
    // O nome fica como foi digitado; as minúsculas são só estilo.
    expect(within(vega!).getByText('Vega')).toHaveClass('lowercase');
    expect(within(vega!).getByText('Interno')).toBeInTheDocument();
    expect(within(vega!).getByText('vega-hml')).toHaveClass('font-mono');
    expect(within(hydra!).getByText('Externo')).toBeInTheDocument();
    expect(within(hydra!).getByText('—')).toHaveAttribute('aria-hidden', 'true');
    expect(within(hydra!).getByText('Não informado')).toHaveClass('sr-only');
    expect(
      within(vega!)
        .getAllByRole('term')
        .map((term) => term.textContent),
    ).toEqual(['Tipo', 'Ambiente no pipeline']);
    expect(button('Editar Vega')).toHaveTextContent('Editar');
    expect(button('Arquivar Vega')).toHaveTextContent('Arquivar');
    expect(heading()).toHaveAttribute('tabindex', '-1');
  });

  it('vazio mostra o aviso e o botão de incluir', async () => {
    await openPanel([]);

    expect(within(panel()).getByText('Nenhum ambiente cadastrado.')).toBeInTheDocument();
    expect(within(panel()).queryByRole('list')).not.toBeInTheDocument();
    expect(button('Novo ambiente')).toBeInTheDocument();
  });

  it('com 50 ambientes, "Novo ambiente" fica desativado e explica por quê', async () => {
    const app = await openPanel(manyEnvironments(50));

    const add = screen.getByText('Novo ambiente').closest('button')!;
    expect(add).toHaveAttribute('aria-disabled', 'true');
    expect(add).toBeEnabled();
    expect(add).toHaveAccessibleDescription(LIMIT_MESSAGE);
    await app.user.click(add);

    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('arquivar um ambiente libera "Novo ambiente"', async () => {
    const app = await openPanel(manyEnvironments(50));
    const add = screen.getByText('Novo ambiente').closest('button')!;
    expect(add).toHaveAttribute('aria-disabled', 'true');

    await app.user.click(screen.getByLabelText('Arquivar Env 7'));
    const dialog = await screen.findByRole('dialog', { name: 'Arquivar Env 7' });
    await app.user.click(within(dialog).getByRole('button', { name: 'Arquivar ambiente' }));

    await waitFor(() => expect(add).not.toHaveAttribute('aria-disabled'));
    expect(add).not.toHaveAttribute('aria-describedby');
    expect(screen.queryByText(LIMIT_MESSAGE)).not.toBeInTheDocument();
  });

  it('criar o 50º trava "Novo ambiente" sem tirar o foco dele', async () => {
    const app = await openPanel(manyEnvironments(49));
    const add = screen.getByText('Novo ambiente').closest('button')!;
    await app.user.click(add);
    const dialog = within(await screen.findByRole('dialog', { name: 'Novo ambiente' }));
    await app.user.type(dialog.getByRole('textbox', { name: 'Nome do ambiente' }), 'Lyra');

    await app.user.click(dialog.getByRole('button', { name: 'Criar ambiente' }));

    await closed();
    await waitFor(() => expect(add).toHaveAttribute('aria-disabled', 'true'));
    expect(add).toHaveAccessibleDescription(LIMIT_MESSAGE);
    await waitFor(() => expect(add).toHaveFocus());
  });

  it('linha que some por fora com o foco nela leva o foco ao título', async () => {
    const app = await openPanel();
    button('Editar Vega').focus();
    app.backend.set({ environments: [HYDRA_ENV] });

    await app.client.refetchQueries({ queryKey: ['environments'] });

    await waitFor(() => expect(heading()).toHaveFocus());
  });
});

describe('EnvironmentModal', () => {
  it('novo começa vazio, com o tipo Interno e o foco no nome', async () => {
    const app = await openPanel();

    const modal = await openNew(app);

    expect(modal.name).toHaveValue('');
    expect(modal.name).toHaveFocus();
    expect(modal.name).toHaveClass('font-mono');
    expect(modal.name).toHaveAccessibleDescription(
      'Não pode repetir no projeto. Nas telas, aparece em minúsculas.',
    );
    expect(modal.type).toHaveTextContent('Interno');
    expect(modal.pipeline).toHaveValue('');
    expect(modal.pipeline).toHaveAccessibleDescription('Nome do ambiente como o pipeline o chama.');
    expect(modal.status).toBeEmptyDOMElement();
    await app.user.click(modal.type);
    expect((await screen.findAllByRole('option')).map((option) => option.textContent)).toEqual([
      'Interno',
      'Externo',
      'Base',
    ]);
  });

  it('criar envia o nome como digitado, fecha e mostra a linha', async () => {
    const app = await openPanel([]);
    const modal = await openNew(app);

    await app.user.type(modal.name, '  Lyra QA ');
    await app.user.click(modal.type);
    await app.user.click(await screen.findByRole('option', { name: 'Base' }));
    await app.user.click(modal.submit);

    await closed();
    expect(app.backend.writes).toEqual([
      {
        method: 'POST',
        path: '/projects/atlas/environments',
        body: { name: 'Lyra QA', type: 'base', pipelineEnvironment: null },
      },
    ]);
    await waitFor(() => expect(rowNames()).toEqual(['Lyra QA']));
    await waitFor(() => expect(button('Novo ambiente')).toHaveFocus());
    expect((await openNew(app)).name).toHaveValue('');
  });

  describe('outra pessoa alterou o ambiente', () => {
    it('recusa sem perder o que foi digitado; Recarregar traz o atual e a gravação passa', async () => {
      const app = await openPanel();
      const modal = await openEdit(app);
      await app.user.clear(modal.pipeline);
      await app.user.type(modal.pipeline, 'meu-pipeline');
      // Outra pessoa salvou o cadastro depois de o formulário abrir.
      app.backend.set({
        environments: [
          HYDRA_ENV,
          { ...VEGA_ENV, pipelineEnvironment: 'deles', settingsVersion: 1 },
        ],
      });

      await app.user.click(modal.submit);

      const banner = await within(modal.dialog).findByRole('alert');
      expect(banner).toHaveTextContent('Outra pessoa alterou este ambiente');
      expect(modal.pipeline).toHaveValue('meu-pipeline');
      const reload = within(banner).getByRole('button', { name: 'Recarregar' });
      expect(reload).toHaveFocus();

      await app.user.click(reload);

      await waitFor(() => expect(modal.pipeline).toHaveValue('deles'));
      expect(within(modal.dialog).queryByRole('alert')).not.toBeInTheDocument();
      await app.user.clear(modal.pipeline);
      await app.user.type(modal.pipeline, 'meu-pipeline');
      await app.user.click(modal.submit);

      await closed();
      expect(app.backend.writes.map(({ body }) => (body as { version: number }).version)).toEqual([
        0, 1,
      ]);
    });

    it('ambiente arquivado enquanto isso: Recarregar avisa que ele não existe mais', async () => {
      const app = await openPanel();
      const modal = await openEdit(app);
      server.use(
        http.patch(`${ENVIRONMENTS_URL}/:env`, () =>
          HttpResponse.json(
            { code: 'VERSION_CONFLICT', message: 'Outra pessoa alterou este ambiente.' },
            { status: 409 },
          ),
        ),
      );
      app.backend.set({ environments: [HYDRA_ENV] });
      await app.user.click(modal.submit);
      const banner = await within(modal.dialog).findByRole('alert');

      await app.user.click(within(banner).getByRole('button', { name: 'Recarregar' }));

      expect(await within(modal.dialog).findByRole('alert')).toHaveTextContent(
        'Este ambiente não existe mais',
      );
    });
  });

  it('editar abre preenchido, mantém o título e atualiza a linha', async () => {
    const app = await openPanel();
    const trigger = button('Editar Vega');
    const modal = await openEdit(app);
    expect(modal.name).toHaveValue('Vega');
    expect(modal.name).toHaveFocus();
    expect(modal.type).toHaveTextContent('Interno');
    expect(modal.pipeline).toHaveValue('vega-hml');

    // O nome novo vem antes de Hydra: a linha muda de lugar.
    await app.user.clear(modal.name);
    await app.user.type(modal.name, 'Draco');
    expect(modal.dialog).toHaveAccessibleName('Editar Vega');
    await app.user.clear(modal.pipeline);
    await app.user.click(modal.submit);

    await closed();
    expect(app.backend.writes).toEqual([
      {
        method: 'PATCH',
        path: '/projects/atlas/environments/vega',
        body: { name: 'Draco', type: 'internal', pipelineEnvironment: null, version: 0 },
      },
    ]);
    await waitFor(() => expect(rowNames()).toEqual(['Draco', 'Hydra']));
    expect(button('Editar Draco')).toBe(trigger);
    await waitFor(() => expect(trigger).toHaveFocus());
  });

  it.each(['Escape', 'Cancelar', 'Fechar'])('%s não envia e devolve o foco', async (way) => {
    const app = await openPanel();
    const modal = await openEdit(app);
    await app.user.type(modal.name, ' rascunho');

    if (way === 'Escape') await app.user.keyboard('{Escape}');
    else await app.user.click(within(modal.dialog).getByRole('button', { name: way }));

    await closed();
    await waitFor(() => expect(button('Editar Vega')).toHaveFocus());
    expect(app.backend.writes).toEqual([]);
  });

  it('nome vazio aparece no campo, sem enviar', async () => {
    const app = await openPanel();
    const modal = await openNew(app);

    await app.user.click(modal.submit);

    await waitFor(() => expect(modal.name).toHaveAttribute('aria-invalid', 'true'));
    expect(modal.name).toHaveAccessibleDescription(
      expect.stringContaining('Informe o nome do ambiente.'),
    );
    expect(modal.name).toHaveFocus();
    expect(app.backend.writes).toEqual([]);
  });

  it('nome repetido aparece no campo, com o modal aberto e sem faixa', async () => {
    const app = await openPanel();
    const message = 'Já existe um ambiente com este nome.';
    server.use(http.post(ENVIRONMENTS_URL, failure('CONFLICT', message, 409, { name: message })));
    const modal = await openNew(app);
    await app.user.type(modal.name, 'vega');

    await app.user.click(modal.submit);

    await waitFor(() =>
      expect(modal.name).toHaveAccessibleDescription(expect.stringContaining(message)),
    );
    expect(modal.name).toHaveFocus();
    expect(modal.name).toHaveValue('vega');
    expect(modal.banner()).not.toBeInTheDocument();
    expect(modal.submit).toBeEnabled();
  });

  it('dois envios no mesmo instante mandam um pedido só', async () => {
    const app = await openPanel();
    const request = held('post', ENVIRONMENTS_URL, () =>
      HttpResponse.json({ ...VEGA_ENV, id: 'e9', slug: 'lyra', name: 'Lyra' }, { status: 201 }),
    );
    const modal = await openNew(app);
    await app.user.type(modal.name, 'Lyra');

    // Dois envios antes de a tela mudar.
    const form = modal.dialog.querySelector('form')!;
    modal.submit.focus();
    fireEvent.submit(form);
    fireEvent.submit(form);

    await waitFor(() => expect(modal.status).toHaveTextContent('Criando o ambiente…'));
    expect(modal.submit).toBeDisabled();
    expect(modal.cancel).toHaveFocus();
    request.release();
    await closed();
    expect(request.calls.count).toBe(1);
  });

  it('falha geral mostra a faixa, mantém o digitado e deixa tentar de novo', async () => {
    const app = await openPanel();
    server.use(http.patch(`${ENVIRONMENTS_URL}/vega`, () => HttpResponse.error(), { once: true }));
    const modal = await openEdit(app);
    await app.user.type(modal.name, ' 2');

    await app.user.click(modal.submit);

    await waitFor(() => expect(modal.banner()).toBeInTheDocument());
    expect(modal.banner()).toHaveTextContent('Não foi possível salvar o ambiente');
    expect(modal.banner()).toHaveTextContent('Confira sua conexão e tente de novo.');
    expect(modal.name).toHaveValue('Vega 2');

    await app.user.click(modal.submit);
    await closed();
  });

  it('recusa do limite aparece na faixa do modal', async () => {
    const app = await openPanel();
    server.use(http.post(ENVIRONMENTS_URL, failure('VALIDATION', LIMIT_MESSAGE, 400)));
    const modal = await openNew(app);
    await app.user.type(modal.name, 'Lyra');

    await app.user.click(modal.submit);

    await waitFor(() => expect(modal.banner()).toHaveTextContent(LIMIT_MESSAGE));
    expect(modal.banner()).toHaveTextContent('Não foi possível criar o ambiente');
    expect(modal.name).toHaveValue('Lyra');
  });

  it('ambiente arquivado por outra pessoa: faixa, lista nova, botão desativado', async () => {
    const app = await openPanel();
    const modal = await openEdit(app);
    app.backend.set({ environments: [HYDRA_ENV] });

    await app.user.click(modal.submit);

    await waitFor(() => expect(modal.banner()).toHaveTextContent('Ambiente não encontrado.'));
    expect(modal.submit).toBeDisabled();
    expect(modal.cancel).toHaveFocus();
    expect(modal.dialog).toHaveAccessibleName('Editar Vega');
    await app.user.click(modal.cancel);
    await closed();
    await waitFor(() => expect(rowNames()).toEqual(['Hydra']));
    await waitFor(() => expect(heading()).toHaveFocus());
  });
});

describe('ArchiveEnvironmentModal', () => {
  it('arquivar pede confirmação e tira a linha, com o foco no título do painel', async () => {
    const app = await openPanel();

    const modal = await openArchive(app);

    expect(modal.close).toHaveFocus();
    expect(modal.dialog).toHaveTextContent('Arquivar o ambiente Vega?');
    expect(
      within(modal.dialog)
        .getAllByRole('listitem')
        .map((item) => item.textContent),
    ).toEqual([
      'Ele sai das listas e do board de toda a equipe.',
      'Os eventos dele continuam no histórico.',
      'O nome fica livre para um novo ambiente.',
      'Não dá para desfazer pelo app.',
    ]);
    expect(app.backend.writes).toEqual([]);

    await app.user.click(modal.confirm);

    await closed();
    expect(app.backend.writes).toEqual([
      { method: 'POST', path: '/projects/atlas/environments/vega/archive', body: null },
    ]);
    await waitFor(() => expect(rowNames()).toEqual(['Hydra']));
    await waitFor(() => expect(heading()).toHaveFocus());
  });

  it('cancelar mantém a linha e devolve o foco', async () => {
    const app = await openPanel();
    const modal = await openArchive(app);

    await app.user.click(modal.cancel);

    await closed();
    await waitFor(() => expect(button('Arquivar Vega')).toHaveFocus());
    expect(app.backend.writes).toEqual([]);
  });

  it('dois cliques mandam um pedido só', async () => {
    const app = await openPanel();
    const request = held('post', `${ENVIRONMENTS_URL}/vega/archive`, () =>
      HttpResponse.json(VEGA_ENV),
    );
    const modal = await openArchive(app);

    await app.user.dblClick(modal.confirm);

    await waitFor(() => expect(modal.status).toHaveTextContent('Arquivando o ambiente…'));
    request.release();
    await closed();
    expect(request.calls.count).toBe(1);
  });

  it('recusa ao arquivar mostra a explicação no modal e mantém a linha', async () => {
    const app = await openPanel();
    const reason = 'Este ambiente está reservado. Libere a reserva antes de arquivar.';
    server.use(http.post(`${ENVIRONMENTS_URL}/vega/archive`, failure('CONFLICT', reason, 409)));
    const modal = await openArchive(app);

    await app.user.click(modal.confirm);

    await waitFor(() => expect(modal.banner()).toHaveTextContent(reason));
    expect(modal.banner()).toHaveTextContent('Não foi possível arquivar o ambiente');
    expect(modal.confirm).toBeEnabled();
    await app.user.click(modal.cancel);
    await closed();
    expect(rowNames()).toEqual(['Hydra', 'Vega']);
    await waitFor(() => expect(button('Arquivar Vega')).toHaveFocus());
  });

  it('já arquivado por outra pessoa: aviso, lista atualizada e botão desativado', async () => {
    const app = await openPanel();
    const modal = await openArchive(app);
    app.backend.set({ environments: [HYDRA_ENV] });

    await app.user.click(modal.confirm);

    await waitFor(() => expect(modal.banner()).toHaveTextContent('Ambiente não encontrado.'));
    expect(modal.confirm).toBeDisabled();
    expect(modal.cancel).toHaveFocus();
    // O modal mantém o nome de quando abriu.
    expect(modal.dialog).toHaveAccessibleName('Arquivar Vega');
    await app.user.click(modal.cancel);
    await closed();
    await waitFor(() => expect(rowNames()).toEqual(['Hydra']));
    await waitFor(() => expect(heading()).toHaveFocus());
  });
});
