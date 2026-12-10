import { act, screen, waitFor, within } from '@testing-library/react';
import { http } from 'msw';
import { describe, expect, it } from 'vitest';
import { queryKeys } from '../../lib/queryKeys';
import { ATLAS, HYDRA, PROJECTS_URL, projectsAnswers, projectsBackend } from '../../test/projects';
import { MEMBER, meAnswers, renderApp } from '../../test/renderApp';
import { server } from '../../test/server';
import { seedSession } from '../../test/session';

function openHome(defaultProjectSlug: string | null) {
  seedSession();
  meAnswers({ ...MEMBER, defaultProjectSlug });
  return renderApp('/');
}

/** Um jeito de abrir "Novo projeto": pelo botão da página ou pelo seletor da nav. */
type Opener = (app: ReturnType<typeof openHome>) => Promise<void>;

// O fechamento do modal mexe no foco num passo à parte: espera ele passar.
const modalSettles = () => new Promise((resolve) => setTimeout(resolve, 50));

/** Segura a criação de projeto até o teste liberar. Depois, a API de mentira responde. */
function holdCreation() {
  let release = () => {};
  const gate = new Promise<void>((resolve) => (release = resolve));
  const calls = { count: 0 };
  server.use(
    // Sem devolver resposta, o pedido segue para o próximo tratador: o da API de mentira.
    http.post(PROJECTS_URL, async () => {
      calls.count += 1;
      await gate;
    }),
  );
  return { calls, release: () => release() };
}

describe('HomePage', () => {
  it('vai ao projeto padrão', async () => {
    projectsAnswers([ATLAS, HYDRA]);

    const app = openHome('hydra');

    await waitFor(() => expect(app.path()).toBe('/p/hydra'));
    const title = await screen.findByRole('heading', { level: 1, name: 'Board' });
    await modalSettles();
    // Abrir `/` já havendo projetos não move o foco.
    expect(title).not.toHaveFocus();
  });

  it.each(['arquivado', null])('padrão fora da lista (%s) vai ao primeiro', async (slug) => {
    projectsAnswers([HYDRA, ATLAS]);

    const app = openHome(slug);

    await waitFor(() => expect(app.path()).toBe('/p/hydra'));
  });

  /** Abre "Novo projeto" em `/`, digita um nome e faz outra pessoa criar um projeto. */
  async function typingWhenAProjectArrives(open: Opener) {
    const backend = projectsBackend([]);
    const app = openHome(null);
    await screen.findByRole('heading', { level: 1, name: 'Nenhum projeto ainda' });
    await open(app);
    const dialog = await screen.findByRole('dialog', { name: 'Novo projeto' });
    const name = within(dialog).getByRole('textbox', { name: 'Nome do projeto' });
    await app.user.type(name, 'Lyra');

    backend.set([ATLAS]);
    await act(() => app.client.refetchQueries({ queryKey: queryKeys.projects('user-alex') }));
    // A lista nova já chegou ao seletor.
    await waitFor(() => expect(projectSelect()).toHaveTextContent('escolher'));
    return { ...app, dialog, name };
  }

  const createButton = () => screen.getByRole('button', { name: 'Criar projeto' });
  // Com o modal aberto, o seletor fica escondido do leitor de tela.
  const projectSelect = () => screen.getByRole('combobox', { name: 'Projeto', hidden: true });

  const fromThePage: Opener = (app) => app.user.click(createButton());
  /** Pelo teclado: abre a lista do seletor, vai à última linha e confirma. */
  const fromTheSelect: Opener = async (app) => {
    projectSelect().focus();
    await app.user.keyboard('{Enter}');
    const option = await screen.findByRole('option', { name: 'Novo projeto' });
    await app.user.keyboard('{End}');
    await waitFor(() => expect(option).toHaveFocus());
    await app.user.keyboard('{Enter}');
  };

  it('projeto que chega em segundo plano não fecha "Novo projeto"', async () => {
    const app = await typingWhenAProjectArrives(fromThePage);

    expect(screen.getByRole('dialog', { name: 'Novo projeto' })).toBe(app.dialog);
    expect(app.name).toHaveValue('Lyra');
    expect(app.name).toHaveFocus();
    expect(app.path()).toBe('/');
  });

  it.each(['Escape', 'Cancelar', 'Fechar'])(
    '%s fecha então e leva ao projeto, com o foco no título',
    async (way) => {
      const app = await typingWhenAProjectArrives(fromThePage);

      if (way === 'Escape') await app.user.keyboard('{Escape}');
      else await app.user.click(within(app.dialog).getByRole('button', { name: way }));

      const title = await screen.findByRole('heading', { level: 1, name: 'Board' });
      expect(app.path()).toBe('/p/atlas');
      await modalSettles();
      expect(title).toHaveFocus();
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    },
  );

  it('o modal aberto pelo seletor também fica, com o digitado', async () => {
    const app = await typingWhenAProjectArrives(fromTheSelect);

    expect(screen.getByRole('dialog', { name: 'Novo projeto' })).toBe(app.dialog);
    expect(app.name).toHaveValue('Lyra');
    expect(app.name).toHaveFocus();
    // O board já está montado atrás e pediu o foco do título: o diálogo o segura.
    expect(app.path()).toBe('/p/atlas');
    await screen.findByRole('heading', { level: 1, name: 'Board', hidden: true });
    await modalSettles();
    expect(screen.getByRole('dialog', { name: 'Novo projeto' })).toBe(app.dialog);
    expect(app.name).toHaveFocus();

    await app.user.keyboard('{Escape}');

    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    await waitFor(() => expect(projectSelect()).toHaveFocus());
  });

  /** Abre "Novo projeto" numa equipe sem projeto, envia e deixa o pedido sem resposta. */
  async function sendingTheFirstProject(open: Opener) {
    projectsBackend([]);
    const creation = holdCreation();
    const app = openHome(null);
    await screen.findByRole('heading', { level: 1, name: 'Nenhum projeto ainda' });
    await open(app);
    const dialog = await screen.findByRole('dialog', { name: 'Novo projeto' });
    await app.user.type(within(dialog).getByRole('textbox', { name: 'Nome do projeto' }), 'Lyra');
    await app.user.click(within(dialog).getByRole('button', { name: 'Criar projeto' }));
    await waitFor(() => expect(creation.calls.count).toBe(1));
    return { ...app, dialog, creation };
  }

  async function expectArrivalAtTheNewProject(path: () => string) {
    const title = await screen.findByRole('heading', { level: 1, name: 'Board' });
    expect(path()).toBe('/p/lyra');
    await modalSettles();
    expect(title).toHaveFocus();
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  }

  it.each(['Escape', 'Cancelar', 'Fechar'])(
    'equipe sem projeto: %s durante o envio leva ao projeto criado, com o foco no título',
    async (way) => {
      const app = await sendingTheFirstProject(fromThePage);

      if (way === 'Escape') await app.user.keyboard('{Escape}');
      else await app.user.click(within(app.dialog).getByRole('button', { name: way }));
      await waitFor(() => expect(createButton()).toHaveFocus());
      app.creation.release();

      await expectArrivalAtTheNewProject(app.path);
    },
  );

  it('aberto pelo seletor e fechado durante o envio, o foco também vai ao título', async () => {
    const app = await sendingTheFirstProject(fromTheSelect);

    await app.user.keyboard('{Escape}');
    await waitFor(() => expect(projectSelect()).toHaveFocus());
    app.creation.release();

    await expectArrivalAtTheNewProject(app.path);
  });

  it('projeto que chega com a tela vazia aberta leva o foco ao título', async () => {
    const backend = projectsBackend([]);
    const app = openHome(null);
    await screen.findByRole('heading', { level: 1, name: 'Nenhum projeto ainda' });

    // Outra pessoa criou.
    backend.set([ATLAS]);
    await act(() => app.client.refetchQueries({ queryKey: queryKeys.projects('user-alex') }));

    const title = await screen.findByRole('heading', { level: 1, name: 'Board' });
    expect(app.path()).toBe('/p/atlas');
    await modalSettles();
    expect(title).toHaveFocus();
  });

  it('criar o próprio depois de outro chegar leva ao criado, e não ao que chegou', async () => {
    const app = await typingWhenAProjectArrives(fromThePage);

    await app.user.click(within(app.dialog).getByRole('button', { name: 'Criar projeto' }));

    await expectArrivalAtTheNewProject(app.path);
  });

  it('sem projeto mostra a casca com "nenhum projeto", mesmo que o /me ainda cite um', async () => {
    projectsAnswers([]);

    const app = openHome('atlas');

    expect(
      await screen.findByRole('heading', { level: 1, name: 'Nenhum projeto ainda' }),
    ).toBeInTheDocument();
    expect(app.path()).toBe('/');
    expect(screen.getByText('env project list')).toBeInTheDocument();
    expect(
      screen.getByText('Crie um projeto para organizar os ambientes de homologação da equipe.'),
    ).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Criar projeto' })).toBeEnabled();
    expect(screen.getByRole('complementary', { name: 'Menu lateral' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Equipe Acme' })).toBeInTheDocument();
  });
});
