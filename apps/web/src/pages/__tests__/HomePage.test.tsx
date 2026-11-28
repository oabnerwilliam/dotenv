import { act, screen, waitFor, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { queryKeys } from '../../lib/queryKeys';
import { ATLAS, HYDRA, projectsAnswers, projectsBackend } from '../../test/projects';
import { MEMBER, meAnswers, renderApp } from '../../test/renderApp';
import { seedSession } from '../../test/session';

function openHome(defaultProjectSlug: string | null) {
  seedSession();
  meAnswers({ ...MEMBER, defaultProjectSlug });
  return renderApp('/');
}

describe('HomePage', () => {
  it('vai ao projeto padrão', async () => {
    projectsAnswers([ATLAS, HYDRA]);

    const app = openHome('hydra');

    await waitFor(() => expect(app.path()).toBe('/p/hydra'));
  });

  it.each(['arquivado', null])('padrão fora da lista (%s) vai ao primeiro', async (slug) => {
    projectsAnswers([HYDRA, ATLAS]);

    const app = openHome(slug);

    await waitFor(() => expect(app.path()).toBe('/p/hydra'));
  });

  /** Abre "Novo projeto" em `/`, digita um nome e faz outra pessoa criar um projeto. */
  async function typingWhenAProjectArrives(trigger: () => HTMLElement) {
    const backend = projectsBackend([]);
    const app = openHome(null);
    await screen.findByRole('heading', { level: 1, name: 'Nenhum projeto ainda' });
    await app.user.click(trigger());
    const dialog = await screen.findByRole('dialog', { name: 'Novo projeto' });
    const name = within(dialog).getByRole('textbox', { name: 'Nome do projeto' });
    await app.user.type(name, 'Lyra');

    backend.set([ATLAS]);
    await act(() => app.client.refetchQueries({ queryKey: queryKeys.projects('user-alex') }));
    // A lista nova já está no menu.
    await waitFor(() => expect(screen.getAllByTitle('Atlas')).not.toHaveLength(0));
    return { ...app, dialog, name };
  }

  const fromThePage = () => screen.getByRole('button', { name: 'Criar projeto' });
  const fromTheMenu = () =>
    within(screen.getByRole('complementary', { name: 'Menu lateral' })).getByRole('button', {
      name: 'Novo projeto',
    });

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
      // O fechamento do modal mexe no foco num passo à parte: espera ele passar.
      await new Promise((resolve) => setTimeout(resolve, 50));
      expect(title).toHaveFocus();
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    },
  );

  it('o modal aberto pelo menu lateral também fica, com o digitado', async () => {
    const app = await typingWhenAProjectArrives(fromTheMenu);

    expect(screen.getByRole('dialog', { name: 'Novo projeto' })).toBe(app.dialog);
    expect(app.name).toHaveValue('Lyra');
    expect(app.name).toHaveFocus();

    await app.user.keyboard('{Escape}');

    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    await waitFor(() => expect(fromTheMenu()).toHaveFocus());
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
