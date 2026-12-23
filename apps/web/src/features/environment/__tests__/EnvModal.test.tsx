// O modal do ambiente pelo app inteiro: abre pelo card ou pelo endereço, mostra o ambiente e devolve a
// pessoa ao board.
import type { EnvironmentView } from '@env/shared';
import { focusManager, onlineManager } from '@tanstack/react-query';
import { act, screen, waitFor, within } from '@testing-library/react';
import { http, HttpResponse } from 'msw';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { dataHora } from '../../../lib/tempo';
import {
  BOARD_ENVIRONMENTS,
  BOARD_HOMOLOG,
  BOARD_HYDRA,
  BOARD_TEMP,
  BOARD_URL,
  BOARD_VEGA,
  boardBackend,
  boardServices,
  GENERATED_AT,
} from '../../../test/board';
import { membersBackend } from '../../../test/members';
import { ATLAS, projectsBackend } from '../../../test/projects';
import { MEMBER, meAnswers, renderApp } from '../../../test/renderApp';
import { setReducedMotion } from '../../../test/matchMedia';
import { server } from '../../../test/server';
import { seedSession } from '../../../test/session';
import { settingsBackend } from '../../../test/settings';
import { FROM_CARD } from '../../board/EnvCard';

const FAILURE = { code: 'INTERNAL', message: 'Erro interno.' };

const title = () => screen.getByRole('heading', { level: 1, name: 'Board', hidden: true });
const card = (name: string) => screen.getByRole('link', { name });
const column = (name: string) => screen.getByRole('region', { name });
const modal = (name: string) => screen.findByRole('dialog', { name: `Ambiente ${name}` });
const noModal = () => waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
const closeButton = () => screen.getByRole('button', { name: 'Fechar' });
/** O evento que o navegador dispara ao voltar para a aba. */
const focusTab = () => act(() => void window.dispatchEvent(new Event('visibilitychange')));
/** A data como a tela a escreve, no fuso da máquina. */
const when = (iso: string) => dataHora(new Date(iso), new Date(GENERATED_AT));

function openAt(path: string) {
  seedSession();
  meAnswers(MEMBER);
  const projects = projectsBackend([ATLAS]);
  const app = renderApp(path);
  const address = () => app.router.state.location.pathname + app.router.state.location.search;
  return { ...app, projects, address };
}

async function openBoard(environments = BOARD_ENVIRONMENTS, path = '/p/atlas') {
  const board = boardBackend(environments);
  const app = openAt(path);
  await screen.findByRole('button', { name: 'Atualizar o board' });
  return { ...app, board };
}

/** Abre o ambiente pelo endereço e devolve o que há no modal. */
async function openDirect(environment: EnvironmentView) {
  const board = boardBackend([environment]);
  const app = openAt(`/p/atlas/ambientes/${environment.slug}`);
  const dialog = await modal(environment.name);
  const panel = within(dialog);
  const section = (name: string) => within(panel.getByRole('region', { name }));
  /** O `dd` do rótulo, em "Ligado a"; `null` se a linha não existe. */
  const linked = (label: string) =>
    (section('Ligado a').queryByText(`${label}:`)?.nextElementSibling ?? null) as HTMLElement;
  const labels = () =>
    section('Ligado a')
      .getAllByRole('term')
      .map((term) => term.textContent);
  /** O `dd` do rótulo, em "Detalhes"; `null` se a linha não existe. */
  const detail = (label: string) =>
    (section('Detalhes').queryByText(label, { selector: 'dt' })?.nextElementSibling ??
      null) as HTMLElement;
  const detailLabels = () =>
    section('Detalhes')
      .getAllByRole('term')
      .map((term) => term.textContent);
  return { ...app, board, dialog, panel, section, linked, labels, detail, detailLabels };
}

beforeEach(() => {
  // Só o relógio é de mentira: "agora" é a hora da resposta fictícia da API.
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date(GENERATED_AT));
});
afterEach(() => {
  vi.useRealTimers();
  // Valem para o processo inteiro: voltam ao que o navegador disser.
  act(() => {
    onlineManager.setOnline(true);
    focusManager.setFocused(undefined);
  });
});

describe('abrir e fechar o modal', () => {
  it('link direto abre o modal, com o board montado atrás e o foco em "Fechar"', async () => {
    const app = await openDirect(BOARD_VEGA);

    expect(app.dialog).toHaveAttribute('data-status', 'livre');
    await waitFor(() => expect(closeButton()).toHaveFocus());
    expect(title()).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Vega', hidden: true })).toBeInTheDocument();
    // O board e o modal dividem a mesma consulta.
    expect(app.board.slugs).toHaveLength(1);
  });

  it.each([
    ['o X', async (app: App) => app.user.click(closeButton())],
    ['Esc', async (app: App) => app.user.keyboard('{Escape}')],
    ['o scrim', async (app: App) => app.user.click(document.querySelector('[data-scrim]')!)],
  ])('o card abre, e %s fecha', async (_case, close) => {
    const app = await openBoard();

    await app.user.click(card('Hydra'));

    await modal('Hydra');
    expect(app.address()).toBe('/p/atlas/ambientes/hydra');
    await close(app);
    await noModal();
    expect(app.address()).toBe('/p/atlas');
    await waitFor(() => expect(card('Hydra')).toHaveFocus());
  });

  type App = Awaited<ReturnType<typeof openBoard>>;

  it('aberto pelo card, fechar é voltar: o histórico não ganha entradas', async () => {
    boardBackend();
    const app = openAt('/p/atlas/historico');
    await screen.findByRole('heading', { level: 1, name: 'Histórico' });
    await act(() => app.router.navigate('/p/atlas'));
    await app.user.click(await screen.findByRole('link', { name: 'Vega' }));
    await modal('Vega');

    await app.user.keyboard('{Escape}');
    await noModal();
    await act(() => app.router.navigate(-1));

    expect(app.address()).toBe('/p/atlas/historico');
  });

  it('aberto por link direto, fechar troca o endereço sem sair do app', async () => {
    boardBackend([BOARD_VEGA]);
    const app = openAt('/p/atlas/historico');
    await screen.findByRole('heading', { level: 1, name: 'Histórico' });
    await act(() => app.router.navigate('/p/atlas/ambientes/vega'));
    await modal('Vega');

    await app.user.keyboard('{Escape}');
    await noModal();
    expect(app.address()).toBe('/p/atlas');
    // A entrada do ambiente foi substituída: voltar leva à página anterior.
    await act(() => app.router.navigate(-1));
    expect(app.address()).toBe('/p/atlas/historico');
  });

  it('dois Esc seguidos fecham uma vez só', async () => {
    boardBackend();
    const app = openAt('/p/atlas/historico');
    await screen.findByRole('heading', { level: 1, name: 'Histórico' });
    await act(() => app.router.navigate('/p/atlas'));
    await app.user.click(await screen.findByRole('link', { name: 'Vega' }));
    const dialog = await modal('Vega');
    const navigate = vi.spyOn(app.router, 'navigate');

    act(() => {
      for (let i = 0; i < 2; i += 1) {
        dialog.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
      }
    });
    await noModal();

    expect(navigate).toHaveBeenCalledTimes(1);
    expect(app.address()).toBe('/p/atlas');
  });

  it('duas ativações antes de o modal aparecer abrem uma vez só', async () => {
    const app = await openBoard(BOARD_ENVIRONMENTS, '/p/atlas?destaque=livre');
    const link = card('Vega');
    const navigate = vi.spyOn(app.router, 'navigate');

    // Clique duplo, ou Enter duas vezes, com a tela ainda por redesenhar.
    await act(async () => {
      link.click();
      await Promise.resolve();
      link.click();
    });
    await modal('Vega');
    expect(navigate).toHaveBeenCalledTimes(1);

    await app.user.keyboard('{Escape}');

    await noModal();
    expect(app.address()).toBe('/p/atlas?destaque=livre');
    await waitFor(() => expect(card('Vega')).toHaveFocus());
  });

  it('com o ambiente repetido no histórico, o Esc seguinte continua fechando', async () => {
    const app = await openBoard();
    for (let i = 0; i < 2; i += 1) {
      await act(() => app.router.navigate('/p/atlas/ambientes/vega', { state: FROM_CARD }));
    }
    await modal('Vega');

    // Volta à entrada igual: o modal segue aberto, e precisa continuar atendendo.
    await app.user.keyboard('{Escape}');
    await modal('Vega');
    await app.user.keyboard('{Escape}');

    await noModal();
    expect(app.address()).toBe('/p/atlas');
  });

  it('voltar do navegador fecha, e o foco volta ao card', async () => {
    const app = await openBoard();
    await app.user.click(card('Vega'));
    await modal('Vega');

    await act(() => app.router.navigate(-1));

    await noModal();
    await waitFor(() => expect(card('Vega')).toHaveFocus());
  });

  it('fechar mantém o destaque', async () => {
    const app = await openBoard(BOARD_ENVIRONMENTS, '/p/atlas?destaque=livre');
    await app.user.click(card('Vega'));
    await modal('Vega');
    expect(app.address()).toBe('/p/atlas/ambientes/vega?destaque=livre');

    await app.user.keyboard('{Escape}');

    await noModal();
    expect(app.address()).toBe('/p/atlas?destaque=livre');
    expect(screen.getByRole('button', { name: '1 Livre' })).toHaveAttribute('aria-pressed', 'true');
  });

  it('link direto com destaque, fechar, mantém o destaque', async () => {
    boardBackend();
    const app = openAt('/p/atlas/ambientes/vega?destaque=livre');
    await modal('Vega');

    await app.user.keyboard('{Escape}');

    await noModal();
    expect(app.address()).toBe('/p/atlas?destaque=livre');
  });

  it('fechar devolve o foco ao card que mudou de coluna com o modal aberto', async () => {
    const app = await openBoard();
    await app.user.click(card('Vega'));
    await modal('Vega');

    app.board.set([BOARD_HOMOLOG, BOARD_HYDRA, BOARD_TEMP, { ...BOARD_VEGA, status: 'uso' }]);
    await focusTab();
    await waitFor(() => expect(screen.getByRole('dialog')).toHaveAttribute('data-status', 'uso'));
    await app.user.keyboard('{Escape}');

    await noModal();
    await waitFor(() =>
      expect(within(column('Em uso')).getByRole('link', { name: 'Vega' })).toHaveFocus(),
    );
  });

  it('link direto, fechar, foco no card', async () => {
    const app = await openDirect(BOARD_VEGA);

    await app.user.click(closeButton());

    await noModal();
    await waitFor(() => expect(card('Vega')).toHaveFocus());
  });

  it('enquanto o board carrega, o modal não abre', async () => {
    const board = boardBackend([BOARD_VEGA]);
    const release = board.hold();
    openAt('/p/atlas/ambientes/vega');

    await waitFor(() => expect(board.slugs).toHaveLength(1));
    expect(screen.getByText('Carregando ambientes')).toBeInTheDocument();
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();

    release();
    expect(await modal('Vega')).toBeInTheDocument();
  });

  it('se o board falha, vale a falha dele; a nova tentativa abre o modal', async () => {
    const board = boardBackend([BOARD_VEGA]);
    board.fail(500, FAILURE);
    const app = openAt('/p/atlas/ambientes/vega');

    expect(await screen.findByRole('alert')).toHaveTextContent('Não foi possível carregar o board');
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(app.address()).toBe('/p/atlas/ambientes/vega');

    board.set([BOARD_VEGA]);
    await app.user.click(screen.getByRole('button', { name: 'Tentar de novo' }));

    await modal('Vega');
    await app.user.keyboard('{Escape}');
    await noModal();
    await waitFor(() => expect(card('Vega')).toHaveFocus());
  });
});

// O endereço já mudou e o modal ainda está na tela, indo embora.
describe('durante a saída', () => {
  /** Histórico: Histórico, board, ambiente. Há para onde voltar demais. */
  async function openVega() {
    boardBackend();
    const app = openAt('/p/atlas/historico');
    await screen.findByRole('heading', { level: 1, name: 'Histórico' });
    await act(() => app.router.navigate('/p/atlas'));
    await app.user.click(await screen.findByRole('link', { name: 'Vega' }));
    return { ...app, dialog: await modal('Vega') };
  }

  const escape = (target: Element) =>
    act(() => {
      target.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    });

  it('um segundo Esc não volta outra página', async () => {
    const app = await openVega();
    const navigate = vi.spyOn(app.router, 'navigate');

    escape(app.dialog);
    await waitFor(() => expect(app.address()).toBe('/p/atlas'));
    expect(app.dialog).toBeInTheDocument();
    escape(app.dialog);

    await noModal();
    expect(navigate).toHaveBeenCalledTimes(1);
    expect(app.address()).toBe('/p/atlas');
  });

  it('avançar de novo deixa um modal só, aberto e respondendo', async () => {
    const app = await openVega();

    await act(() => app.router.navigate(-1));
    expect(app.dialog).toBeInTheDocument();
    // O navegador tira o foco do que está `inert`; o jsdom não faz isso sozinho.
    act(() => (document.activeElement as HTMLElement).blur());
    await act(() => app.router.navigate(1));

    expect(screen.getAllByRole('dialog')).toHaveLength(1);
    await waitFor(() => expect(screen.getByRole('dialog')).toHaveStyle({ opacity: '1' }));
    expect(closeButton()).toHaveFocus();
    await app.user.keyboard('{Escape}');
    await noModal();
    expect(app.address()).toBe('/p/atlas');
  });

  it('passar direto a outro ambiente troca o modal sem repetir a entrada', async () => {
    const app = await openVega();
    await waitFor(() => expect(app.dialog).toHaveStyle({ opacity: '1' }));

    await act(() => app.router.navigate('/p/atlas/ambientes/hydra'));

    expect(screen.getAllByRole('dialog')).toHaveLength(1);
    const hydra = screen.getByRole('dialog', { name: 'Ambiente Hydra' });
    expect(hydra.style.opacity).toBe('1');

    // Só a entrada é pulada: ao fechar, sai animado como os outros.
    await app.user.keyboard('{Escape}');
    expect(hydra).toBeInTheDocument();
    await noModal();
  });

  it('voltar com "Descartar alterações?" aberto tira o aviso na hora', async () => {
    const app = await openVega();
    await app.user.click(within(app.dialog).getByRole('button', { name: 'Editar' }));
    await app.user.type(screen.getByRole('textbox', { name: 'Título' }), 'x');
    await app.user.keyboard('{Escape}');
    await screen.findByRole('alertdialog');

    await act(() => app.router.navigate(-1));

    expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument();
    await noModal();
  });

  it('voltar com "Reservar" aberto tira o modal de cima na hora', async () => {
    const app = await openVega();
    await app.user.click(within(app.dialog).getByRole('button', { name: 'Reservar' }));
    await screen.findByRole('dialog', { name: 'Reservar Vega' });

    await act(() => app.router.navigate(-1));

    expect(screen.queryByText('Confirmar reserva')).not.toBeInTheDocument();
    await noModal();
    await waitFor(() => expect(card('Vega')).toHaveFocus());
  });
});

describe('ambiente não encontrado', () => {
  const notice = () => screen.queryByRole('alert');

  it('ambiente inexistente mostra o aviso e volta ao board', async () => {
    boardBackend([BOARD_VEGA]);
    const app = openAt('/p/atlas/historico');
    await screen.findByRole('heading', { level: 1, name: 'Histórico' });

    await act(() => app.router.navigate('/p/atlas/ambientes/draco?destaque=uso'));

    const alert = await screen.findByRole('alert');
    expect(alert).toHaveTextContent('Ambiente não encontrado');
    expect(alert).toHaveTextContent('O endereço pode estar errado, ou o ambiente foi arquivado.');
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(app.address()).toBe('/p/atlas?destaque=uso');
    await waitFor(() => expect(title()).toHaveFocus());
    // `replace`: voltar não cai de novo no endereço errado.
    await act(() => app.router.navigate(-1));
    expect(app.address()).toBe('/p/atlas/historico');
  });

  it('"Fechar aviso" tira o aviso e leva o foco ao título', async () => {
    boardBackend([BOARD_VEGA]);
    const app = openAt('/p/atlas/ambientes/draco');

    await app.user.click(await screen.findByRole('button', { name: 'Fechar aviso' }));

    expect(notice()).not.toBeInTheDocument();
    expect(title()).toHaveFocus();
  });

  it('abrir um ambiente tira o aviso', async () => {
    boardBackend([BOARD_VEGA]);
    const app = openAt('/p/atlas/ambientes/draco');
    await screen.findByRole('alert');

    await app.user.click(card('Vega'));
    await modal('Vega');
    await app.user.keyboard('{Escape}');
    await noModal();

    expect(notice()).not.toBeInTheDocument();
  });

  it('sair do board tira o aviso', async () => {
    boardBackend([BOARD_VEGA]);
    const app = openAt('/p/atlas/ambientes/draco');
    await screen.findByRole('alert');

    await app.user.click(screen.getByRole('link', { name: 'Histórico' }));
    await screen.findByRole('heading', { level: 1, name: 'Histórico' });
    await app.user.click(screen.getByRole('link', { name: 'Board' }));
    await screen.findByRole('link', { name: 'Vega' });

    expect(notice()).not.toBeInTheDocument();
  });

  it('no board vazio, o aviso aparece junto do vazio', async () => {
    boardBackend([]);
    openAt('/p/atlas/ambientes/draco');

    expect(await screen.findByRole('alert')).toHaveTextContent('Ambiente não encontrado');
    expect(screen.getByRole('heading', { name: 'Nenhum ambiente ainda' })).toBeInTheDocument();
  });

  it('ambiente que some numa atualização faz o mesmo', async () => {
    const app = await openBoard();
    await app.user.click(card('Vega'));
    await modal('Vega');

    // Um alerta inserido atrás do modal, escondido do leitor de tela, não é anunciado. Olha no
    // instante da inserção: depois o modal já saiu.
    let bornHidden = false;
    const observer = new MutationObserver(() => {
      if (document.querySelector('[role="alert"]')?.closest('[aria-hidden="true"]')) {
        bornHidden = true;
      }
    });
    observer.observe(document.body, { subtree: true, childList: true });

    app.board.set([BOARD_HYDRA]);
    await focusTab();

    await noModal();
    expect(await screen.findByRole('alert')).toHaveTextContent('Ambiente não encontrado');
    observer.disconnect();
    expect(bornHidden).toBe(false);
    expect(app.address()).toBe('/p/atlas');
    await waitFor(() => expect(title()).toHaveFocus());
  });

  it('com movimento reduzido, o aviso do ambiente que sumiu também aparece', async () => {
    setReducedMotion(true);
    const app = await openBoard();
    await app.user.click(card('Vega'));
    await modal('Vega');

    app.board.set([BOARD_HYDRA]);
    await focusTab();

    expect(await screen.findByRole('alert')).toHaveTextContent('Ambiente não encontrado');
  });

  it('com o board em cache, espera a busca terminar antes de dizer que não existe', async () => {
    const app = await openBoard([BOARD_VEGA]);
    await act(() => app.router.navigate('/p/atlas/historico'));
    app.board.set([BOARD_VEGA, BOARD_HYDRA]);
    const release = app.board.hold();

    await act(() => app.router.navigate('/p/atlas/ambientes/hydra'));
    expect(app.address()).toBe('/p/atlas/ambientes/hydra');
    expect(notice()).not.toBeInTheDocument();
    release();

    expect(await modal('Hydra')).toBeInTheDocument();
  });

  /** O board em cache só com o Vega, e a pessoa em outra página. */
  async function leaveBoard() {
    const app = await openBoard([BOARD_VEGA]);
    await act(() => app.router.navigate('/p/atlas/historico'));
    return app;
  }

  it('sem rede, não diz que o ambiente fora do cache não existe: mostra a falha', async () => {
    const app = await leaveBoard();
    let calls = 0;
    server.use(
      http.get(BOARD_URL, () => {
        calls += 1;
        return HttpResponse.error();
      }),
    );
    act(() => onlineManager.setOnline(false));

    await act(() => app.router.navigate('/p/atlas/ambientes/hydra'));

    const alert = await screen.findByRole('alert');
    expect(alert).toHaveTextContent('Não foi possível atualizar o board');
    expect(calls).toBeGreaterThan(0);
    expect(screen.queryByText('Ambiente não encontrado')).not.toBeInTheDocument();
    expect(app.address()).toBe('/p/atlas/ambientes/hydra');

    // Com a conexão de volta, o ambiente pedido abre.
    boardBackend([BOARD_VEGA, BOARD_HYDRA]);
    act(() => onlineManager.setOnline(true));
    expect(await modal('Hydra')).toBeInTheDocument();
  });

  it('busca em pausa (aba escondida entre tentativas) não vira "não encontrado"', async () => {
    const app = await leaveBoard();
    app.board.fail(500, FAILURE);
    act(() => focusManager.setFocused(false));

    await act(() => app.router.navigate('/p/atlas/ambientes/hydra'));
    await waitFor(() =>
      expect(app.client.getQueryCache().findAll({ fetchStatus: 'paused' })).toHaveLength(1),
    );

    expect(notice()).not.toBeInTheDocument();
    expect(app.address()).toBe('/p/atlas/ambientes/hydra');

    app.board.set([BOARD_VEGA, BOARD_HYDRA]);
    act(() => focusManager.setFocused(true));
    expect(await modal('Hydra')).toBeInTheDocument();
  });
});

describe('o conteúdo do modal', () => {
  it('mostra caminho, nome, tipo, status e desde quando', async () => {
    const app = await openDirect(BOARD_HYDRA);

    // O caminho no topo é só texto: projeto, página e ambiente.
    const path = app.panel.getByText('atlas').closest('p')!;
    expect(path).toHaveTextContent('atlas›Board›Hydra');
    expect(within(path).queryByRole('link')).not.toBeInTheDocument();
    // O nome aparece no caminho e no título.
    expect(app.panel.getAllByText('Hydra', { selector: 'span.lowercase' })).toHaveLength(2);
    expect(app.panel.getByText('Externo')).toBeInTheDocument();
    expect(app.panel.getByText('Em uso').closest('p')).toHaveTextContent('Status: Em uso');
    expect(app.detail('Desde')).toHaveTextContent(when(BOARD_HYDRA.statusSince));
    expect(app.panel.getAllByRole('heading', { level: 3 }).map((h) => h.textContent)).toEqual([
      'Ligado a',
      'Serviços',
      'Detalhes',
    ]);
  });

  const actionNames = () =>
    screen
      .getAllByRole('button', { name: /^(Reservar|Liberar|Desbloquear|Editar|Bloquear)$/ })
      .map((button) => button.textContent!.replace('>', '').trim());

  it.each([
    ['livre', BOARD_VEGA, ['Reservar', 'Editar', 'Bloquear']],
    ['em uso', BOARD_HYDRA, ['Liberar', 'Editar', 'Bloquear']],
    ['reservado, por quem pode liberar', BOARD_TEMP, ['Liberar', 'Editar', 'Bloquear']],
    ['bloqueado', BOARD_HOMOLOG, ['Desbloquear', 'Editar']],
  ])('ações do ambiente %s, nesta ordem', async (_case, environment, expected) => {
    await openDirect(environment);

    await waitFor(() => expect(actionNames()).toEqual(expected));
  });

  // A cor do botão é a do status para onde o ambiente vai.
  it.each([
    ['livre', BOARD_VEGA, { Reservar: 'reservado', Usar: 'uso', Bloquear: 'bloqueado' }],
    ['reservado', BOARD_TEMP, { Usar: 'uso', Liberar: 'livre', Bloquear: 'bloqueado' }],
    ['em uso', BOARD_HYDRA, { Liberar: 'livre', Bloquear: 'bloqueado' }],
    ['bloqueado', BOARD_HOMOLOG, { Desbloquear: 'livre' }],
  ])('no ambiente %s, cada ação tem a cor do status de destino', async (_case, env, colors) => {
    const app = await openDirect(env);

    for (const [name, status] of Object.entries(colors)) {
      expect(await app.panel.findByRole('button', { name })).toHaveClass(
        `border-${status}`,
        `text-${status}`,
      );
    }
  });

  it('o status não é clicável', async () => {
    const app = await openDirect(BOARD_HYDRA);

    const badge = app.panel.getByText('Em uso');
    expect(badge.closest('button, a, [role="button"]')).toBeNull();
  });

  it('o link copiado é o endereço do ambiente, sem ?destaque', async () => {
    boardBackend([BOARD_HYDRA]);
    const app = openAt('/p/atlas/ambientes/hydra?destaque=uso');
    await modal('Hydra');

    await app.user.click(screen.getByRole('button', { name: 'Copiar link do ambiente' }));

    expect(await navigator.clipboard.readText()).toBe(
      `${window.location.origin}/p/atlas/ambientes/hydra`,
    );
  });

  it('o botão focado some numa atualização: o foco vai a Editar', async () => {
    const app = await openDirect(BOARD_VEGA);
    const block = app.panel.getByRole('button', { name: 'Bloquear' });
    act(() => block.focus());

    app.board.set([{ ...BOARD_HOMOLOG, id: BOARD_VEGA.id, slug: 'vega', name: 'Vega' }]);
    await focusTab();

    await app.panel.findByRole('button', { name: 'Desbloquear' });
    await waitFor(() => expect(app.panel.getByRole('button', { name: 'Editar' })).toHaveFocus());
  });

  it('em uso: Ligado a, Serviços e Detalhes com a origem de cada dado', async () => {
    const [ui, server, batch] = BOARD_HYDRA.services;
    const app = await openDirect({
      ...BOARD_HYDRA,
      ticket: { ...BOARD_HYDRA.ticket!, origin: 'tracker' },
      dev: { name: 'Caio F.', origin: 'code' },
      services: [{ ...ui!, origin: 'code' }, server!, batch!],
    });

    expect(app.labels()).toEqual(['Ticket:', 'Status do ticket:', 'Branch:']);
    expect(app.linked('Ticket')).toHaveTextContent('Pagamento recorrente · AC-88 Tarefas');
    expect(app.linked('Status do ticket')).toHaveTextContent('Em teste Tarefas');
    // A origem da branch é a do serviço de referência.
    expect(app.linked('Branch')).toHaveTextContent('feat/AC-88-recorrencia Código');

    const table = app.section('Serviços').getByRole('table', { name: 'Serviços do ambiente' });
    expect(
      within(table)
        .getAllByRole('columnheader')
        .map((header) => header.textContent),
    ).toEqual(['Serviço', 'Branch', 'Deploy', 'Situação']);
    const row = (name: string) =>
      within(table).getByRole('rowheader', { name }).closest('tr') as HTMLElement;
    expect(row('ui')).toHaveTextContent('feat/AC-88-recorrencia');
    expect(row('ui')).toHaveTextContent('Código');
    expect(row('server')).toHaveTextContent('Manual');
    const time = row('ui').querySelector('time');
    expect(time).toHaveTextContent('há 3 horas');
    expect(time).toHaveAttribute('title', when(ui!.deployedAt!));

    expect(app.detailLabels()).toEqual(['Dev', 'QA', 'Desde', 'Último deploy']);
    expect(app.detail('Dev')).toHaveTextContent('Caio F.Código');
    expect(app.detail('QA')).toHaveTextContent('Marina T.Manual');
    // As datas do app não têm origem.
    expect(app.detail('Desde').textContent).toBe(when(BOARD_HYDRA.statusSince));
    const deployed = app.detail('Último deploy').querySelector('time');
    expect(app.detail('Último deploy').textContent).toBe('há 3 horas');
    expect(deployed).toHaveAttribute('title', when(BOARD_HYDRA.lastDeployAt!));
  });

  it('o aviso de divergência nomeia o serviço e a linha é marcada', async () => {
    const app = await openDirect(BOARD_HYDRA);

    const note = app.panel.getByText('Serviços divergentes').parentElement!;
    expect(note).toHaveTextContent(
      'O serviço batch está em main e não combina com feat/AC-88-recorrencia.',
    );
    expect(app.panel.queryByRole('alert')).not.toBeInTheDocument();
    expect(app.section('Serviços').getByText(/2\/3/)).toHaveTextContent('2/3 · batch diverge');

    const batch = app.section('Serviços').getByRole('rowheader', { name: 'batch' }).closest('tr')!;
    expect(batch).toHaveClass('bg-bloqueado/7');
    // Por extenso a partir de 1024px; antes disso, o texto fica só para o leitor de tela.
    expect(within(batch).getByText('Diverge')).toHaveClass('sr-only', 'lg:not-sr-only');
    expect(within(batch).getByTitle('Diverge')).toBeInTheDocument();
    const ui = app.section('Serviços').getByRole('rowheader', { name: 'ui' }).closest('tr')!;
    expect(ui).not.toHaveClass('bg-bloqueado/7');
    expect(within(ui).getByText('Alinhado')).toHaveClass('sr-only', 'lg:not-sr-only');
    expect(within(ui).getByTitle('Alinhado')).toBeInTheDocument();
  });

  it('aviso de deploy em outro ticket, depois do de divergência', async () => {
    const app = await openDirect({
      ...BOARD_HYDRA,
      ticketNotice: { kind: 'other', tickets: [{ key: 'AC-91', services: ['batch'] }] },
    });

    const note = app.panel.getByText('Deploy em outro ticket').parentElement!;
    expect(note).toHaveTextContent(
      'Fora do ticket do ambiente (AC-88): batch em AC-91. Para trocar o ticket, use Editar.',
    );
    const divergence = app.panel.getByText('Serviços divergentes');
    // O aviso de ticket vem depois do de divergência.
    expect(
      divergence.compareDocumentPosition(note) & Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
    expect(app.panel.queryByRole('alert')).not.toBeInTheDocument();
  });

  it('sem ticket e serviços em tickets diferentes: "Ticket não preenchido"', async () => {
    const app = await openDirect({
      ...BOARD_HYDRA,
      ticket: null,
      ticketNotice: {
        kind: 'several',
        tickets: [
          { key: 'AC-88', services: ['ui', 'server'] },
          { key: 'AC-91', services: ['batch'] },
        ],
      },
    });

    expect(app.panel.getByText('Ticket não preenchido').parentElement!).toHaveTextContent(
      'Os serviços estão em tickets diferentes: ui e server em AC-88; batch em AC-91. Escolha o ticket em Editar.',
    );
  });

  it('reservado: a nota fica em "Ligado a"; quem reservou e o prazo, em "Detalhes"', async () => {
    const app = await openDirect(BOARD_TEMP);

    expect(app.labels()).toEqual(['Ticket:', 'Status do ticket:', 'Branch:', 'Nota da reserva:']);
    expect(app.linked('Nota da reserva')).toHaveTextContent(
      'Validar os filtros antes da demonstração. Manual',
    );
    // Vazio não tem origem.
    expect(app.linked('Status do ticket').textContent).toBe('—Não informado');
    expect(app.detailLabels()).toEqual([
      'Dev',
      'QA',
      'Reservado por',
      'Expira',
      'Desde',
      'Último deploy',
    ]);
    expect(app.detail('Reservado por')).toHaveTextContent('Sofia N.Manual');
    expect(app.detail('Expira')).toHaveTextContent(
      `${when(BOARD_TEMP.reservation!.expiresAt!)}Manual`,
    );
    expect(app.panel.queryByText('Ambiente bloqueado')).not.toBeInTheDocument();
    expect(app.panel.queryByText('Serviços divergentes')).not.toBeInTheDocument();
  });

  it('reserva sem prazo vale até liberar, e sem nota a linha não existe', async () => {
    const app = await openDirect({
      ...BOARD_TEMP,
      reservation: { ...BOARD_TEMP.reservation!, expiresAt: null, note: null },
    });

    expect(app.detail('Expira')).toHaveTextContent('até liberarManual');
    expect(app.linked('Nota da reserva')).toBeNull();
  });

  it('bloqueado, com reserva por baixo: o aviso, o bloqueio e a reserva', async () => {
    const app = await openDirect({ ...BOARD_HOMOLOG, reservation: BOARD_TEMP.reservation });
    const { block } = BOARD_HOMOLOG;

    const note = app.panel.getByText('Ambiente bloqueado').parentElement!;
    expect(note).toHaveTextContent('Migração de banco em andamento.');
    expect(note).toHaveTextContent('Não faça deploy neste ambiente até o desbloqueio.');
    expect(app.panel.queryByRole('alert')).not.toBeInTheDocument();
    expect(app.labels()).toEqual([
      'Ticket:',
      'Status do ticket:',
      'Branch:',
      'Nota da reserva:',
      'Motivo:',
    ]);
    expect(app.linked('Motivo')).toHaveTextContent('Migração de banco Manual');
    expect(app.detailLabels()).toEqual([
      'Dev',
      'QA',
      'Reservado por',
      'Expira',
      'Bloqueado por',
      'Previsão',
      'Desde',
      'Último deploy',
    ]);
    expect(app.detail('Bloqueado por')).toHaveTextContent('Bruno M.Manual');
    expect(app.detail('Previsão')).toHaveTextContent(`${when(block!.forecast!)}Manual`);
    // O "desde" é o do status exibido: quando o ambiente foi bloqueado.
    expect(app.detail('Desde').textContent).toBe(when(BOARD_HOMOLOG.statusSince));
  });

  it('bloqueio sem previsão mostra "—", sem origem', async () => {
    const app = await openDirect({
      ...BOARD_HOMOLOG,
      block: { ...BOARD_HOMOLOG.block!, forecast: null },
    });

    expect(app.detail('Previsão').textContent).toBe('—Não informado');
  });

  it('ticket, pessoas, branch e deploy vazios mostram "—"', async () => {
    const app = await openDirect({
      ...BOARD_VEGA,
      services: boardServices([null, null, null]),
      mainServiceId: null,
      lastDeployAt: null,
      consistency: null,
    });

    for (const label of ['Ticket', 'Status do ticket', 'Branch']) {
      expect(app.linked(label).textContent).toBe('—Não informado');
    }
    const row = app.section('Serviços').getByRole('rowheader', { name: 'ui' }).closest('tr')!;
    expect(within(row).getAllByText('Não informado')).toHaveLength(2);
    expect(within(row).queryByText('Manual')).not.toBeInTheDocument();
    for (const label of ['Dev', 'QA', 'Último deploy']) {
      expect(app.detail(label).textContent).toBe('—Não informado');
    }
  });

  it('serviço sem branch diz "sem branch" na coluna de consistência', async () => {
    const app = await openDirect(BOARD_HOMOLOG);

    const batch = app.section('Serviços').getByRole('rowheader', { name: 'batch' }).closest('tr')!;
    expect(within(batch).getByText('Sem branch')).toHaveClass('sr-only', 'lg:not-sr-only');
    expect(within(batch).queryByText('Alinhado')).not.toBeInTheDocument();
  });

  it('validação desligada não gera aviso, resumo nem coluna', async () => {
    const app = await openDirect({ ...BOARD_HYDRA, consistency: null });

    expect(app.panel.queryByText('Serviços divergentes')).not.toBeInTheDocument();
    expect(app.panel.queryByText(/diverge|alinhado|combina/i)).not.toBeInTheDocument();
    expect(
      app
        .section('Serviços')
        .getAllByRole('columnheader')
        .map((header) => header.textContent),
    ).toEqual(['Serviço', 'Branch', 'Deploy']);
  });

  it('projeto sem serviços explica, sem tabela nem resumo, com link para a subpágina', async () => {
    const app = await openDirect({
      ...BOARD_VEGA,
      services: [],
      mainServiceId: null,
      consistency: null,
    });

    const services = app.section('Serviços');
    expect(services.getByText(/^Nenhum serviço cadastrado\./).textContent).toBe(
      'Nenhum serviço cadastrado. Cadastre os serviços em Configurações > Serviços.',
    );
    expect(app.panel.queryByRole('table')).not.toBeInTheDocument();

    settingsBackend();
    const link = services.getByRole('link', { name: 'Configurações > Serviços' });
    expect(link).toHaveAttribute('href', '/p/atlas/configuracoes/servicos');
    await app.user.click(link);

    const title = await screen.findByRole('heading', { level: 1, name: 'Serviços' });
    await waitFor(() => expect(title).toHaveFocus());
  });

  it('falha ao atualizar aparece dentro do modal, e a nova tentativa leva o foco ao X', async () => {
    const app = await openDirect(BOARD_VEGA);

    app.board.fail(500, FAILURE);
    await focusTab();

    const alert = await app.panel.findByRole('alert');
    expect(alert).toHaveTextContent('Não foi possível atualizar o board');
    expect(alert).toHaveTextContent('Mostrando os últimos dados carregados.');
    expect(app.panel.getByRole('region', { name: 'Ligado a' })).toBeInTheDocument();

    // A tentativa que falha mantém o foco no botão.
    app.board.fail(400, FAILURE);
    const retry = app.panel.getByRole('button', { name: 'Tentar de novo' });
    const calls = app.board.slugs.length;
    await app.user.click(retry);
    await waitFor(() => expect(app.board.slugs).toHaveLength(calls + 1));
    await waitFor(() => expect(retry).toHaveAttribute('aria-disabled', 'false'));
    expect(retry).toHaveFocus();

    app.board.set([BOARD_VEGA]);
    await app.user.click(retry);

    await waitFor(() => expect(app.panel.queryByRole('alert')).not.toBeInTheDocument());
    await waitFor(() => expect(closeButton()).toHaveFocus());
  });
});

describe('editar', () => {
  type App = Awaited<ReturnType<typeof openBoard>>;
  const editButton = () => screen.getByRole('button', { name: 'Editar' });
  const saveButton = () => screen.getByRole('button', { name: 'Salvar alterações' });
  const form = (name: string) =>
    screen.findByRole('form', { name: `Editar informações de ${name}` });
  const noForm = () => expect(screen.queryByRole('form')).not.toBeInTheDocument();
  const discard = () => screen.findByRole('alertdialog', { name: 'Descartar alterações?' });
  const noDiscard = () =>
    waitFor(() => expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument());
  const dev = () => screen.getByRole('combobox', { name: 'Dev' });
  /** O último scrim é o do aviso, quando ele está aberto. */
  const lastScrim = () => Array.from(document.querySelectorAll('[data-scrim]')).at(-1)!;

  /** Abre o ambiente pelo card e o formulário pelo "Editar". */
  async function openForm(environment: EnvironmentView = BOARD_VEGA) {
    membersBackend();
    const app = await openBoard();
    await app.user.click(card(environment.name));
    await modal(environment.name);
    await app.user.click(editButton());
    await form(environment.name);
    return app;
  }

  it.each(BOARD_ENVIRONMENTS.map((environment) => [environment.status, environment] as const))(
    '"Editar" aparece no status %s',
    async (_status, environment) => {
      const app = await openDirect(environment);

      expect(app.panel.getByRole('button', { name: 'Editar' })).toBeInTheDocument();
    },
  );

  it('editando, a lateral mostra o status e a nota, e Salvar fica fora do corpo', async () => {
    await openForm();

    const badge = screen.getByText('Status:', { selector: 'span.sr-only' }).closest('p');
    expect(badge).toHaveTextContent('Status: Livre');
    expect(screen.getByText('editando informações')).toBeInTheDocument();
    const note = screen.getByText(/O que você alterar fica marcado como/);
    const formElement = screen.getByRole('form');
    expect(formElement).not.toContainElement(note);
    expect(formElement).not.toContainElement(saveButton());
    expect(screen.queryByRole('button', { name: 'Bloquear' })).not.toBeInTheDocument();
    expect(screen.queryByRole('region', { name: 'Ligado a' })).not.toBeInTheDocument();
    // "Detalhes" mostraria o Dev e o QA antigos ao lado dos campos.
    expect(screen.queryByRole('region', { name: 'Detalhes' })).not.toBeInTheDocument();
  });

  it('"Editar" abre o formulário e grava ?acao=editar sem empilhar o histórico', async () => {
    const app = await openForm();

    expect(app.address()).toBe('/p/atlas/ambientes/vega?acao=editar');
    expect(screen.getByText(/editando informações/)).toBeInTheDocument();
    expect(screen.queryByRole('group', { name: 'Detalhes do ambiente' })).not.toBeInTheDocument();

    // Sem alteração, o Esc fecha direto: o `?acao` ocupou a entrada do card, e não uma nova.
    await app.user.keyboard('{Escape}');
    await noModal();
    expect(app.address()).toBe('/p/atlas');
  });

  it('link direto com ?acao=editar abre o formulário', async () => {
    membersBackend();
    boardBackend([BOARD_VEGA]);
    openAt('/p/atlas/ambientes/vega?acao=editar');

    await form('Vega');
    expect(screen.getByRole('radio', { name: 'Livre' })).toBeChecked();
  });

  it('?acao com valor desconhecido é ignorado', async () => {
    boardBackend([BOARD_VEGA]);
    const app = openAt('/p/atlas/ambientes/vega?acao=apagar');
    await modal('Vega');

    noForm();
    expect(editButton()).toBeInTheDocument();
    expect(app.address()).toBe('/p/atlas/ambientes/vega?acao=apagar');
  });

  it('fechar o modal tira o acao do endereço, e o card seguinte abre sem formulário', async () => {
    const app = await openForm();

    await app.user.click(closeButton());
    await noModal();
    expect(app.address()).toBe('/p/atlas');
    await app.user.click(card('Hydra'));
    await modal('Hydra');

    expect(app.address()).toBe('/p/atlas/ambientes/hydra');
    noForm();
  });

  it('aberto por link direto, fechar tira o acao e mantém o destaque', async () => {
    membersBackend();
    boardBackend([BOARD_VEGA]);
    const app = openAt('/p/atlas/ambientes/vega?acao=editar&destaque=livre');
    await form('Vega');

    await app.user.keyboard('{Escape}');

    await noModal();
    expect(app.address()).toBe('/p/atlas?destaque=livre');
  });

  it('ambiente inexistente com ?acao volta ao board sem acao', async () => {
    boardBackend([BOARD_VEGA]);
    const app = openAt('/p/atlas/ambientes/nada?acao=editar');

    await screen.findByText('Ambiente não encontrado');

    expect(app.address()).toBe('/p/atlas');
  });

  describe('fechar com o formulário aberto', () => {
    it.each([
      ['Esc', async (app: App) => app.user.keyboard('{Escape}')],
      ['o X', async (app: App) => app.user.click(closeButton())],
      ['o scrim', async (app: App) => app.user.click(document.querySelector('[data-scrim]')!)],
    ])('com alteração, %s pergunta antes de descartar', async (_case, close) => {
      const app = await openForm();
      await app.user.type(dev(), 'Maria');

      await close(app);

      const alert = await discard();
      expect(within(alert).getByText(/ainda não foi salvo e será perdido/)).toBeInTheDocument();
      expect(within(alert).getByRole('button', { name: 'Continuar editando' })).toHaveFocus();
      expect(app.address()).toBe('/p/atlas/ambientes/vega?acao=editar');
    });

    it('sem alteração, fecha direto, sem perguntar', async () => {
      const app = await openForm();
      await app.user.type(dev(), 'Maria');
      await app.user.clear(dev());

      // Campo vazio: a lista de membros está aberta, e o primeiro Esc a fecha.
      await app.user.keyboard('{Escape}');
      await app.user.keyboard('{Escape}');

      await noModal();
      expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument();
    });

    it('Esc no aviso continua editando, com o foco de volta no campo e o digitado', async () => {
      const app = await openForm();
      await app.user.type(dev(), 'Maria');
      await app.user.keyboard('{Escape}');
      await discard();

      await app.user.keyboard('{Escape}');

      await noDiscard();
      expect(dev()).toHaveValue('Maria');
      await waitFor(() => expect(dev()).toHaveFocus());
    });

    it('o scrim do aviso e "Continuar editando" também continuam', async () => {
      const app = await openForm();
      await app.user.type(dev(), 'Maria');
      await app.user.click(closeButton());
      await discard();

      await app.user.click(lastScrim());
      await noDiscard();
      // Quem tinha o foco era o X.
      await waitFor(() => expect(closeButton()).toHaveFocus());

      await app.user.keyboard('{Escape}');
      await app.user.click(await screen.findByRole('button', { name: 'Continuar editando' }));
      await noDiscard();
      expect(dev()).toHaveValue('Maria');
    });

    it('"Descartar" fecha o modal, perde o digitado e leva o foco ao card', async () => {
      const app = await openForm();
      await app.user.type(dev(), 'Maria');
      await app.user.keyboard('{Escape}');
      await discard();

      await app.user.click(screen.getByRole('button', { name: 'Descartar' }));

      await noModal();
      expect(app.address()).toBe('/p/atlas');
      await waitFor(() => expect(card('Vega')).toHaveFocus());
      expect(app.board.edits).toHaveLength(0);
      await app.user.click(card('Vega'));
      await modal('Vega');
      noForm();
      await app.user.click(editButton());
      await form('Vega');
      expect(dev()).toHaveValue('');
    });

    it('"Cancelar" não pergunta, mesmo com alteração', async () => {
      const app = await openForm();
      await app.user.type(dev(), 'Maria');

      await app.user.click(screen.getByRole('button', { name: 'Cancelar' }));

      expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument();
      await waitFor(() => expect(editButton()).toHaveFocus());
    });

    it('fechar durante o envio pergunta; salvar com o aviso aberto vale o sucesso e leva o foco a "Editar"', async () => {
      const app = await openForm();
      const release = app.board.holdEdit();
      await app.user.type(dev(), 'Maria');
      await app.user.click(saveButton());
      await waitFor(() => expect(app.board.edits).toHaveLength(1));

      await app.user.keyboard('{Escape}');
      await discard();
      release();

      await noDiscard();
      await waitFor(() => expect(editButton()).toHaveFocus());
      expect(screen.getByText('Ambiente salvo.')).toBeInTheDocument();
      expect(app.address()).toBe('/p/atlas/ambientes/vega');
      expect(app.board.edits).toHaveLength(1);
    });
  });
});
