import { act, fireEvent, screen, waitFor, within } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { boardBackend } from '../../../test/board';
import { setNarrow } from '../../../test/matchMedia';
import { membersBackend } from '../../../test/members';
import { ATLAS, HYDRA, projectsAnswers, projectsHeld, VEGA } from '../../../test/projects';
import { MEMBER, meAnswers, renderApp } from '../../../test/renderApp';
import { seedSession } from '../../../test/session';
import { useSidebarStore } from '../../../lib/useSidebar';

async function openAsMember(path = '/p/atlas', title = 'Board') {
  seedSession();
  meAnswers(MEMBER);
  const app = renderApp(path);
  await screen.findByRole('heading', { level: 1, name: title });
  return app;
}

const sidebar = () => screen.getByRole('complementary', { name: 'Menu lateral' });
const projectsNav = () => within(sidebar()).getByRole('navigation', { name: 'Projetos' });
const toggle = () => screen.getByRole('button', { name: 'Alternar menu lateral' });
const current = (link: HTMLElement) => link.getAttribute('aria-current');

describe('SideNav', () => {
  it('lista os projetos e marca a seção atual com aria-current', async () => {
    projectsAnswers([ATLAS, HYDRA, VEGA]);
    const app = await openAsMember('/p/atlas/historico', 'Histórico');
    const nav = within(projectsNav());

    // O atual não é link: embaixo dele ficam as seções.
    expect(nav.queryByRole('link', { name: 'Atlas' })).not.toBeInTheDocument();
    expect(nav.getByTitle('Atlas')).toHaveTextContent('Atlas');
    expect(nav.getAllByRole('link').map((link) => link.textContent)).toEqual([
      'Board',
      'Histórico',
      'Configurações',
      'Hydra',
      'Vega',
    ]);
    expect(current(nav.getByRole('link', { name: 'Histórico' }))).toBe('page');
    expect(current(nav.getByRole('link', { name: 'Board' }))).toBeNull();

    await app.user.click(nav.getByRole('link', { name: 'Board' }));
    expect(app.path()).toBe('/p/atlas');
    expect(current(nav.getByRole('link', { name: 'Board' }))).toBe('page');
    expect(current(nav.getByRole('link', { name: 'Histórico' }))).toBeNull();
  });

  it('outro projeto leva ao board dele', async () => {
    projectsAnswers([ATLAS, HYDRA]);
    const app = await openAsMember('/p/atlas/configuracoes', 'Configurações');

    await app.user.click(within(projectsNav()).getByRole('link', { name: 'Hydra' }));

    expect(app.path()).toBe('/p/hydra');
    expect(await screen.findByText('env list --project=hydra')).toBeInTheDocument();
    expect(within(projectsNav()).getByRole('link', { name: 'Atlas' })).toBeInTheDocument();
    expect(within(projectsNav()).getByRole('link', { name: 'Board' })).toHaveAttribute(
      'href',
      '/p/hydra',
    );
  });

  it.each([
    ['aberto', false],
    ['recolhido', true],
  ])('com o drawer aberto, Board continua como página atual (menu %s)', async (_case, collapse) => {
    boardBackend();
    const app = await openAsMember();
    if (collapse) {
      await app.user.click(
        within(sidebar()).getByRole('button', { name: 'Recolher menu lateral' }),
      );
    }

    await app.user.click(await screen.findByRole('link', { name: 'Vega' }));
    await screen.findByRole('dialog', { name: 'Ambiente Vega' });

    // Atrás do drawer, o menu fica escondido do leitor de tela.
    const link = (name: string) => screen.getByRole('link', { name, hidden: true });
    expect(current(link('Board'))).toBe('page');
    expect(current(link('Histórico'))).toBeNull();
    expect(current(link('Configurações'))).toBeNull();
  });

  it.each([
    ['no board', '/p/atlas', 'Board'],
    ['nas configurações', '/p/atlas/configuracoes', 'Configurações'],
    ['nos membros, sem projeto aberto', '/equipe/membros', 'Membros'],
  ])('escolher outro projeto no menu leva o foco ao título (%s)', async (_case, path, title) => {
    projectsAnswers([ATLAS, HYDRA]);
    membersBackend();
    const app = await openAsMember(path, title);

    await app.user.click(await within(projectsNav()).findByRole('link', { name: 'Hydra' }));

    // O link usado vira o item do projeto atual, que não é focável.
    expect(app.path()).toBe('/p/hydra');
    const heading = screen.getByRole('heading', { level: 1, name: 'Board' });
    await waitFor(() => expect(heading).toHaveFocus());
  });

  it('abrir o projeto em outra aba não guarda o pedido de foco', async () => {
    projectsAnswers([ATLAS, HYDRA]);
    const app = await openAsMember('/p/atlas');
    const link = within(projectsNav()).getByRole('link', { name: 'Hydra' });

    fireEvent.click(link, { ctrlKey: true });
    // Mais tarde, a pessoa chega ao mesmo endereço por outro caminho.
    await act(() => app.router.navigate('/p/hydra'));

    expect(await screen.findByText('env list --project=hydra')).toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 1, name: 'Board' })).not.toHaveFocus();
  });

  it('mostra a equipe, sem ação, com o nome completo no título', async () => {
    await openAsMember();

    expect(within(sidebar()).getByTitle('Acme')).toHaveTextContent('Acme');
    expect(within(sidebar()).queryByRole('button', { name: /Acme/ })).not.toBeInTheDocument();
  });

  it('recolhido mantém os nomes acessíveis', async () => {
    projectsAnswers([ATLAS, HYDRA]);
    const app = await openAsMember();

    await app.user.click(within(sidebar()).getByRole('button', { name: 'Recolher menu lateral' }));

    const rail = within(sidebar());
    expect(rail.getByRole('img', { name: 'Equipe Acme' })).toHaveAttribute('title', 'Acme');
    const atlas = rail.getByRole('link', { name: 'Atlas' });
    expect(current(atlas)).toBe('true');
    expect(atlas).toHaveAttribute('title', 'Atlas');
    expect(within(atlas).getByText('At')).toHaveAttribute('aria-hidden', 'true');
    expect(current(rail.getByRole('link', { name: 'Hydra' }))).toBeNull();
    expect(rail.getByRole('button', { name: 'Novo projeto' })).toHaveAttribute(
      'title',
      'Novo projeto',
    );

    const sections = within(rail.getByRole('navigation', { name: 'Seções do projeto' }));
    for (const name of ['Board', 'Histórico', 'Configurações']) {
      expect(sections.getByRole('link', { name })).toHaveAttribute('title', name);
    }
    expect(current(sections.getByRole('link', { name: 'Board' }))).toBe('page');

    await app.user.click(rail.getByRole('button', { name: 'Expandir menu lateral' }));
    expect(within(sidebar()).getByText('Recolher')).toBeInTheDocument();
  });

  it('o botão da nav alterna o menu e o aria-expanded', async () => {
    const app = await openAsMember();
    expect(toggle()).toHaveAttribute('aria-expanded', 'true');
    expect(toggle()).toHaveAttribute('title', 'Menu lateral');

    await app.user.click(toggle());
    expect(toggle()).toHaveAttribute('aria-expanded', 'false');
    expect(
      within(sidebar()).getByRole('button', { name: 'Expandir menu lateral' }),
    ).toBeInTheDocument();

    await app.user.click(toggle());
    expect(toggle()).toHaveAttribute('aria-expanded', 'true');
  });

  it.each([
    ['Enter', '{Enter}'],
    ['Espaço', ' '],
  ])(
    'pelos botões do próprio menu, com %s, o foco segue para o botão que os substitui',
    async (_key, key) => {
      const app = await openAsMember();
      const own = (name: string) => within(sidebar()).getByRole('button', { name });

      own('Recolher menu lateral').focus();
      await app.user.keyboard(key);
      expect(own('Expandir menu lateral')).toHaveFocus();

      await app.user.keyboard(key);
      expect(own('Recolher menu lateral')).toHaveFocus();
    },
  );

  it('em tela estreita, recolher pelo menu o esconde e leva o foco ao botão da nav', async () => {
    setNarrow(true);
    const app = await openAsMember();
    await app.user.click(toggle());

    within(sidebar()).getByRole('button', { name: 'Recolher menu lateral' }).focus();
    await app.user.keyboard('{Enter}');

    expect(toggle()).toHaveFocus();
    expect(toggle()).toHaveAttribute('aria-expanded', 'false');
  });

  it('não move o foco ao carregar, pelo botão da nav nem quando a largura muda', async () => {
    const app = await openAsMember();
    expect(document.body).toHaveFocus();

    act(() => setNarrow(true));
    expect(toggle()).toHaveAttribute('aria-expanded', 'false');
    expect(document.body).toHaveFocus();
    act(() => setNarrow(false));
    expect(document.body).toHaveFocus();

    await app.user.click(toggle());
    expect(toggle()).toHaveFocus();
    await app.user.keyboard('{Enter}');
    expect(toggle()).toHaveFocus();
  });

  it('em tela estreita começa fechado e navegar não o fecha', async () => {
    setNarrow(true);
    projectsAnswers([ATLAS, HYDRA]);
    const app = await openAsMember();

    expect(toggle()).toHaveAttribute('aria-expanded', 'false');
    // Fechado, não é exibido na tela estreita.
    expect(sidebar()).toHaveClass('max-md:hidden');

    await app.user.click(toggle());
    expect(sidebar()).not.toHaveClass('max-md:hidden');
    await app.user.click(within(projectsNav()).getByRole('link', { name: 'Hydra' }));

    expect(app.path()).toBe('/p/hydra');
    expect(toggle()).toHaveAttribute('aria-expanded', 'true');
  });

  it('carregando a lista: nav ocupada, texto para o leitor de tela e "Novo projeto" desativado', async () => {
    const release = projectsHeld([ATLAS]);
    await openAsMember('/p/atlas', 'Projeto');

    expect(projectsNav()).toHaveAttribute('aria-busy', 'true');
    expect(within(projectsNav()).getByText('Carregando projetos')).toHaveClass('sr-only');
    expect(within(projectsNav()).getByRole('button', { name: 'Novo projeto' })).toBeDisabled();

    release();
    await screen.findByRole('heading', { level: 1, name: 'Board' });
    expect(projectsNav()).not.toHaveAttribute('aria-busy');
    expect(within(projectsNav()).getByRole('button', { name: 'Novo projeto' })).toBeEnabled();
  });

  it('falha ao listar aparece no menu, com "Novo projeto" desativado', async () => {
    projectsAnswers({ code: 'INTERNAL', message: 'Erro interno.' }, 500);
    await openAsMember('/p/atlas', 'Falha ao carregar os projetos');

    expect(
      within(projectsNav()).getByText('Não foi possível carregar os projetos.'),
    ).toBeInTheDocument();
    expect(within(projectsNav()).getByRole('button', { name: 'Novo projeto' })).toBeDisabled();
  });

  it('sem projeto, diz que não há nenhum e deixa criar', async () => {
    projectsAnswers([]);
    await openAsMember('/', 'Nenhum projeto ainda');

    expect(within(projectsNav()).getByText('Nenhum projeto.')).toBeInTheDocument();
    expect(within(projectsNav()).getByRole('button', { name: 'Novo projeto' })).toBeEnabled();
  });

  it('o rodapé do menu fica fora da região que rola', async () => {
    projectsAnswers([ATLAS, HYDRA]);
    const app = await openAsMember();
    const region = () => projectsNav().closest('[data-scroll-region]');

    expect(region()).not.toBeNull();
    const collapse = screen.getByRole('button', { name: 'Recolher menu lateral' });
    expect(region()).not.toContainElement(collapse);

    await app.user.click(collapse);

    expect(region()).not.toBeNull();
    const expand = screen.getByRole('button', { name: 'Expandir menu lateral' });
    expect(region()).not.toContainElement(expand);
    expect(region()).toContainElement(
      within(sidebar()).getByRole('navigation', { name: 'Seções do projeto' }),
    );
  });

  describe('largura', () => {
    const resizer = () =>
      within(sidebar()).queryByRole('separator', { name: 'Largura do menu lateral' });

    // O jsdom guarda a largura da janela como propriedade da própria `window`.
    const viewport = Object.getOwnPropertyDescriptor(window, 'innerWidth')!;
    afterEach(() => Object.defineProperty(window, 'innerWidth', viewport));

    it('a alça existe só com o menu aberto em tela larga', async () => {
      projectsAnswers([ATLAS]);
      const app = await openAsMember();
      expect(resizer()).toBeInTheDocument();

      await app.user.click(screen.getByRole('button', { name: 'Recolher menu lateral' }));
      expect(resizer()).not.toBeInTheDocument();

      await app.user.click(screen.getByRole('button', { name: 'Expandir menu lateral' }));
      act(() => setNarrow(true));
      expect(resizer()).not.toBeInTheDocument();
    });

    it('o teclado muda a largura, e ela sobrevive a recolher e expandir', async () => {
      projectsAnswers([ATLAS]);
      const app = await openAsMember();
      act(() => resizer()!.focus());

      await app.user.keyboard('{ArrowRight}');

      expect(sidebar().style.getPropertyValue('--sidebar-width')).toBe('260px');
      expect(resizer()).toHaveAttribute('aria-valuenow', '260');

      await app.user.click(screen.getByRole('button', { name: 'Recolher menu lateral' }));
      await app.user.click(screen.getByRole('button', { name: 'Expandir menu lateral' }));

      expect(sidebar().style.getPropertyValue('--sidebar-width')).toBe('260px');
    });

    it('largura salva de 360 numa janela de 800 é limitada', async () => {
      Object.defineProperty(window, 'innerWidth', { value: 800, configurable: true });
      localStorage.setItem('env.sidebar', '{"state":{"choice":null,"width":360},"version":0}');
      await useSidebarStore.persist.rehydrate();
      projectsAnswers([ATLAS]);
      await openAsMember();

      expect(resizer()).toHaveAttribute('aria-valuemax', '320');
      expect(resizer()).toHaveAttribute('aria-valuenow', '320');
    });

    it('tela que fica estreita no meio do arraste não deixa a largura do arraste', async () => {
      projectsAnswers([ATLAS]);
      // Aberto por escolha: na tela estreita o menu continua montado.
      useSidebarStore.getState().choose('expanded');
      await openAsMember();
      // O jsdom não tem `PointerEvent`: o evento sai de um `MouseEvent`, com o `pointerId`.
      const pointer = (type: string, clientX: number) => {
        const event = new MouseEvent(type, { bubbles: true, cancelable: true, button: 0, clientX });
        Object.defineProperty(event, 'pointerId', { value: 1 });
        fireEvent(resizer()!, event);
      };
      pointer('pointerdown', 244);
      pointer('pointermove', 320);
      expect(resizer()).toHaveAttribute('aria-valuenow', '320');

      act(() => setNarrow(true));
      act(() => setNarrow(false));

      expect(resizer()).toHaveAttribute('aria-valuenow', '244');
      expect(useSidebarStore.getState().width).toBeNull();
      expect(document.body.style.cursor).toBe('');
    });

    it('duplo clique volta ao padrão', async () => {
      projectsAnswers([ATLAS]);
      const app = await openAsMember();
      act(() => useSidebarStore.getState().setWidth(300));
      expect(resizer()).toHaveAttribute('aria-valuenow', '300');

      await app.user.dblClick(resizer()!);

      expect(resizer()).toHaveAttribute('aria-valuenow', '244');
      expect(useSidebarStore.getState().width).toBeNull();
    });
  });
});
