import { act, fireEvent, screen, waitFor, within } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { boardBackend } from '../../../test/board';
import { setNarrow } from '../../../test/matchMedia';
import { membersBackend } from '../../../test/members';
import { ATLAS, HYDRA, projectsAnswers, projectsHeld, VEGA } from '../../../test/projects';
import { MEMBER, meAnswers, renderApp } from '../../../test/renderApp';
import { seedSession } from '../../../test/session';
import { settingsBackend } from '../../../test/settings';
import { useSidebarStore } from '../../../lib/useSidebar';

async function openAsMember(path = '/p/atlas', title = 'Board') {
  seedSession();
  meAnswers(MEMBER);
  const app = renderApp(path);
  await screen.findByRole('heading', { level: 1, name: title });
  return app;
}

const sidebar = () => screen.getByRole('complementary', { name: 'Menu lateral' });
const sectionsNav = () => within(sidebar()).getByRole('navigation', { name: 'Seções do projeto' });
const toggle = () => screen.getByRole('button', { name: 'Alternar menu lateral' });
const current = (link: HTMLElement) => link.getAttribute('aria-current');

const SUBPAGES = [
  'Projeto',
  'Ambientes',
  'Serviços',
  'Regras',
  'Aviso do pipeline',
  'Leitura do código',
];

describe('grupo Configurações', () => {
  const group = () => within(sectionsNav()).getByRole('button', { name: 'Configurações' });
  const subitems = () =>
    within(sectionsNav()).queryAllByRole('link', { name: /^(?!Board|Histórico)/ });

  it('no board começa fechado; abrir mostra as seis subpáginas, na ordem, e fechar esconde', async () => {
    projectsAnswers([ATLAS]);
    const app = await openAsMember();

    expect(group()).toHaveAttribute('aria-expanded', 'false');
    expect(subitems()).toHaveLength(0);

    await app.user.click(group());
    expect(group()).toHaveAttribute('aria-expanded', 'true');
    const list = document.getElementById(group().getAttribute('aria-controls') ?? '');
    expect(list).not.toBeNull();
    expect(subitems().map((link) => link.textContent)).toEqual(SUBPAGES);
    expect(within(list!).getByRole('link', { name: 'Regras' })).toHaveAttribute(
      'href',
      '/p/atlas/configuracoes/regras',
    );
    // Abrir o grupo não navega.
    expect(app.path()).toBe('/p/atlas');

    await app.user.click(group());
    expect(group()).toHaveAttribute('aria-expanded', 'false');
    expect(subitems()).toHaveLength(0);
  });

  it.each([
    ['Enter', '{Enter}'],
    ['Espaço', ' '],
  ])('abre e fecha pelo teclado (%s)', async (_key, key) => {
    projectsAnswers([ATLAS]);
    const app = await openAsMember();
    group().focus();

    await app.user.keyboard(key);
    expect(group()).toHaveAttribute('aria-expanded', 'true');
    expect(group()).toHaveFocus();
    await app.user.keyboard(key);
    expect(group()).toHaveAttribute('aria-expanded', 'false');
  });

  it('dentro de Configurações o grupo abre sozinho, marca a subpágina e pode ser fechado', async () => {
    projectsAnswers([ATLAS]);
    settingsBackend();
    const app = await openAsMember('/p/atlas/configuracoes/regras', 'Regras');

    expect(group()).toHaveAttribute('aria-expanded', 'true');
    expect(current(within(sectionsNav()).getByRole('link', { name: 'Regras' }))).toBe('page');
    expect(current(within(sectionsNav()).getByRole('link', { name: 'Projeto' }))).toBeNull();

    await app.user.click(group());
    expect(group()).toHaveAttribute('aria-expanded', 'false');
    // Fechado, o grupo continua dizendo que a página aberta é dele.
    expect(group()).toHaveClass('text-accent');
  });

  it('escolher uma subpágina no menu aberto deixa o foco no subitem', async () => {
    projectsAnswers([ATLAS]);
    settingsBackend();
    const app = await openAsMember('/p/atlas/configuracoes/projeto', 'Projeto');

    // O `h1` oculto do carregando também é "Projeto": espera o menu do projeto.
    const services = await screen.findByRole('link', { name: 'Serviços' });
    await app.user.click(services);

    await screen.findByRole('heading', { level: 1, name: 'Serviços' });
    expect(app.path()).toBe('/p/atlas/configuracoes/servicos');
    expect(current(services)).toBe('page');
    expect(services).toHaveFocus();
  });

  it('chegar a Configurações por outro caminho abre o grupo', async () => {
    projectsAnswers([ATLAS]);
    settingsBackend();
    const app = await openAsMember();
    expect(group()).toHaveAttribute('aria-expanded', 'false');

    await act(() => app.router.navigate('/p/atlas/configuracoes/ambientes'));

    await screen.findByRole('heading', { level: 1, name: 'Ambientes' });
    expect(group()).toHaveAttribute('aria-expanded', 'true');
  });

  it('sair de Configurações não fecha o grupo', async () => {
    projectsAnswers([ATLAS]);
    settingsBackend();
    boardBackend();
    const app = await openAsMember('/p/atlas/configuracoes/regras', 'Regras');
    expect(group()).toHaveAttribute('aria-expanded', 'true');

    await app.user.click(within(sectionsNav()).getByRole('link', { name: 'Board' }));

    await screen.findByRole('heading', { level: 1, name: 'Board' });
    expect(group()).toHaveAttribute('aria-expanded', 'true');
    expect(group()).toHaveClass('text-fg-soft');
  });

  it('em tela estreita, o grupo abre em linha no menu empilhado', async () => {
    setNarrow(true);
    projectsAnswers([ATLAS]);
    const app = await openAsMember();
    await app.user.click(toggle());

    await app.user.click(group());

    expect(subitems().map((link) => link.textContent)).toEqual(SUBPAGES);
    expect(screen.queryByRole('menu')).not.toBeInTheDocument();
  });

  describe('menu recolhido', () => {
    async function openCollapsed(path = '/p/atlas', title = 'Board') {
      projectsAnswers([ATLAS]);
      settingsBackend();
      const app = await openAsMember(path, title);
      await app.user.click(
        within(sidebar()).getByRole('button', { name: 'Recolher menu lateral' }),
      );
      return app;
    }
    const icon = () => within(sidebar()).getByRole('button', { name: 'Configurações' });

    it('o ícone abre um painel com as seis subpáginas', async () => {
      const app = await openCollapsed();
      expect(icon()).toHaveAttribute('aria-haspopup', 'menu');

      await app.user.click(icon());

      const menu = await screen.findByRole('menu', { name: 'Configurações' });
      expect(
        within(menu)
          .getAllByRole('menuitem')
          .map((item) => item.textContent),
      ).toEqual(SUBPAGES);
    });

    it('escolher uma subpágina leva o foco ao título dela', async () => {
      const app = await openCollapsed();
      await app.user.click(icon());
      const menu = await screen.findByRole('menu', { name: 'Configurações' });

      await app.user.click(within(menu).getByRole('menuitem', { name: 'Ambientes' }));

      const title = await screen.findByRole('heading', { level: 1, name: 'Ambientes' });
      expect(app.path()).toBe('/p/atlas/configuracoes/ambientes');
      await waitFor(() => expect(title).toHaveFocus());
      expect(screen.queryByRole('menu')).not.toBeInTheDocument();
    });

    it('pelo teclado: Enter abre, setas e Enter escolhem, e o foco vai ao título', async () => {
      const app = await openCollapsed();
      icon().focus();

      await app.user.keyboard('{Enter}');
      const menu = await screen.findByRole('menu', { name: 'Configurações' });
      await waitFor(() =>
        expect(within(menu).getByRole('menuitem', { name: 'Projeto' })).toHaveFocus(),
      );
      await app.user.keyboard('{ArrowDown}{ArrowDown}{Enter}');

      const title = await screen.findByRole('heading', { level: 1, name: 'Serviços' });
      await waitFor(() => expect(title).toHaveFocus());
    });

    it('Ctrl+clique (outra aba) não navega, devolve o foco ao ícone e não deixa pedido de foco', async () => {
      const app = await openCollapsed();
      await app.user.click(icon());
      const menu = await screen.findByRole('menu', { name: 'Configurações' });

      await app.user.keyboard('{Control>}');
      await app.user.click(within(menu).getByRole('menuitem', { name: 'Ambientes' }));
      await app.user.keyboard('{/Control}');

      expect(app.path()).toBe('/p/atlas');
      await waitFor(() => expect(icon()).toHaveFocus());
      // Chegar à página depois, por outro caminho, não rouba o foco para o título.
      await act(() => app.router.navigate('/p/atlas/configuracoes/ambientes'));
      const title = await screen.findByRole('heading', { level: 1, name: 'Ambientes' });
      expect(title).not.toHaveFocus();
    });

    it('Esc fecha o painel e devolve o foco ao ícone', async () => {
      const app = await openCollapsed();
      await app.user.click(icon());
      await screen.findByRole('menu', { name: 'Configurações' });

      await app.user.keyboard('{Escape}');

      await waitFor(() => expect(screen.queryByRole('menu')).not.toBeInTheDocument());
      await waitFor(() => expect(icon()).toHaveFocus());
      expect(app.path()).toBe('/p/atlas');
    });

    it('dentro de Configurações o ícone fica marcado, e o painel marca a subpágina', async () => {
      const app = await openCollapsed('/p/atlas/configuracoes/regras', 'Regras');

      expect(icon()).toHaveClass('text-accent');
      await app.user.click(icon());
      const menu = await screen.findByRole('menu', { name: 'Configurações' });
      expect(current(within(menu).getByRole('menuitem', { name: 'Regras' }))).toBe('page');
    });

    it('escolher a subpágina já aberta devolve o foco ao ícone', async () => {
      const app = await openCollapsed('/p/atlas/configuracoes/regras', 'Regras');
      await app.user.click(icon());
      const menu = await screen.findByRole('menu', { name: 'Configurações' });

      await app.user.click(within(menu).getByRole('menuitem', { name: 'Regras' }));

      await waitFor(() => expect(icon()).toHaveFocus());
    });
  });
});

describe('SideNav', () => {
  it('mostra só o projeto aberto, com as seções como itens principais', async () => {
    projectsAnswers([ATLAS, HYDRA, VEGA]);
    const app = await openAsMember('/p/atlas/historico', 'Histórico');
    const nav = within(sectionsNav());

    expect(within(sidebar()).queryByRole('navigation', { name: 'Projetos' })).toBeNull();
    // O projeto aberto é o título do menu, não um link.
    expect(nav.getByTitle('Atlas')).toHaveTextContent('Atlas');
    expect(nav.queryByRole('link', { name: 'Atlas' })).not.toBeInTheDocument();
    expect(nav.getAllByRole('link').map((link) => link.textContent)).toEqual([
      'Board',
      'Histórico',
    ]);
    // Configurações é um grupo (botão), fechado fora dele.
    expect(nav.getByRole('button', { name: 'Configurações' })).toHaveAttribute(
      'aria-expanded',
      'false',
    );
    for (const name of ['Hydra', 'Vega']) {
      expect(within(sidebar()).queryByRole('link', { name })).not.toBeInTheDocument();
    }
    expect(within(sidebar()).queryByRole('button', { name: 'Novo projeto' })).toBeNull();
    expect(current(nav.getByRole('link', { name: 'Histórico' }))).toBe('page');
    expect(current(nav.getByRole('link', { name: 'Board' }))).toBeNull();

    await app.user.click(nav.getByRole('link', { name: 'Board' }));
    expect(app.path()).toBe('/p/atlas');
    expect(current(nav.getByRole('link', { name: 'Board' }))).toBe('page');
    expect(current(nav.getByRole('link', { name: 'Histórico' }))).toBeNull();
  });

  it('nome longo do projeto corta com reticências e fica inteiro no title', async () => {
    const long = { ...ATLAS, name: `Atlas ${'Plataforma Integrada '.repeat(4).trim()}` };
    projectsAnswers([long]);
    await openAsMember('/p/atlas', 'Board');

    const title = within(sectionsNav()).getByTitle(long.name);
    expect(title).toHaveTextContent(long.name);
    expect(within(title).getByText(long.name)).toHaveClass('min-w-0', 'truncate');
  });

  it('fora de um projeto, o menu só tem a equipe', async () => {
    projectsAnswers([ATLAS, HYDRA]);
    membersBackend();
    await openAsMember('/equipe/membros', 'Membros');
    await waitFor(() => expect(screen.getByRole('combobox', { name: 'Projeto' })).toBeEnabled());

    expect(within(sidebar()).queryByRole('navigation', { name: 'Seções do projeto' })).toBeNull();
    expect(within(sidebar()).queryAllByRole('link')).toEqual([]);
    expect(within(sidebar()).getByTitle('Acme')).toBeInTheDocument();
    expect(
      within(sidebar()).getByRole('button', { name: 'Recolher menu lateral' }),
    ).toBeInTheDocument();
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
    // O grupo Configurações não se diz atual fora dele.
    expect(screen.getByRole('button', { name: 'Configurações', hidden: true })).not.toHaveClass(
      'text-accent',
    );
  });

  it('mostra a equipe, sem ação, com o nome completo no título', async () => {
    await openAsMember();

    expect(within(sidebar()).getByTitle('Acme')).toHaveTextContent('Acme');
    expect(within(sidebar()).queryByRole('button', { name: /Acme/ })).not.toBeInTheDocument();
  });

  it('recolhido mantém os nomes acessíveis, sem projetos nem "Novo projeto"', async () => {
    projectsAnswers([ATLAS, HYDRA]);
    const app = await openAsMember();

    await app.user.click(within(sidebar()).getByRole('button', { name: 'Recolher menu lateral' }));

    const rail = within(sidebar());
    expect(rail.getByRole('img', { name: 'Equipe Acme' })).toHaveAttribute('title', 'Acme');
    expect(rail.queryByRole('navigation', { name: 'Projetos' })).toBeNull();
    expect(rail.queryByRole('link', { name: 'Atlas' })).toBeNull();
    expect(rail.queryByRole('link', { name: 'Hydra' })).toBeNull();
    expect(rail.queryByRole('button', { name: 'Novo projeto' })).toBeNull();

    const sections = within(rail.getByRole('navigation', { name: 'Seções do projeto' }));
    for (const name of ['Board', 'Histórico']) {
      expect(sections.getByRole('link', { name })).toHaveAttribute('title', name);
    }
    expect(sections.getByRole('button', { name: 'Configurações' })).toHaveAttribute(
      'title',
      'Configurações',
    );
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
    await app.user.click(within(sectionsNav()).getByRole('link', { name: 'Histórico' }));

    expect(app.path()).toBe('/p/atlas/historico');
    expect(toggle()).toHaveAttribute('aria-expanded', 'true');
  });

  it('carregando a lista, o menu mostra o esqueleto do projeto', async () => {
    const release = projectsHeld([ATLAS]);
    await openAsMember('/p/atlas', 'Projeto');

    expect(sectionsNav()).toHaveAttribute('aria-busy', 'true');
    expect(within(sectionsNav()).getByText('Carregando projeto')).toHaveClass('sr-only');
    expect(within(sectionsNav()).queryAllByRole('link')).toEqual([]);

    release();
    await screen.findByRole('heading', { level: 1, name: 'Board' });
    expect(sectionsNav()).not.toHaveAttribute('aria-busy');
    expect(within(sectionsNav()).getByTitle('Atlas')).toBeInTheDocument();
    expect(within(sectionsNav()).getAllByRole('link')).toHaveLength(2);
    expect(
      within(sectionsNav()).getByRole('button', { name: 'Configurações' }),
    ).toBeInTheDocument();
  });

  it('com falha na lista, o menu não mostra seções', async () => {
    projectsAnswers({ code: 'INTERNAL', message: 'Erro interno.' }, 500);
    await openAsMember('/p/atlas', 'Falha ao carregar os projetos');

    expect(within(sidebar()).queryByRole('navigation', { name: 'Seções do projeto' })).toBeNull();
  });

  it('o rodapé do menu fica fora da região que rola', async () => {
    projectsAnswers([ATLAS, HYDRA]);
    const app = await openAsMember();
    const region = () => sectionsNav().closest('[data-scroll-region]');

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
