import { screen, waitFor } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { membersBackend } from '../../../test/members';
import { ATLAS, projectsAnswers, projectsHeld } from '../../../test/projects';
import { MEMBER, meAnswers, renderApp } from '../../../test/renderApp';
import { seedSession } from '../../../test/session';

describe('AppShell', () => {
  it('ordem do Tab: botão do menu, logo, seletor, avatar, menu lateral, conteúdo', async () => {
    seedSession();
    meAnswers(MEMBER);
    // No "não encontrado" o conteúdo tem um link: dá para ver o Tab chegar a ele.
    const app = renderApp('/p/draco');
    await screen.findByRole('heading', { level: 1, name: 'Projeto não encontrado' });

    const order = [
      screen.getByRole('button', { name: 'Alternar menu lateral' }),
      screen.getByRole('link', { name: '.env, início' }),
      screen.getByRole('combobox', { name: 'Projeto' }),
      screen.getByRole('button', { name: 'Equipe Acme' }),
      screen.getByRole('link', { name: 'Atlas' }),
      screen.getByRole('button', { name: 'Novo projeto' }),
      screen.getByRole('button', { name: 'Recolher menu lateral' }),
      screen.getByRole('link', { name: 'Voltar ao início' }),
    ];
    for (const element of order) {
      await app.user.tab();
      expect(element).toHaveFocus();
    }
  });

  function openMembers() {
    seedSession();
    meAnswers(MEMBER);
    membersBackend();
    return renderApp('/equipe/membros');
  }

  const pageTitles = () =>
    screen.getAllByRole('heading', { level: 1 }).map((title) => title.textContent);

  it('membros aparece com a lista de projetos falhando', async () => {
    projectsAnswers({ code: 'INTERNAL', message: 'Erro interno.' }, 500);
    openMembers();

    expect(await screen.findByRole('list', { name: 'Pessoas na equipe' })).toBeInTheDocument();
    const alert = await screen.findByRole('alert');
    expect(alert).toHaveTextContent('Não foi possível carregar os projetos');
    // A página já tem o título dela: a faixa não traz outro.
    expect(pageTitles()).toEqual(['Membros']);
  });

  it('membros aparece enquanto os projetos carregam, e o digitado fica quando chegam', async () => {
    const release = projectsHeld([ATLAS]);
    const app = openMembers();

    const email = await screen.findByRole('textbox', { name: 'E-mail' });
    expect(screen.getByRole('list', { name: 'Pessoas na equipe' })).toBeInTheDocument();
    expect(pageTitles()).toEqual(['Membros']);
    expect(screen.queryByRole('status', { busy: true })).not.toBeInTheDocument();
    await app.user.type(email, 'fabio@');

    release();
    await waitFor(() => expect(screen.getByRole('link', { name: 'Atlas' })).toBeInTheDocument());
    expect(screen.getByRole('textbox', { name: 'E-mail' })).toBe(email);
    expect(email).toHaveValue('fabio@');
  });

  it('o logo leva ao início e não há busca', async () => {
    seedSession();
    meAnswers(MEMBER);
    const app = renderApp('/p/atlas/historico');
    await screen.findByRole('heading', { level: 1, name: 'Histórico' });

    expect(screen.queryByRole('searchbox')).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Buscar/ })).not.toBeInTheDocument();
    await app.user.click(screen.getByRole('link', { name: '.env, início' }));

    expect(await screen.findByRole('heading', { level: 1, name: 'Board' })).toBeInTheDocument();
    expect(app.path()).toBe('/p/atlas');
  });
});
