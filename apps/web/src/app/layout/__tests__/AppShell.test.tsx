import { act, screen, waitFor, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { boardBackend } from '../../../test/board';
import { setReducedMotion } from '../../../test/matchMedia';
import { membersBackend } from '../../../test/members';
import { ATLAS, projectsAnswers, projectsHeld } from '../../../test/projects';
import { MEMBER, meAnswers, renderApp } from '../../../test/renderApp';
import { seedSession } from '../../../test/session';
import { settingsBackend } from '../../../test/settings';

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
      screen.getByRole('button', { name: 'Alex Souza' }),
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

  describe('rolagem na troca de página', () => {
    const sidebarLink = (name: string) =>
      within(screen.getByRole('complementary', { name: 'Menu lateral' })).getByRole('link', {
        name,
      });
    const title = (name: string) => screen.findByRole('heading', { level: 1, name });
    const scrolledTo = (y: number) =>
      Object.defineProperty(window, 'scrollY', { value: y, configurable: true });

    async function openBoard(path = '/p/atlas') {
      seedSession();
      meAnswers(MEMBER);
      boardBackend();
      const app = renderApp(path);
      await title('Board');
      const scroll = vi.spyOn(window, 'scrollTo');
      return { ...app, scroll };
    }

    afterEach(() => {
      vi.restoreAllMocks();
      // @ts-expect-error devolve o jsdom ao que era antes dos testes
      delete window.scrollY;
    });

    it('uma posição salva antes de recarregar não é aplicada', async () => {
      // A primeira entrada do histórico tem sempre a mesma chave, em qualquer carregamento.
      const scroll = vi.spyOn(window, 'scrollTo');
      sessionStorage.setItem('react-router-scroll-positions', '{"default":400}');
      seedSession();
      meAnswers(MEMBER);
      boardBackend();
      renderApp('/p/atlas');
      await screen.findByRole('link', { name: 'Vega' });
      // A recuperação vem numa transição, que pode demorar: espera a abertura acabar.
      await waitFor(() => expect(document.querySelector('[data-first-open]')).toBeNull());

      expect(scroll).not.toHaveBeenCalledWith(0, 400);
    });

    it('página nova começa no topo', async () => {
      const app = await openBoard();
      scrolledTo(400);

      await app.user.click(sidebarLink('Histórico'));
      await title('Histórico');

      expect(app.scroll).toHaveBeenLastCalledWith(0, 0);
    });

    it('voltar recupera a posição em que a pessoa estava', async () => {
      const app = await openBoard();
      scrolledTo(400);
      await app.user.click(sidebarLink('Histórico'));
      await title('Histórico');
      scrolledTo(0);

      await act(() => app.router.navigate(-1));
      await title('Board');

      expect(app.scroll).toHaveBeenLastCalledWith(0, 400);
    });

    it('continuar editando não rola', async () => {
      seedSession();
      meAnswers(MEMBER);
      settingsBackend();
      const app = renderApp('/p/atlas/configuracoes/regras');
      const pattern = await screen.findByRole('textbox', {
        name: 'Padrão do código do ticket na branch',
      });
      const scroll = vi.spyOn(window, 'scrollTo');
      scrolledTo(400);
      await app.user.type(pattern, 'x');

      await app.user.click(sidebarLink('Serviços'));
      const ask = await screen.findByRole('alertdialog', { name: 'Descartar alterações?' });
      await app.user.click(within(ask).getByRole('button', { name: 'Continuar editando' }));
      await waitFor(() => expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument());

      expect(scroll).not.toHaveBeenCalled();
    });

    it('abrir e fechar um ambiente não muda a posição do board', async () => {
      const app = await openBoard();
      scrolledTo(400);

      await app.user.click(await screen.findByRole('link', { name: 'Vega' }));
      const dialog = await screen.findByRole('dialog');
      expect(app.scroll).not.toHaveBeenCalled();

      await app.user.click(within(dialog).getByRole('button', { name: 'Fechar' }));
      await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
      // Fechar é voltar no histórico: a posição "recuperada" é a mesma.
      expect(app.scroll.mock.calls).not.toContainEqual([0, 0]);
    });

    it('o botão Reservar do card também não rola', async () => {
      const app = await openBoard();

      await app.user.click(await screen.findByRole('link', { name: 'Reservar Vega' }));
      await screen.findByRole('dialog', { name: /Reservar/ });

      expect(app.scroll).not.toHaveBeenCalled();
    });

    it('fechar o modal aberto por link direto não rola', async () => {
      const app = await openBoard('/p/atlas/ambientes/vega');
      const dialog = await screen.findByRole('dialog');

      await app.user.click(within(dialog).getByRole('button', { name: 'Fechar' }));
      await waitFor(() => expect(app.path()).toBe('/p/atlas'));

      expect(app.scroll).not.toHaveBeenCalled();
    });

    it('um endereço de ambiente que não existe não rola o board', async () => {
      const app = await openBoard();

      await act(() =>
        app.router.navigate('/p/atlas/ambientes/draco', { preventScrollReset: true }),
      );
      await waitFor(() => expect(app.path()).toBe('/p/atlas'));

      expect(app.scroll).not.toHaveBeenCalled();
    });

    it('destacar uma coluna, que só muda a busca, não rola', async () => {
      const app = await openBoard();
      const status = await screen.findByRole('group', { name: 'Destacar coluna por status' });

      await app.user.click(within(status).getAllByRole('button')[0]!);

      await waitFor(() => expect(window.location.search).toContain('destaque='));
      expect(app.scroll).not.toHaveBeenCalled();
    });
  });
});
