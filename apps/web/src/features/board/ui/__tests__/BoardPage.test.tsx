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
} from '../../../../test/board';
import { membersBackend } from '../../../../test/members';
import { ATLAS, HYDRA, projectsBackend } from '../../../../test/projects';
import { MEMBER, meAnswers, renderApp } from '../../../../test/renderApp';
import { server } from '../../../../test/server';
import { seedSession } from '../../../../test/session';
import { ENVIRONMENTS_URL, settingsBackend } from '../../../../test/settings';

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
/** A linha que anuncia o ambiente criado: a única `role="status"` só para leitor de tela. */
function announceLine() {
  const main = screen.getByRole('main', { hidden: true });
  const lines = within(main)
    .getAllByRole('status', { hidden: true })
    .filter((line) => line.classList.contains('sr-only'));
  expect(lines).toHaveLength(1);
  return lines[0]!;
}
/** Segura a criação de ambiente até o teste liberar. Depois, a API de mentira responde. */
function holdCreation() {
  let release = () => {};
  const gate = new Promise<void>((resolve) => (release = resolve));
  const calls = { count: 0 };
  server.use(
    // Sem devolver resposta, o pedido segue para o próximo tratador: o da API de mentira.
    http.post(ENVIRONMENTS_URL, async () => {
      calls.count += 1;
      await gate;
    }),
  );
  return { calls, release: () => release() };
}
const dimmed = () => COLUMNS.filter((name) => column(name).classList.contains('opacity-88'));
/** O evento que o navegador dispara ao voltar para a aba. */
const focusTab = () => act(() => void window.dispatchEvent(new Event('visibilitychange')));

function openAt(path = '/p/atlas', list = [ATLAS]) {
  seedSession();
  meAnswers(MEMBER);
  const projects = projectsBackend(list);
  return { ...renderApp(path), projects };
}

async function openBoard(environments = BOARD_ENVIRONMENTS, path = '/p/atlas') {
  const board = boardBackend(environments);
  const app = openAt(path);
  // O carregando já tem as colunas: o botão atualizar só aparece com os dados.
  await screen.findByRole('button', { name: 'Atualizar o board' });
  return { ...app, board };
}

const LIMIT_MESSAGE = 'Um projeto pode ter no máximo 50 ambientes.';

/** `count` ambientes livres, com ids, endereços e nomes diferentes. */
const manyEnvironments = (count: number) =>
  Array.from({ length: count }, (_, index) => ({
    ...BOARD_VEGA,
    id: `m${index}`,
    slug: `env-${index}`,
    name: `Env ${index}`,
  }));

// Com 50 cards na tela, procurar por papel e nome é lento: estas consultas vão direto ao
// elemento, e também o acham quando um diálogo esconde a página do leitor de tela.
// No limite o nome muda; o fim, com a coluna, é o mesmo.
const limitedButton = (name: string) => screen.getByLabelText(new RegExp(`\\(coluna ${name}\\)$`));
// A linha da frase é o irmão anterior da caixa das colunas.
const limitLine = () =>
  document.querySelector('section[data-status="livre"]')!.parentElement!.previousElementSibling!;

describe('BoardPage', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('link de uma ação que não vale limpa o ?acao, também na segunda vez', async () => {
    boardBackend(BOARD_ENVIRONMENTS);
    const app = openAt('/p/atlas/ambientes/temp?acao=reservar');
    await screen.findByRole('dialog', { name: 'Ambiente Temp' });
    await waitFor(() => expect(app.router.state.location.search).toBe(''));

    await act(() => app.router.navigate('/p/atlas/ambientes/temp?acao=reservar'));

    await waitFor(() => expect(app.router.state.location.search).toBe(''));
    expect(screen.queryByRole('dialog', { name: 'Reservar Temp' })).toBeNull();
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

  it('depois de trocar o uso pelo status, o card muda de coluna e o foco fica no status', async () => {
    const app = await openBoard();
    membersBackend();
    await app.user.click(card('Vega'));
    await app.user.click(await screen.findByRole('button', { name: 'Adicionar Dev' }));
    // Livre para em uso exige Dev (história 21).
    await app.user.keyboard('Maria{Enter}');
    const status = screen.getByRole('button', { name: /^Editar uso:/ });
    await app.user.click(status);
    await app.user.click(screen.getByRole('menuitemradio', { name: 'Em uso' }));
    await waitFor(() => expect(status).toHaveAccessibleName('Editar uso: Em uso'));
    expect(status).toHaveFocus();
    // O card já está na coluna nova, atrás do modal.
    expect(
      within(screen.getByRole('region', { name: 'Em uso', hidden: true })).getByRole('link', {
        name: 'Vega',
        hidden: true,
      }),
    ).toBeInTheDocument();

    await app.user.keyboard('{Escape}');

    await waitFor(() =>
      expect(within(column('Em uso')).getByRole('link', { name: 'Vega' })).toHaveFocus(),
    );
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

  it('vazio leva à subpágina Ambientes das Configurações', async () => {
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
    expect(link).toHaveAttribute('href', '/p/atlas/configuracoes/ambientes');
    await app.user.click(link);

    const settings = await screen.findByRole('heading', { level: 1, name: 'Ambientes' });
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
    // O ambiente nasce livre, qualquer que seja a coluna do botão.
    expect(announceLine().textContent).toBe('Vega criado em Livres.');
    // O nome fica como foi gravado; as minúsculas são só estilo.
    expect(within(announceLine()).getByText('Vega')).toHaveClass('lowercase');
  });

  it.each(['carregando', 'falha sem dados', 'vazio', 'com colunas'])(
    'a linha do anúncio existe vazia %s',
    async (state) => {
      const board = boardBackend(state === 'vazio' ? [] : BOARD_ENVIRONMENTS);
      if (state === 'carregando') board.hold();
      if (state === 'falha sem dados') board.fail(500, FAILURE);
      openAt();

      if (state === 'carregando') await screen.findByText('Carregando ambientes');
      if (state === 'falha sem dados') await screen.findByRole('alert');
      if (state === 'vazio') await screen.findByText('Nenhum ambiente ainda');
      if (state === 'com colunas') await screen.findByRole('link', { name: 'Vega' });

      expect(announceLine()).toBeEmptyDOMElement();
    },
  );

  /** Preenche o nome e envia, esperando o modal fechar. */
  async function create(app: App, columnName: string, typed: string) {
    const modal = await openModal(app, columnName);
    await app.user.type(modal.name, typed);
    await app.user.click(modal.submit);
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
  }

  it('o anúncio usa o nome como a API o devolveu', async () => {
    const app = await openWithSettings();

    await create(app, 'Livres', '  Lyra QA ');

    expect(announceLine().textContent).toBe('Lyra QA criado em Livres.');
  });

  it('abrir "Novo" de novo limpa o anúncio', async () => {
    const app = await openWithSettings();
    await create(app, 'Livres', 'Lyra');
    expect(announceLine().textContent).toBe('Lyra criado em Livres.');

    await openModal(app, 'Reservados');

    expect(announceLine()).toBeEmptyDOMElement();
  });

  it('fechar durante o envio ainda anuncia o ambiente criado', async () => {
    const app = await openWithSettings();
    const creation = holdCreation();
    const modal = await openModal(app, 'Livres');
    await app.user.type(modal.name, 'Lyra');
    await app.user.click(modal.submit);
    await waitFor(() => expect(creation.calls.count).toBe(1));
    await app.user.keyboard('{Escape}');
    await waitFor(() => expect(newButton('Livres')).toHaveFocus());
    expect(announceLine()).toBeEmptyDOMElement();

    creation.release();

    await waitFor(() => expect(announceLine().textContent).toBe('Lyra criado em Livres.'));
    expect(newButton('Livres')).toHaveFocus();
  });

  it('a recusa do limite aparece no modal e nada é anunciado', async () => {
    // O board da tela está desatualizado: mostra menos de 50.
    const app = await openWithSettings();
    server.use(
      http.post(ENVIRONMENTS_URL, () =>
        HttpResponse.json({ code: 'VALIDATION', message: LIMIT_MESSAGE }, { status: 400 }),
      ),
    );
    const modal = await openModal(app, 'Livres');
    await app.user.type(modal.name, 'Lyra');

    await app.user.click(modal.submit);

    const banner = await within(screen.getByRole('dialog')).findByRole('alert');
    expect(banner).toHaveTextContent(LIMIT_MESSAGE);
    expect(announceLine()).toBeEmptyDOMElement();
    for (const name of COLUMNS) {
      expect(limitedButton(name)).not.toHaveAttribute('aria-disabled');
    }
  });

  it('criar o 50º anuncia, trava os "Novo" e mantém o foco', async () => {
    const app = await openWithSettings(manyEnvironments(49));
    await app.user.click(limitedButton('Em uso'));
    const dialog = within(await screen.findByRole('dialog', { name: 'Novo ambiente' }));
    await app.user.type(dialog.getByRole('textbox', { name: 'Nome do ambiente' }), 'Lyra');
    app.board.set(manyEnvironments(50));
    const release = app.board.hold();

    await app.user.click(dialog.getByRole('button', { name: 'Criar ambiente' }));

    await waitFor(() => expect(announceLine().textContent).toBe('Lyra criado em Livres.'));
    // O board novo ainda não chegou.
    expect(limitLine()).toBeEmptyDOMElement();
    const button = limitedButton('Em uso');
    await waitFor(() => expect(button).toHaveFocus());

    release();

    await waitFor(() => expect(limitLine()).toHaveTextContent(LIMIT_MESSAGE));
    expect(limitedButton('Em uso')).toBe(button);
    expect(button).toHaveAttribute('aria-disabled', 'true');
    expect(button).toHaveFocus();
    await app.user.click(button);
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(announceLine().textContent).toBe('Lyra criado em Livres.');
  });

  it('trocar de projeto não leva o anúncio, nem o de uma resposta atrasada', async () => {
    settingsBackend();
    boardBackend([BOARD_HYDRA]);
    const app = openAt('/p/atlas', [ATLAS, HYDRA]);
    await screen.findByRole('button', { name: 'Atualizar o board' });
    const goTo = async (slug: string) => {
      await act(() => app.router.navigate(`/p/${slug}`));
      await screen.findByText(`env status --project=${slug}`);
    };
    const submitNew = async (typed: string) => {
      await app.user.click(newButton('Livres'));
      const dialog = within(await screen.findByRole('dialog', { name: 'Novo ambiente' }));
      await app.user.type(dialog.getByRole('textbox', { name: 'Nome do ambiente' }), typed);
      await app.user.click(dialog.getByRole('button', { name: 'Criar ambiente' }));
    };

    await submitNew('Lyra');
    await waitFor(() => expect(announceLine().textContent).toBe('Lyra criado em Livres.'));
    await goTo('hydra');
    expect(announceLine()).toBeEmptyDOMElement();

    await goTo('atlas');
    expect(announceLine()).toBeEmptyDOMElement();
    const creation = holdCreation();
    await submitNew('Vega');
    await waitFor(() => expect(creation.calls.count).toBe(1));
    await app.user.keyboard('{Escape}');
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    await goTo('hydra');
    creation.release();
    await waitFor(() => expect(app.client.isMutating()).toBe(0));

    expect(announceLine()).toBeEmptyDOMElement();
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

describe('limite de ambientes no board', () => {
  async function openWith(count: number) {
    const settings = settingsBackend();
    const app = await openBoard(manyEnvironments(count));
    return { ...app, settings };
  }

  it.each([50, 51])(
    'com %s ambientes, os quatro "Novo" ficam desativados e descritos pela frase',
    async (count) => {
      await openWith(count);

      for (const name of COLUMNS) {
        const button = limitedButton(name);
        expect(button).toHaveAttribute('aria-disabled', 'true');
        expect(button).toBeEnabled();
        // O nome começa pelo texto que se vê (quem comanda por voz fala o que lê).
        expect(button).toHaveAccessibleName(`Novo · limite de 50 ambientes (coluna ${name})`);
        expect(button.textContent).toBe('Novo · limite de 50');
        expect(button).toHaveAccessibleDescription(LIMIT_MESSAGE);
      }
    },
  );

  it('no limite, a frase aparece uma vez, numa linha role="status" fora das colunas', async () => {
    await openWith(50);

    const message = screen.getByText(LIMIT_MESSAGE);
    expect(screen.getAllByText(LIMIT_MESSAGE)).toHaveLength(1);
    expect(limitLine()).toHaveAttribute('role', 'status');
    expect(limitLine()).toContainElement(message);
    expect(message.closest('section')).toBeNull();
  });

  it('"Novo" desativado ignora clique, Enter e Espaço', async () => {
    const app = await openWith(50);
    const button = limitedButton('Em uso');

    await app.user.click(button);
    await app.user.keyboard('{Enter}');
    await app.user.keyboard(' ');

    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(button).toHaveFocus();
  });

  it('com 49, os "Novo" ficam ativos e a linha do limite existe vazia', async () => {
    const app = await openWith(49);

    for (const name of COLUMNS) {
      const button = limitedButton(name);
      expect(button).not.toHaveAttribute('aria-disabled');
      expect(button).not.toHaveAttribute('aria-describedby');
      expect(button.textContent).toBe('Novo');
      expect(button).toHaveAccessibleName(`Novo ambiente (coluna ${name})`);
    }
    expect(limitLine()).toHaveAttribute('role', 'status');
    expect(limitLine()).toBeEmptyDOMElement();
    await app.user.click(limitedButton('Livres'));
    expect(await screen.findByRole('dialog', { name: 'Novo ambiente' })).toBeInTheDocument();
  });

  it('limite que chega com o modal aberto mantém o digitado; a recusa vai à faixa', async () => {
    const app = await openWith(49);
    await app.user.click(limitedButton('Reservados'));
    const dialog = within(await screen.findByRole('dialog', { name: 'Novo ambiente' }));
    const name = dialog.getByRole('textbox', { name: 'Nome do ambiente' });
    await app.user.type(name, 'Lyra');
    const submit = dialog.getByRole('button', { name: 'Criar ambiente' });

    app.board.set(manyEnvironments(50));
    await focusTab();
    await waitFor(() =>
      expect(limitedButton('Reservados')).toHaveAttribute('aria-disabled', 'true'),
    );
    expect(name).toHaveValue('Lyra');
    expect(submit).toBeEnabled();

    server.use(
      http.post(ENVIRONMENTS_URL, () =>
        HttpResponse.json({ code: 'VALIDATION', message: LIMIT_MESSAGE }, { status: 400 }),
      ),
    );
    await app.user.click(submit);

    const banner = await dialog.findByRole('alert');
    expect(banner).toHaveTextContent('Não foi possível criar o ambiente');
    expect(banner).toHaveTextContent(LIMIT_MESSAGE);
    expect(name).toHaveValue('Lyra');

    await app.user.keyboard('{Escape}');

    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    await waitFor(() => expect(limitedButton('Reservados')).toHaveFocus());
    expect(limitedButton('Reservados')).toHaveAttribute('aria-disabled', 'true');
  });

  it('voltar a 49 libera os "Novo" sem mover o foco', async () => {
    const app = await openWith(50);
    const button = limitedButton('Bloqueados');
    act(() => button.focus());

    app.board.set(manyEnvironments(49));
    await focusTab();

    await waitFor(() => expect(button).not.toHaveAttribute('aria-disabled'));
    expect(limitedButton('Bloqueados')).toBe(button);
    expect(button).toHaveFocus();
    expect(limitLine()).toBeEmptyDOMElement();
  });
});

describe('"Atualizar o board" confere as leituras', () => {
  const banner = () => screen.queryByRole('alert');

  async function refreshWith(
    outcome: Parameters<ReturnType<typeof boardBackend>['answerRefresh']>[0],
  ) {
    const app = await openBoard([BOARD_VEGA]);
    app.board.answerRefresh(outcome);
    await app.user.click(refresh());
    await waitFor(() => expect(refresh()).toHaveAttribute('aria-disabled', 'false'));
    return app;
  }

  it('admin: pede a conferência e depois recarrega o board', async () => {
    const app = await openBoard([BOARD_VEGA]);
    app.board.set([BOARD_VEGA, BOARD_HYDRA]);
    const release = app.board.holdRefresh();

    await app.user.click(refresh());

    expect(liveLine()).toHaveTextContent('Atualizando o board…');
    expect(refresh()).toHaveAttribute('aria-disabled', 'true');
    // O board só é buscado de novo depois de a conferência terminar.
    expect(app.board.slugs).toHaveLength(1);
    release();
    expect(await screen.findByRole('link', { name: 'Hydra' })).toBeInTheDocument();
    expect(app.board.refreshes).toEqual(['atlas']);
    expect(within(liveLine()).getByText('Board atualizado.')).toHaveClass('sr-only');
    expect(banner()).not.toBeInTheDocument();
    expect(refresh()).toHaveFocus();
  });

  it.each([
    [['hom-01'], 'hom-01 liberado.'],
    [['hom-01', 'hom-02'], 'hom-01 e hom-02 liberados.'],
    [['hom-01', 'hom-02', 'hom-03'], 'hom-01, hom-02 e hom-03 liberados.'],
  ])('diz o que liberou: %j', async (released, text) => {
    await refreshWith({ released, failed: [] });

    await waitFor(() => expect(liveLine()).toHaveTextContent(text));
    expect(within(liveLine()).queryByText('Board atualizado.')).not.toBeInTheDocument();
  });

  it('a mensagem de liberado fica depois de uma atualização automática, até o próximo clique', async () => {
    const app = await refreshWith({ released: ['hom-01'], failed: [] });
    await waitFor(() => expect(liveLine()).toHaveTextContent('hom-01 liberado.'));

    app.board.set([BOARD_VEGA, BOARD_HYDRA]);
    await focusTab();
    expect(await screen.findByRole('link', { name: 'Hydra' })).toBeInTheDocument();
    expect(liveLine()).toHaveTextContent('hom-01 liberado.');

    app.board.answerRefresh({ released: [], failed: [] });
    await app.user.click(refresh());
    await within(liveLine()).findByText('Board atualizado.');
    expect(liveLine()).not.toHaveTextContent('hom-01');
  });

  it.each([
    [['merge'], 'os PRs mesclados'],
    [['deploys', 'tickets'], 'os deploys e os tickets'],
    [['merge', 'deploys', 'tickets'], 'os PRs mesclados, os deploys e os tickets'],
  ] as const)('avisa o que não foi conferido: %j', async (failed, list) => {
    await refreshWith({ released: [], failed: [...failed] });

    const alert = await screen.findByRole('alert');
    expect(alert).toHaveTextContent('Nem tudo foi conferido');
    expect(alert).toHaveTextContent(
      `Não foi possível conferir ${list}. Na dúvida, nada é liberado. Tente de novo em instantes.`,
    );
  });

  it('o pedido que falha avisa, e o board é recarregado assim mesmo', async () => {
    const app = await refreshWith(500);

    const alert = await screen.findByRole('alert');
    expect(alert).toHaveTextContent('Não foi possível conferir as leituras');
    expect(alert).toHaveTextContent('Erro interno.');
    expect(liveLine()).toHaveTextContent(/^$/);
    expect(app.board.slugs).toHaveLength(2);
  });

  it('clique duplo envia um pedido só', async () => {
    const app = await openBoard([BOARD_VEGA]);
    const release = app.board.holdRefresh();

    await app.user.dblClick(refresh());

    release();
    await within(liveLine()).findByText('Board atualizado.');
    expect(app.board.refreshes).toHaveLength(1);
  });

  it('membro só recarrega o board', async () => {
    const board = boardBackend([BOARD_VEGA]);
    const app = openAt();
    meAnswers({ ...MEMBER, role: 'member' });
    await screen.findByRole('button', { name: 'Atualizar o board' });

    await app.user.click(refresh());

    await within(liveLine()).findByText('Board atualizado.');
    expect(board.refreshes).toEqual([]);
    expect(board.slugs).toHaveLength(2);
  });
});
