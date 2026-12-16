import { act, fireEvent, screen, waitFor, within } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { boardBackend } from '../../../test/board';
import { connectionsBackend } from '../../../test/connections';
import { setNarrow } from '../../../test/matchMedia';
import { DIANA, ENZO, membersBackend } from '../../../test/members';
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

const TEAM_ITEMS = ['Visão geral', 'Membros', 'Conexões'];

const SUBPAGES = [
  'Projeto',
  'Ambientes',
  'Serviços',
  'Regras',
  'Aviso do pipeline',
  'Leituras das conexões',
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

describe('grupo Equipe', () => {
  const teamNav = () => within(sidebar()).getByRole('navigation', { name: 'Equipe' });
  const teamButton = () => within(teamNav()).getByRole('button', { name: 'Acme' });
  const teamLinks = () => within(teamNav()).queryAllByRole('link');
  /** `a` vem antes de `b` no documento (a ordem do Tab). */
  const before = (a: Element, b: Element) =>
    Boolean(a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING);

  it('fica no rodapé, depois do projeto e antes do "Recolher", fechado e sem o bloco do alto', async () => {
    projectsAnswers([ATLAS]);
    await openAsMember();

    expect(teamButton()).toHaveAttribute('aria-expanded', 'false');
    expect(teamButton()).toHaveAttribute('title', 'Acme');
    expect(teamButton()).toHaveClass('text-fg');
    expect(teamLinks()).toEqual([]);
    const collapse = within(sidebar()).getByRole('button', { name: 'Recolher menu lateral' });
    expect(before(sectionsNav(), teamButton())).toBe(true);
    expect(before(teamButton(), collapse)).toBe(true);
    // Fora da região que rola: abrir os grupos nunca tira o botão da tela.
    expect(sectionsNav().closest('[data-scroll-region]')).not.toContainElement(teamButton());
  });

  it('abrir mostra os três itens acima do botão, com o foco no primeiro; Esc fecha e volta ao botão', async () => {
    projectsAnswers([ATLAS]);
    connectionsBackend();
    const app = await openAsMember();

    await app.user.click(teamButton());

    expect(teamButton()).toHaveAttribute('aria-expanded', 'true');
    const list = document.getElementById(teamButton().getAttribute('aria-controls') ?? '');
    expect(list).not.toBeNull();
    expect(teamLinks().map((link) => link.textContent)).toEqual(TEAM_ITEMS);
    expect(teamLinks().map((link) => link.getAttribute('href'))).toEqual([
      '/equipe',
      '/equipe/membros',
      '/equipe/conexoes',
    ]);
    expect(before(list!, teamButton())).toBe(true);
    expect(teamLinks()[0]).toHaveFocus();
    // Abrir não navega.
    expect(app.path()).toBe('/p/atlas');

    // A ordem do Tab segue a da tela: os itens, o botão, o "Recolher".
    await app.user.tab();
    expect(teamLinks()[1]).toHaveFocus();
    await app.user.tab();
    await app.user.tab();
    expect(teamButton()).toHaveFocus();
    await app.user.tab();
    expect(within(sidebar()).getByRole('button', { name: 'Recolher menu lateral' })).toHaveFocus();

    await app.user.click(teamLinks()[2]!);
    await screen.findByRole('heading', { level: 1, name: 'Conexões' });
    teamLinks()[1]!.focus();
    await app.user.keyboard('{Escape}');
    expect(teamButton()).toHaveAttribute('aria-expanded', 'false');
    expect(teamButton()).toHaveFocus();
  });

  it.each([
    ['Enter', '{Enter}'],
    ['Espaço', ' '],
  ])('abre pelo teclado (%s) e o botão fecha de novo', async (_key, key) => {
    projectsAnswers([ATLAS]);
    const app = await openAsMember();
    teamButton().focus();

    await app.user.keyboard(key);
    expect(teamLinks()[0]).toHaveFocus();

    await app.user.click(teamButton());
    expect(teamButton()).toHaveAttribute('aria-expanded', 'false');
    expect(teamLinks()).toEqual([]);
  });

  it('nas páginas da equipe abre sozinho, marca o item e não move o foco', async () => {
    projectsAnswers([ATLAS]);
    membersBackend();
    const app = await openAsMember('/equipe/membros', 'Membros');

    expect(teamButton()).toHaveAttribute('aria-expanded', 'true');
    expect(teamButton()).toHaveClass('text-accent');
    expect(current(within(teamNav()).getByRole('link', { name: 'Membros' }))).toBe('page');
    expect(current(within(teamNav()).getByRole('link', { name: 'Visão geral' }))).toBeNull();
    expect(document.body).toHaveFocus();

    await app.user.click(teamButton());
    expect(teamButton()).toHaveAttribute('aria-expanded', 'false');
    // Fechado, continua dizendo que a página aberta é dele.
    expect(teamButton()).toHaveClass('text-accent');
  });

  it('escolher um item no menu aberto navega e deixa o foco nele', async () => {
    projectsAnswers([ATLAS]);
    membersBackend();
    connectionsBackend();
    const app = await openAsMember('/equipe/membros', 'Membros');

    const overview = within(teamNav()).getByRole('link', { name: 'Visão geral' });
    await app.user.click(overview);

    await screen.findByRole('heading', { level: 1, name: 'Acme' });
    expect(app.path()).toBe('/equipe');
    expect(current(overview)).toBe('page');
    expect(overview).toHaveFocus();
  });

  it('chegar a uma página da equipe por outro caminho abre o grupo', async () => {
    projectsAnswers([ATLAS]);
    membersBackend();
    const app = await openAsMember();
    expect(teamButton()).toHaveAttribute('aria-expanded', 'false');

    await act(() => app.router.navigate('/equipe/membros'));

    await screen.findByRole('heading', { level: 1, name: 'Membros' });
    expect(teamButton()).toHaveAttribute('aria-expanded', 'true');
  });

  it('em tela estreita abre para baixo, sem mover o foco', async () => {
    setNarrow(true);
    projectsAnswers([ATLAS]);
    const app = await openAsMember();
    await app.user.click(toggle());

    teamButton().focus();
    await app.user.keyboard('{Enter}');

    expect(teamLinks().map((link) => link.textContent)).toEqual(TEAM_ITEMS);
    const list = document.getElementById(teamButton().getAttribute('aria-controls') ?? '');
    expect(before(teamButton(), list!)).toBe(true);
    expect(teamButton()).toHaveFocus();
    expect(screen.queryByRole('menu')).not.toBeInTheDocument();

    teamLinks()[0]!.focus();
    await app.user.keyboard('{Escape}');
    expect(teamButton()).toHaveFocus();
    expect(teamLinks()).toEqual([]);
  });

  describe('menu recolhido', () => {
    async function openCollapsed(path = '/p/atlas', title = 'Board') {
      projectsAnswers([ATLAS]);
      membersBackend();
      connectionsBackend();
      const app = await openAsMember(path, title);
      await app.user.click(
        within(sidebar()).getByRole('button', { name: 'Recolher menu lateral' }),
      );
      return app;
    }

    it('o quadrado fica na base, depois das seções, e abre o painel com os três itens', async () => {
      const app = await openCollapsed();
      const expand = within(sidebar()).getByRole('button', { name: 'Expandir menu lateral' });
      expect(before(sectionsNav(), teamButton())).toBe(true);
      expect(before(teamButton(), expand)).toBe(true);
      expect(teamButton()).toHaveAttribute('aria-haspopup', 'menu');
      expect(teamButton().querySelector('[aria-hidden="true"]')).toHaveTextContent(/^Ac$/);

      await app.user.click(teamButton());

      const menu = await screen.findByRole('menu', { name: 'Acme' });
      expect(
        within(menu)
          .getAllByRole('menuitem')
          .map((item) => item.textContent),
      ).toEqual(TEAM_ITEMS);
    });

    it('escolher um item leva o foco ao título da página', async () => {
      const app = await openCollapsed();
      await app.user.click(teamButton());
      const menu = await screen.findByRole('menu', { name: 'Acme' });

      await app.user.click(within(menu).getByRole('menuitem', { name: 'Visão geral' }));

      const title = await screen.findByRole('heading', { level: 1, name: 'Acme' });
      expect(app.path()).toBe('/equipe');
      await waitFor(() => expect(title).toHaveFocus());
      expect(screen.queryByRole('menu')).not.toBeInTheDocument();
    });

    it('Esc fecha o painel e devolve o foco ao quadrado', async () => {
      const app = await openCollapsed();
      await app.user.click(teamButton());
      await screen.findByRole('menu', { name: 'Acme' });

      await app.user.keyboard('{Escape}');

      await waitFor(() => expect(screen.queryByRole('menu')).not.toBeInTheDocument());
      await waitFor(() => expect(teamButton()).toHaveFocus());
    });

    it('nas páginas da equipe o quadrado fica marcado e o painel marca o item', async () => {
      const app = await openCollapsed('/equipe/conexoes', 'Conexões');

      expect(teamButton()).toHaveClass('text-accent');
      await app.user.click(teamButton());
      const menu = await screen.findByRole('menu', { name: 'Acme' });
      expect(current(within(menu).getByRole('menuitem', { name: 'Conexões' }))).toBe('page');
    });
  });
});

describe('selo de pedidos de entrada no menu da equipe', () => {
  const teamNav = () => within(sidebar()).getByRole('navigation', { name: 'Equipe' });
  const people = {
    members: [
      {
        id: 'm1',
        userId: 'u1',
        name: 'Alex Souza',
        email: 'alex@acme.example',
        role: 'admin' as const,
      },
    ],
    invites: [],
  };

  it('o admin vê quantos pedidos esperam no botão da equipe e no item "Membros"', async () => {
    projectsAnswers([ATLAS]);
    membersBackend(people, [DIANA, ENZO]);
    const app = await openAsMember();

    const button = await within(teamNav()).findByRole('button', {
      name: /Acme.*2 pedidos esperando/,
    });
    await app.user.click(button);

    expect(
      within(teamNav()).getByRole('link', { name: 'Membros 2 pedidos esperando' }),
    ).toBeVisible();
    // O selo do botão só aparece com a lista fechada: o do item já diz a mesma coisa.
    expect(within(teamNav()).getByRole('button', { name: 'Acme' })).toBeVisible();
  });

  it('com um pedido, o texto fica no singular', async () => {
    projectsAnswers([ATLAS]);
    membersBackend(people, [DIANA]);
    await openAsMember();

    expect(
      await within(teamNav()).findByRole('button', { name: /Acme.*1 pedido esperando/ }),
    ).toBeVisible();
  });

  it('sem pedidos, nenhum selo', async () => {
    projectsAnswers([ATLAS]);
    membersBackend(people, []);
    await openAsMember();

    await waitFor(() =>
      expect(within(teamNav()).getByRole('button', { name: 'Acme' })).toBeVisible(),
    );
    expect(within(teamNav()).queryByText(/pedidos? esperando/)).toBeNull();
  });

  it('quem não é admin não vê o selo', async () => {
    projectsAnswers([ATLAS]);
    membersBackend(people, [DIANA]);
    seedSession();
    meAnswers({ ...MEMBER, role: 'member' });
    renderApp('/p/atlas');
    await screen.findByRole('heading', { level: 1, name: 'Board' });

    expect(within(teamNav()).getByRole('button', { name: 'Acme' })).toBeVisible();
    expect(within(teamNav()).queryByText(/pedidos? esperando/)).toBeNull();
  });

  it('no menu recolhido, o quadrado e o item carregam o selo', async () => {
    projectsAnswers([ATLAS]);
    membersBackend(people, [DIANA, ENZO]);
    connectionsBackend();
    const app = await openAsMember();
    await app.user.click(within(sidebar()).getByRole('button', { name: 'Recolher menu lateral' }));

    const square = await within(teamNav()).findByRole('button', {
      name: /Acme.*2 pedidos esperando/,
    });
    await app.user.click(square);

    const menu = await screen.findByRole('menu', { name: 'Acme' });
    expect(
      within(menu).getByRole('menuitem', { name: 'Membros 2 pedidos esperando' }),
    ).toBeVisible();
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

  it('fora de um projeto, o menu tem a dica, o grupo Equipe e o "Recolher"', async () => {
    projectsAnswers([ATLAS, HYDRA]);
    membersBackend();
    await openAsMember('/equipe/membros', 'Membros');
    await waitFor(() => expect(screen.getByRole('combobox', { name: 'Projeto' })).toBeEnabled());

    expect(within(sidebar()).queryByRole('navigation', { name: 'Seções do projeto' })).toBeNull();
    expect(
      within(sidebar()).getByText('Nenhum projeto aberto. Escolha um no seletor.'),
    ).toBeInTheDocument();
    expect(
      within(sidebar())
        .getAllByRole('link')
        .map((link) => link.textContent),
    ).toEqual(TEAM_ITEMS);
    expect(
      within(sidebar()).getByRole('button', { name: 'Recolher menu lateral' }),
    ).toBeInTheDocument();
  });

  it('dentro de um projeto, sem a dica', async () => {
    projectsAnswers([ATLAS]);
    await openAsMember();
    expect(within(sidebar()).queryByText(/Nenhum projeto aberto/)).not.toBeInTheDocument();
  });

  it('com falha na lista, sem a dica', async () => {
    projectsAnswers({ code: 'INTERNAL', message: 'Erro interno.' }, 500);
    membersBackend();
    await openAsMember('/equipe/membros', 'Membros');
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Não foi possível carregar os projetos',
    );
    expect(within(sidebar()).queryByText(/Nenhum projeto/)).not.toBeInTheDocument();
  });

  it('equipe sem projeto: a dica manda criar', async () => {
    projectsAnswers([]);
    membersBackend();
    await openAsMember('/equipe/membros', 'Membros');
    expect(
      await within(sidebar()).findByText('Nenhum projeto ainda. Crie um no seletor.'),
    ).toBeInTheDocument();
    expect(within(sidebar()).queryByText(/Escolha um/)).not.toBeInTheDocument();
  });

  it('carregando a lista, sem a dica', async () => {
    const release = projectsHeld([ATLAS]);
    membersBackend();
    await openAsMember('/equipe/membros', 'Membros');
    expect(within(sidebar()).queryByText(/Nenhum projeto aberto/)).not.toBeInTheDocument();
    release();
    expect(await within(sidebar()).findByText(/Nenhum projeto aberto/)).toBeInTheDocument();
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

  it('recolhido mantém os nomes acessíveis, sem projetos nem "Novo projeto"', async () => {
    projectsAnswers([ATLAS, HYDRA]);
    const app = await openAsMember();

    await app.user.click(within(sidebar()).getByRole('button', { name: 'Recolher menu lateral' }));

    const rail = within(sidebar());
    expect(
      within(rail.getByRole('navigation', { name: 'Equipe' })).getByRole('button', {
        name: 'Acme',
      }),
    ).toHaveAttribute('title', 'Acme');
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
