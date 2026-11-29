import { onlineManager } from '@tanstack/react-query';
import { act, screen, waitFor, within } from '@testing-library/react';
import { http, HttpResponse } from 'msw';
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  BOARD_ENVIRONMENTS,
  BOARD_HOMOLOG,
  BOARD_HYDRA,
  BOARD_TEMP,
  BOARD_URL,
  BOARD_VEGA,
  boardBackend,
} from '../../../test/board';
import { ATLAS, projectsBackend } from '../../../test/projects';
import { MEMBER, meAnswers, renderApp } from '../../../test/renderApp';
import { server } from '../../../test/server';
import { seedSession } from '../../../test/session';
import { ENVIRONMENTS_URL, settingsBackend } from '../../../test/settings';

const FAILURE = { code: 'INTERNAL', message: 'Erro interno.' };
const COLUMNS = ['Livres', 'Reservados', 'Em uso', 'Bloqueados'];

const title = () => screen.getByRole('heading', { level: 1, name: 'Board' });
const column = (name: string) => screen.getByRole('region', { name });
const card = (name: string) => screen.getByRole('link', { name });
const token = (name: string) => screen.getByRole('button', { name });
const refresh = () => screen.getByRole('button', { name: 'Atualizar o board' });
// A linha de situação fica ao lado do botão de atualizar.
const liveLine = () => within(refresh().parentElement!).getByRole('status');
const newButton = (name: string) =>
  screen.getByRole('button', { name: `Novo ambiente (coluna ${name})` });
const dimmed = () => COLUMNS.filter((name) => column(name).classList.contains('opacity-88'));
/** O evento que o navegador dispara ao voltar para a aba. */
const focusTab = () => act(() => void window.dispatchEvent(new Event('visibilitychange')));

function openAt(path = '/p/atlas') {
  seedSession();
  meAnswers(MEMBER);
  const projects = projectsBackend([ATLAS]);
  return { ...renderApp(path), projects };
}

async function openBoard(environments = BOARD_ENVIRONMENTS, path = '/p/atlas') {
  const board = boardBackend(environments);
  const app = openAt(path);
  // O carregando já tem as colunas: o botão atualizar só aparece com os dados.
  await screen.findByRole('button', { name: 'Atualizar o board' });
  return { ...app, board };
}

describe('BoardPage', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('mostra as quatro colunas na ordem, com cards e contagens', async () => {
    const second = { ...BOARD_VEGA, id: 'e9', slug: 'zeta', name: 'Zeta' };
    await openBoard([...BOARD_ENVIRONMENTS, second]);

    expect(title()).toBeInTheDocument();
    expect(screen.getByText('~/projetos/atlas')).toBeInTheDocument();
    expect(screen.getByText('env status --project=atlas')).toBeInTheDocument();
    const headings = screen.getAllByRole('heading', { level: 2 });
    // Os colchetes são enfeite; as minúsculas, só a classe.
    expect(headings.map((heading) => heading.textContent)).toEqual(
      COLUMNS.map((name) => `[${name}]`),
    );
    for (const heading of headings) expect(heading).toHaveClass('lowercase');

    const names = (name: string) =>
      within(column(name))
        .getAllByRole('article')
        .map((article) => within(article).getByRole('heading', { level: 3 }).textContent);
    // A ordem dentro da coluna é a da API.
    expect(names('Livres')).toEqual(['>Vega', '>Zeta']);
    expect(names('Reservados')).toEqual(['>Temp']);
    expect(names('Em uso')).toEqual(['>Hydra']);
    expect(names('Bloqueados')).toEqual(['>Homolog']);
    expect(within(column('Livres')).getByText('2 ambientes')).toHaveClass('sr-only');
    expect(within(column('Em uso')).getByText('1 ambiente')).toHaveClass('sr-only');
  });

  it('coluna sem ambientes mostra o cabeçalho, a contagem 0 e "Novo"', async () => {
    await openBoard([BOARD_VEGA]);

    const empty = within(column('Em uso'));
    expect(empty.getByText('0 ambientes')).toBeInTheDocument();
    expect(empty.queryByRole('article')).not.toBeInTheDocument();
    expect(newButton('Em uso')).toHaveTextContent('Novo');
  });

  it('os tokens contam por status', async () => {
    await openBoard([BOARD_HYDRA, BOARD_VEGA, { ...BOARD_VEGA, id: 'e9', name: 'Zeta' }]);

    const group = screen.getByRole('group', { name: 'Destacar coluna por status' });
    const tokens = within(group).getAllByRole('button');
    expect(tokens.map((button) => button.textContent)).toEqual([
      '2 Livre',
      '0 Reservado',
      '1 Em uso',
      '0 Bloqueado',
    ]);
    for (const button of tokens) {
      expect(button).toHaveClass('lowercase');
      expect(button).toHaveAttribute('title', 'Destacar coluna');
      expect(button).toHaveAttribute('aria-pressed', 'false');
    }
  });

  it('o token alterna aria-pressed, grava ?destaque e esmaece as outras colunas', async () => {
    const app = await openBoard();
    const search = () => app.router.state.location.search;
    expect(dimmed()).toEqual([]);

    await app.user.click(token('1 Em uso'));

    expect(token('1 Em uso')).toHaveAttribute('aria-pressed', 'true');
    expect(token('1 Em uso')).toHaveFocus();
    await waitFor(() => expect(search()).toBe('?destaque=uso'));
    expect(dimmed()).toEqual(['Livres', 'Reservados', 'Bloqueados']);
    expect(column('Em uso')).toHaveClass('border-solid');
    // Os links levam o destaque junto.
    const vega = '/p/atlas/ambientes/vega';
    await waitFor(() => expect(card('Vega')).toHaveAttribute('href', `${vega}?destaque=uso`));

    // Um token por vez.
    await app.user.click(token('1 Livre'));
    await waitFor(() => expect(search()).toBe('?destaque=livre'));
    expect(token('1 Em uso')).toHaveAttribute('aria-pressed', 'false');
    expect(dimmed()).toEqual(['Reservados', 'Em uso', 'Bloqueados']);

    await app.user.click(token('1 Livre'));
    await waitFor(() => expect(search()).toBe(''));
    expect(token('1 Livre')).toHaveAttribute('aria-pressed', 'false');
    expect(token('1 Livre')).toHaveFocus();
    expect(dimmed()).toEqual([]);
    await waitFor(() => expect(card('Vega')).toHaveAttribute('href', vega));
  });

  it('?destaque no endereço já abre destacado', async () => {
    await openBoard(BOARD_ENVIRONMENTS, '/p/atlas?destaque=bloqueado');

    expect(token('1 Bloqueado')).toHaveAttribute('aria-pressed', 'true');
    expect(dimmed()).toEqual(['Livres', 'Reservados', 'Em uso']);
  });

  it('valor desconhecido na URL não destaca nada', async () => {
    await openBoard(BOARD_ENVIRONMENTS, '/p/atlas?destaque=tudo');

    expect(screen.queryByRole('button', { pressed: true })).not.toBeInTheDocument();
    expect(dimmed()).toEqual([]);
  });

  // O jsdom não calcula posições: o teste informa onde estariam a caixa e a coluna.
  it.each([
    ['à direita, rola até ela aparecer', { left: 900, right: 1160 }, 960],
    ['à esquerda, rola de volta', { left: -300, right: -40 }, 100],
    ['mais larga que a caixa, alinha o começo', { left: 50, right: 900 }, 450],
    ['à vista, não rola', { left: 100, right: 360 }, 400],
  ])('coluna destacada %s, sem mover o foco', async (_case, position, scrollLeft) => {
    const app = await openBoard();
    const box = column('Bloqueados').parentElement!;
    Object.defineProperty(box, 'scrollLeft', { configurable: true, writable: true, value: 400 });
    vi.spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(function (
      this: Element,
    ) {
      if (this === box) return { left: 0, right: 600 } as DOMRect;
      return position as DOMRect;
    });

    await app.user.click(token('1 Bloqueado'));

    expect(box.scrollLeft).toBe(scrollLeft);
    expect(token('1 Bloqueado')).toHaveFocus();
  });

  it('carregando com role="status", colunas reais e sem ações', async () => {
    const board = boardBackend();
    const release = board.hold();
    openAt();

    await waitFor(() => expect(board.slugs).toHaveLength(1));
    const status = screen.getByRole('status', { busy: true });
    expect(title()).toBeInTheDocument();
    expect(within(status).getByText('Carregando ambientes')).toHaveClass('sr-only');
    expect(within(status).getByText('Carregando ambientes…')).toHaveAttribute(
      'aria-hidden',
      'true',
    );
    expect(screen.getByText('env status --project=atlas')).toBeInTheDocument();
    const columns = screen.getByRole('group', { name: 'Colunas do board' });
    expect(columns).toHaveAttribute('tabindex', '0');
    for (const name of COLUMNS) {
      expect(within(column(name)).getByText('–')).toHaveAttribute('aria-hidden', 'true');
    }
    expect(within(status).queryByRole('button')).not.toBeInTheDocument();
    expect(screen.queryByRole('article')).not.toBeInTheDocument();

    release();
    expect(await screen.findByRole('link', { name: 'Vega' })).toBeInTheDocument();
    expect(screen.queryByText('Carregando ambientes')).not.toBeInTheDocument();
    expect(screen.queryByRole('group', { name: 'Colunas do board' })).not.toBeInTheDocument();
  });

  it('falha sem dados mostra a faixa e "Tentar de novo"', async () => {
    const board = boardBackend();
    board.fail(500, FAILURE);
    const app = openAt();

    const alert = await screen.findByRole('alert');
    expect(alert).toHaveTextContent('Não foi possível carregar o board');
    expect(alert).toHaveTextContent('Confira sua conexão e tente de novo.');
    expect(title()).toBeInTheDocument();
    expect(screen.queryByRole('region', { name: 'Livres' })).not.toBeInTheDocument();
    expect(screen.queryByText('env status --project=atlas')).not.toBeInTheDocument();

    // A nova tentativa que falha mantém o botão, o texto e o foco.
    board.fail(400, FAILURE);
    const retry = screen.getByRole('button', { name: 'Tentar de novo' });
    const calls = board.slugs.length;
    await app.user.click(retry);
    await waitFor(() => expect(board.slugs).toHaveLength(calls + 1));
    await waitFor(() => expect(retry).toHaveAttribute('aria-disabled', 'false'));
    expect(retry).toHaveFocus();
    expect(alert).toHaveTextContent('Não foi possível carregar o board');

    board.set([BOARD_VEGA]);
    const release = board.hold();
    await app.user.click(retry);
    await waitFor(() => expect(retry).toHaveAttribute('aria-disabled', 'true'));
    expect(retry).toHaveFocus();

    release();
    await screen.findByRole('link', { name: 'Vega' });
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    await waitFor(() => expect(title()).toHaveFocus());
  });

  it('falha com dados mostra a faixa e mantém os cards', async () => {
    const app = await openBoard();

    app.board.fail(500, FAILURE);
    await app.user.click(refresh());

    const alert = await screen.findByRole('alert');
    expect(alert).toHaveTextContent('Não foi possível atualizar o board');
    expect(alert).toHaveTextContent(
      'Mostrando os últimos dados carregados. Confira sua conexão e tente de novo.',
    );
    expect(card('Vega')).toBeInTheDocument();
    expect(refresh()).toHaveFocus();
    // A faixa avisa: a linha de situação fica vazia.
    expect(liveLine()).toHaveTextContent(/^$/);

    app.board.set(BOARD_ENVIRONMENTS);
    await app.user.click(screen.getByRole('button', { name: 'Tentar de novo' }));
    await waitFor(() => expect(screen.queryByRole('alert')).not.toBeInTheDocument());
    await waitFor(() => expect(title()).toHaveFocus());
  });

  it('Atualizar busca de novo, mantém o foco e ignora o segundo clique', async () => {
    const app = await openBoard([BOARD_VEGA]);
    expect(refresh()).toHaveAttribute('title', 'Atualizar o board');
    expect(refresh()).toHaveAttribute('aria-disabled', 'false');
    expect(liveLine()).toHaveTextContent(/^$/);

    app.board.set([BOARD_VEGA, BOARD_HYDRA]);
    const release = app.board.hold();
    await app.user.click(refresh());

    await waitFor(() => expect(refresh()).toHaveAttribute('aria-disabled', 'true'));
    expect(refresh()).toBeEnabled();
    expect(refresh().querySelector('svg')).toHaveClass('animate-spin');
    expect(liveLine()).toHaveTextContent('Atualizando o board…');
    await app.user.click(refresh());
    expect(refresh()).toHaveFocus();

    release();
    expect(await screen.findByRole('link', { name: 'Hydra' })).toBeInTheDocument();
    await waitFor(() => expect(refresh()).toHaveAttribute('aria-disabled', 'false'));
    expect(within(liveLine()).getByText('Board atualizado.')).toHaveClass('sr-only');
    expect(refresh().querySelector('svg')).not.toHaveClass('animate-spin');
    expect(refresh()).toHaveFocus();
    expect(app.board.slugs).toHaveLength(2);
  });

  it('a atualização automática desativa o botão sem anunciar nada', async () => {
    const app = await openBoard([BOARD_VEGA]);
    await app.user.click(refresh());
    await within(liveLine()).findByText('Board atualizado.');

    app.board.set([BOARD_VEGA, BOARD_HYDRA]);
    const release = app.board.hold();
    await focusTab();
    await waitFor(() => expect(refresh()).toHaveAttribute('aria-disabled', 'true'));
    expect(liveLine()).not.toHaveTextContent('Atualizando o board…');

    release();
    await screen.findByRole('link', { name: 'Hydra' });
    await waitFor(() => expect(liveLine()).toHaveTextContent(/^$/));
  });

  it('card focado que muda de coluna numa atualização mantém o foco', async () => {
    const app = await openBoard();
    const before = card('Vega');
    act(() => before.focus());

    app.board.set([BOARD_HOMOLOG, BOARD_HYDRA, BOARD_TEMP, { ...BOARD_VEGA, status: 'uso' }]);
    await focusTab();

    await waitFor(() =>
      expect(within(column('Em uso')).getByRole('link', { name: 'Vega' })).toHaveFocus(),
    );
    expect(before).not.toBeInTheDocument();
  });

  it.each([
    ['o ambiente focado some', [BOARD_HYDRA]],
    ['o board vira vazio', []],
  ])('se %s numa atualização, o foco vai ao título', async (_case, environments) => {
    const app = await openBoard([BOARD_HYDRA, BOARD_VEGA]);
    act(() => card('Vega').focus());

    app.board.set(environments);
    await focusTab();

    await waitFor(() =>
      expect(screen.queryByRole('link', { name: 'Vega' })).not.toBeInTheDocument(),
    );
    await waitFor(() => expect(title()).toHaveFocus());
  });

  it('não puxa o foco de quem já saiu dos cards', async () => {
    const app = await openBoard([BOARD_HYDRA, BOARD_VEGA]);
    act(() => card('Vega').focus());
    const outside = screen.getByRole('link', { name: 'Histórico' });
    act(() => outside.focus());

    app.board.set([BOARD_HYDRA]);
    await focusTab();

    await waitFor(() =>
      expect(screen.queryByRole('link', { name: 'Vega' })).not.toBeInTheDocument(),
    );
    expect(outside).toHaveFocus();
  });

  it('vazio leva a Configurações', async () => {
    boardBackend([]);
    const app = openAt();

    expect(
      await screen.findByRole('heading', { level: 2, name: 'Nenhum ambiente ainda' }),
    ).toBeInTheDocument();
    expect(title()).toBeInTheDocument();
    expect(screen.getByText('env list --project=atlas')).toBeInTheDocument();
    expect(screen.getByRole('main')).toHaveTextContent(
      'Cadastre os ambientes de homologação do projeto Atlas nas Configurações. Eles entram no board como livres.',
    );
    expect(screen.queryByText('env status --project=atlas')).not.toBeInTheDocument();
    expect(screen.queryByRole('region', { name: 'Livres' })).not.toBeInTheDocument();

    const link = screen.getByRole('link', { name: 'Criar ambiente' });
    expect(link).toHaveAttribute('href', '/p/atlas/configuracoes');
    await app.user.click(link);

    const settings = await screen.findByRole('heading', { level: 1, name: 'Configurações' });
    await waitFor(() => expect(settings).toHaveFocus());
  });

  it('falha ao atualizar o board vazio mostra a faixa e mantém o vazio', async () => {
    const board = boardBackend([]);
    openAt();
    await screen.findByRole('heading', { level: 2, name: 'Nenhum ambiente ainda' });

    board.fail(500, FAILURE);
    await focusTab();

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Não foi possível atualizar o board',
    );
    expect(screen.getByRole('link', { name: 'Criar ambiente' })).toBeInTheDocument();
  });
});

describe('sem rede', () => {
  // O navegador avisa que caiu a conexão e toda tentativa de falar com a API falha.
  function disconnect() {
    server.use(http.get(BOARD_URL, () => HttpResponse.error()));
    act(() => onlineManager.setOnline(false));
  }
  afterEach(() => {
    act(() => onlineManager.setOnline(true));
  });

  it('com dados, mostra a faixa, mantém os cards e não deixa "Atualizando o board…" preso', async () => {
    const app = await openBoard();
    disconnect();

    await app.user.click(refresh());

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Não foi possível atualizar o board',
    );
    expect(card('Vega')).toBeInTheDocument();
    await waitFor(() => expect(refresh()).toHaveAttribute('aria-disabled', 'false'));
    expect(liveLine()).toHaveTextContent(/^$/);
  });

  it('sem dados, mostra a falha em vez de carregar para sempre', async () => {
    boardBackend();
    const app = openAt('/p/atlas/historico');
    await screen.findByRole('heading', { level: 1, name: 'Histórico' });
    disconnect();

    await app.user.click(screen.getByRole('link', { name: 'Board' }));

    expect(await screen.findByRole('alert')).toHaveTextContent('Não foi possível carregar o board');
    expect(screen.queryByText('Carregando ambientes')).not.toBeInTheDocument();
  });

  it('quando a conexão volta, busca de novo e tira a faixa', async () => {
    const app = await openBoard([BOARD_VEGA]);
    disconnect();
    await app.user.click(refresh());
    await screen.findByRole('alert');

    boardBackend([BOARD_VEGA, BOARD_HYDRA]);
    act(() => onlineManager.setOnline(true));

    expect(await screen.findByRole('link', { name: 'Hydra' })).toBeInTheDocument();
    await waitFor(() => expect(screen.queryByRole('alert')).not.toBeInTheDocument());
  });
});

describe('"+ Novo" no board', () => {
  async function openWithSettings(environments = [BOARD_HYDRA]) {
    const settings = settingsBackend();
    const app = await openBoard(environments);
    return { ...app, settings };
  }

  type App = Awaited<ReturnType<typeof openWithSettings>>;

  async function openModal(app: App, columnName: string) {
    await app.user.click(newButton(columnName));
    const dialog = within(await screen.findByRole('dialog', { name: 'Novo ambiente' }));
    return {
      name: dialog.getByRole('textbox', { name: 'Nome do ambiente' }),
      submit: dialog.getByRole('button', { name: 'Criar ambiente' }),
    };
  }

  it('há um em cada coluna, e todos abrem o mesmo modal', async () => {
    const app = await openWithSettings();

    for (const name of COLUMNS) {
      const modal = await openModal(app, name);
      expect(modal.name).toHaveFocus();
      await app.user.keyboard('{Escape}');
      await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
      expect(newButton(name)).toHaveFocus();
    }
  });

  it('o ambiente criado aparece no board, com o foco de volta no botão', async () => {
    const app = await openWithSettings();
    const modal = await openModal(app, 'Em uso');
    await app.user.type(modal.name, 'Vega');
    // O que a API do board passa a responder depois da criação: o ambiente nasce livre.
    app.board.set([BOARD_HYDRA, BOARD_VEGA]);

    await app.user.click(modal.submit);

    expect(await within(column('Livres')).findByRole('link', { name: 'Vega' })).toBeInTheDocument();
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(newButton('Em uso')).toHaveFocus();
    expect(app.settings.writes).toMatchObject([{ method: 'POST', body: { name: 'Vega' } }]);
  });

  it('se o botão que abriu sumiu, o foco vai ao título', async () => {
    const app = await openWithSettings();
    await openModal(app, 'Livres');

    app.board.set([]);
    await focusTab();
    await screen.findByText('Nenhum ambiente ainda');
    expect(screen.getByRole('dialog', { name: 'Novo ambiente' })).toBeInTheDocument();
    await app.user.keyboard('{Escape}');

    await waitFor(() => expect(title()).toHaveFocus());
  });

  it('projeto arquivado durante a criação leva a "Projeto não encontrado"', async () => {
    const app = await openWithSettings();
    const modal = await openModal(app, 'Livres');
    await app.user.type(modal.name, 'Vega');
    const gone = { code: 'NOT_FOUND', message: 'Projeto não encontrado.' };
    server.use(http.post(ENVIRONMENTS_URL, () => HttpResponse.json(gone, { status: 404 })));
    app.projects.set([]);
    app.board.fail(404, gone);

    await app.user.click(modal.submit);

    expect(
      await screen.findByRole('heading', { level: 1, name: 'Projeto não encontrado' }),
    ).toBeInTheDocument();
  });
});
