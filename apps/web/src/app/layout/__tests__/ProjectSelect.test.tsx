import { screen, waitFor, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import {
  ATLAS,
  HYDRA,
  projectsAnswers,
  projectsBackend,
  projectsHeld,
} from '../../../test/projects';
import { MEMBER, meAnswers, renderApp } from '../../../test/renderApp';
import { seedSession } from '../../../test/session';

async function openAsMember(path: string, title: string) {
  seedSession();
  meAnswers(MEMBER);
  const app = renderApp(path);
  await screen.findByRole('heading', { level: 1, name: title });
  return app;
}

const select = () => screen.getByRole('combobox', { name: 'Projeto' });

describe('ProjectSelect', () => {
  it('mostra o slug atual e navega ao escolher outro', async () => {
    projectsAnswers([ATLAS, HYDRA]);
    const app = await openAsMember('/p/atlas/historico', 'Histórico');

    expect(select()).toHaveTextContent('~/projetos/atlas');
    // O prefixo é enfeite: o nome do controle é só "Projeto".
    expect(screen.getByText('~/projetos/')).toHaveAttribute('aria-hidden', 'true');

    select().focus();
    await app.user.keyboard('{Enter}');
    const option = await screen.findByRole('option', { name: 'atlas' });
    await waitFor(() => expect(option).toHaveFocus());
    await app.user.keyboard('{ArrowDown}');
    await waitFor(() => expect(screen.getByRole('option', { name: 'hydra' })).toHaveFocus());
    await app.user.keyboard('{Enter}');

    await waitFor(() => expect(app.path()).toBe('/p/hydra'));
    expect(select()).toHaveTextContent('~/projetos/hydra');
  });

  it('fora de um projeto mostra "escolher"', async () => {
    const app = await openAsMember('/equipe/membros', 'Membros');

    // A página de membros aparece antes da lista: o seletor ativa quando ela chega.
    await waitFor(() => expect(select()).toBeEnabled());
    expect(select()).toHaveTextContent('escolher');

    select().focus();
    await app.user.keyboard('{Enter}');
    await app.user.click(await screen.findByRole('option', { name: 'atlas' }));
    await waitFor(() => expect(app.path()).toBe('/p/atlas'));
  });

  it('a lista termina com "Novo projeto", depois dos projetos', async () => {
    projectsAnswers([ATLAS, HYDRA]);
    const app = await openAsMember('/p/atlas', 'Board');

    await openList(app);

    expect(screen.getAllByRole('option').map((option) => option.textContent)).toEqual([
      'atlas',
      'hydra',
      'Novo projeto',
    ]);
    expect(screen.getByRole('listbox').querySelector('[role="separator"]')).not.toBeNull();
  });

  it('"Novo projeto" abre o modal sem mudar o projeto', async () => {
    projectsAnswers([ATLAS, HYDRA]);
    const app = await openAsMember('/p/atlas', 'Board');

    await chooseNewProject(app);

    const dialog = await screen.findByRole('dialog', { name: 'Novo projeto' });
    await waitFor(() =>
      expect(within(dialog).getByRole('textbox', { name: 'Nome do projeto' })).toHaveFocus(),
    );
    expect(app.path()).toBe('/p/atlas');
    // Atrás do modal, o select fica escondido do leitor de tela.
    expect(screen.getByRole('combobox', { name: 'Projeto', hidden: true })).toHaveTextContent(
      '~/projetos/atlas',
    );
  });

  it('Esc no modal devolve o foco ao select', async () => {
    projectsAnswers([ATLAS, HYDRA]);
    const app = await openAsMember('/p/atlas', 'Board');
    await chooseNewProject(app);
    const dialog = await screen.findByRole('dialog', { name: 'Novo projeto' });
    await waitFor(() =>
      expect(within(dialog).getByRole('textbox', { name: 'Nome do projeto' })).toHaveFocus(),
    );

    await app.user.keyboard('{Escape}');

    await waitFor(() => expect(dialog).not.toBeInTheDocument());
    await waitFor(() => expect(select()).toHaveFocus());
  });

  it('criar pelo select leva ao board novo com o foco no título', async () => {
    projectsBackend([ATLAS, HYDRA]);
    const app = await openAsMember('/p/atlas/historico', 'Histórico');
    await chooseNewProject(app);
    const dialog = await screen.findByRole('dialog', { name: 'Novo projeto' });
    const name = within(dialog).getByRole('textbox', { name: 'Nome do projeto' });
    await waitFor(() => expect(name).toHaveFocus());

    await app.user.type(name, 'Draco');
    await app.user.click(within(dialog).getByRole('button', { name: 'Criar projeto' }));

    await waitFor(() => expect(app.path()).toBe('/p/draco'));
    const heading = await screen.findByRole('heading', { level: 1, name: 'Board' });
    await waitFor(() => expect(heading).toHaveFocus());
    await new Promise((resolve) => setTimeout(resolve, 50));
    expect(heading).toHaveFocus();
  });

  it('sem projeto fica ativo só para criar', async () => {
    projectsAnswers([]);
    const app = await openAsMember('/', 'Nenhum projeto ainda');

    expect(select()).toBeEnabled();
    expect(select()).toHaveTextContent('nenhum');
    await openList(app);
    expect(screen.getAllByRole('option').map((option) => option.textContent)).toEqual([
      'Novo projeto',
    ]);
    expect(screen.queryByText('Nenhuma opção.')).not.toBeInTheDocument();
  });

  it('carregando, o select fica desativado', async () => {
    const release = projectsHeld([ATLAS]);
    await openAsMember('/p/atlas', 'Projeto');

    expect(select()).toBeDisabled();
    release();
    await screen.findByRole('heading', { level: 1, name: 'Board' });
    expect(select()).toBeEnabled();
  });

  it('com erro na lista, o select fica desativado', async () => {
    projectsAnswers({ code: 'INTERNAL', message: 'Erro interno.' }, 500);
    await openAsMember('/p/atlas', 'Falha ao carregar os projetos');

    expect(select()).toBeDisabled();
    expect(select()).toHaveTextContent('indisponível');
  });
});

type App = Awaited<ReturnType<typeof openAsMember>>;

async function openList(app: App) {
  select().focus();
  await app.user.keyboard('{Enter}');
  await screen.findByRole('listbox');
}

/** Pelo teclado: abre a lista, vai à última linha e confirma. */
async function chooseNewProject(app: App) {
  await openList(app);
  const option = screen.getByRole('option', { name: 'Novo projeto' });
  await app.user.keyboard('{End}');
  await waitFor(() => expect(option).toHaveFocus());
  await app.user.keyboard('{Enter}');
}
