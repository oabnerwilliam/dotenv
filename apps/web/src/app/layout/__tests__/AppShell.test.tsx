import { act, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { setReducedMotion } from '../../../test/matchMedia';
import { membersBackend } from '../../../test/members';
import { ATLAS, projectsAnswers, projectsHeld } from '../../../test/projects';
import { MEMBER, meAnswers, renderApp } from '../../../test/renderApp';
import { seedSession } from '../../../test/session';

describe('AppShell', () => {
  it('ordem do Tab: botão do menu, logo, seletor, avatar, menu lateral, alça, conteúdo', async () => {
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
      // Projeto que não existe: o menu lateral não tem seções; no rodapé, a equipe e o "Recolher".
      screen.getByRole('button', { name: 'Acme' }),
      screen.getByRole('button', { name: 'Recolher menu lateral' }),
      screen.getByRole('separator', { name: 'Largura do menu lateral' }),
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
    await waitFor(() => expect(screen.getByRole('combobox', { name: 'Projeto' })).toBeEnabled());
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

  describe('nav que some ao rolar', () => {
    const banner = () => screen.getByRole('banner');
    const isHidden = () => banner().getAttribute('data-hidden') === 'true';

    function scrollTo(y: number) {
      act(() => {
        Object.defineProperty(window, 'scrollY', { value: y, configurable: true });
        window.dispatchEvent(new Event('scroll'));
      });
    }

    async function openBoard() {
      seedSession();
      meAnswers(MEMBER);
      const app = renderApp('/p/atlas');
      await screen.findByRole('heading', { level: 1, name: 'Board' });
      return app;
    }

    afterEach(() => {
      // @ts-expect-error devolve o jsdom ao que era antes dos testes
      delete window.scrollY;
    });

    it('a nav carrega data-hidden e o muda ao rolar', async () => {
      await openBoard();
      expect(isHidden()).toBe(false);

      scrollTo(100);
      scrollTo(200);
      expect(isHidden()).toBe(true);

      scrollTo(150);
      expect(isHidden()).toBe(false);
    });

    it('o foco na nav a mantém visível', async () => {
      const app = await openBoard();
      scrollTo(100);
      scrollTo(200);
      expect(isHidden()).toBe(true);

      await app.user.tab();

      expect(screen.getByRole('button', { name: 'Alternar menu lateral' })).toHaveFocus();
      expect(isHidden()).toBe(false);
    });

    it('a nav não some com movimento reduzido', async () => {
      setReducedMotion(true);
      await openBoard();

      scrollTo(100);
      scrollTo(200);

      expect(isHidden()).toBe(false);
    });
  });
});
