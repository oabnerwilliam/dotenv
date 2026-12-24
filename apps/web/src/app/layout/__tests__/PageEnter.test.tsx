import { act, screen, waitFor, within } from '@testing-library/react';
import { http, HttpResponse } from 'msw';
import { describe, expect, it } from 'vitest';
import { BOARD_URL, boardBackend } from '../../../test/board';
import { connectionsBackend } from '../../../test/connections';
import { historyBackend, historyEvent } from '../../../test/history';
import { setReducedMotion } from '../../../test/matchMedia';
import { membersBackend } from '../../../test/members';
import { ATLAS, HYDRA, projectsBackend } from '../../../test/projects';
import { MEMBER, meAnswers, renderApp } from '../../../test/renderApp';
import { server } from '../../../test/server';
import { seedSession } from '../../../test/session';
import { HYDRA_ENV, settingsBackend, UI, VEGA_ENV } from '../../../test/settings';

function open(path = '/p/atlas') {
  seedSession();
  meAnswers(MEMBER);
  projectsBackend([ATLAS, HYDRA]);
  boardBackend();
  // De agora: o filtro de período padrão esconderia um evento antigo.
  historyBackend([historyEvent('e1', new Date().toISOString())]);
  membersBackend();
  settingsBackend();
  return renderApp(path);
}

const title = (name: string) => screen.findByRole('heading', { level: 1, name });
const sidebar = () => screen.getByRole('complementary', { name: 'Menu lateral' });
const link = (name: string) => within(sidebar()).getByRole('link', { name });
const pageBox = () => document.querySelector<HTMLElement>('[data-page-enter]')!;
const opacity = () => Number(pageBox().style.opacity);
const shown = () => waitFor(() => expect(pageBox().style.opacity).toBe('1'));

/**
 * Com que opacidade cada página nova entrou no documento (perto de 0 quando ela anima). Ler depois
 * seria ler no meio da animação, que numa máquina carregada já pode ter acabado.
 */
function watchEntrances() {
  const seen: number[] = [];
  new MutationObserver((records) => {
    for (const node of records.flatMap((record) => [...record.addedNodes])) {
      if (!(node instanceof HTMLElement)) continue;
      const box = node.matches('[data-page-enter]')
        ? node
        : node.querySelector<HTMLElement>('[data-page-enter]');
      if (box) seen.push(Number(box.style.opacity));
    }
  }).observe(document.body, { childList: true, subtree: true });
  return seen;
}

describe('PageEnter: troca de página', () => {
  it('a primeira página aberta não usa a entrada da troca', async () => {
    open();

    await title('Board');

    expect(opacity()).toBe(1);
  });

  it('ao ir para outra página, ela entra a partir de invisível', async () => {
    const app = open();
    await title('Board');
    const entrances = watchEntrances();

    await app.user.click(link('Histórico'));
    await title('Histórico');

    expect(entrances).toHaveLength(1);
    expect(entrances[0]).toBeLessThan(0.05);
    await shown();
  });

  it('abrir e fechar um ambiente não anima o board', async () => {
    const app = open();
    await title('Board');
    const box = pageBox();

    await app.user.click(await screen.findByRole('link', { name: 'Vega' }));
    const dialog = await screen.findByRole('dialog');
    expect(pageBox()).toBe(box);
    expect(opacity()).toBe(1);

    await app.user.click(within(dialog).getByRole('button', { name: 'Fechar' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(pageBox()).toBe(box);
    expect(opacity()).toBe(1);
  });

  it('mudar só a busca do endereço não anima', async () => {
    const app = open();
    await title('Board');
    const box = pageBox();

    await act(() => app.router.navigate('/p/atlas?destaque=livre'));

    expect(pageBox()).toBe(box);
    expect(opacity()).toBe(1);
  });

  it('com movimento reduzido a página nova nasce visível', async () => {
    setReducedMotion(true);
    const app = open();
    await title('Board');

    await app.user.click(link('Histórico'));
    await title('Histórico');

    expect(opacity()).toBe(1);
  });

  it('cliques seguidos terminam na última página, visível', async () => {
    const app = open();
    await title('Board');

    await app.user.click(link('Histórico'));
    await app.user.click(link('Board'));
    await app.user.click(link('Histórico'));

    await title('Histórico');
    await shown();
    expect(document.querySelectorAll('[data-page-enter]')).toHaveLength(1);
  });

  it('continuar editando mantém a página e o digitado, sem animar de novo', async () => {
    const app = open('/p/atlas/configuracoes/regras');
    const pattern = await screen.findByRole('textbox', {
      name: 'Padrão do código do ticket na branch',
    });
    const box = pageBox();
    await app.user.type(pattern, 'x');
    const typed = (pattern as HTMLInputElement).value;

    await app.user.click(link('Serviços'));
    const ask = await screen.findByRole('alertdialog', { name: 'Descartar alterações?' });
    await app.user.click(within(ask).getByRole('button', { name: 'Continuar editando' }));

    await waitFor(() => expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument());
    expect(pageBox()).toBe(box);
    expect(opacity()).toBe(1);
    expect(pattern).toHaveValue(typed);
  });
});

/** Segura a resposta do board, para ver a tela antes de os dados chegarem. */
function boardHeld() {
  server.use(http.get(BOARD_URL, () => new Promise<HttpResponse<null>>(() => {})));
}

const marked = () => pageBox().hasAttribute('data-falling');
const card = () => screen.findByRole('article', { name: 'Vega' });

describe('PageEnter: peças que caem', () => {
  it('a primeira página é marcada como abertura, e a marca sai depois de tudo carregar', async () => {
    open();
    await card();
    expect(marked()).toBe(true);
    const box = pageBox();

    await waitFor(() => expect(marked()).toBe(false));

    // Sai a marca, sem remontar a página.
    expect(pageBox()).toBe(box);
  });

  it('enquanto algo carrega, a abertura continua', async () => {
    seedSession();
    meAnswers(MEMBER);
    projectsBackend([ATLAS]);
    boardBackend();
    boardHeld();
    renderApp('/p/atlas');
    await title('Board');

    await act(() => new Promise((resolve) => setTimeout(resolve, 1500)));

    expect(marked()).toBe(true);
  });

  it('a página seguinte não é marcada', async () => {
    const app = open();
    await title('Board');

    await app.user.click(link('Histórico'));
    await title('Histórico');

    expect(marked()).toBe(false);
  });

  const settled = () => waitFor(() => expect(marked()).toBe(false));

  it('trocar de projeto faz as peças caírem de novo, no lugar de subir', async () => {
    const app = open();
    await title('Board');
    await settled();
    const entrances = watchEntrances();

    await act(() => app.router.navigate('/p/hydra'));
    await screen.findByText('~/projetos/hydra');

    expect(marked()).toBe(true);
    expect(entrances).toEqual([1]);
  });

  it('voltar ao board do mesmo projeto não derruba de novo', async () => {
    const app = open();
    await title('Board');
    await app.user.click(link('Histórico'));
    await title('Histórico');
    const entrances = watchEntrances();

    await app.user.click(link('Board'));
    await title('Board');

    expect(marked()).toBe(false);
    expect(entrances).toHaveLength(1);
    expect(entrances[0]).toBeLessThan(0.05);
  });

  it('voltar das telas da equipe para o projeto é entrar nele de novo', async () => {
    const app = open();
    await title('Board');
    await act(() => app.router.navigate('/equipe/membros'));
    await title('Membros');
    expect(marked()).toBe(false);

    await act(() => app.router.navigate('/p/atlas'));
    await title('Board');

    expect(marked()).toBe(true);
  });

  it('entre as telas da equipe, as páginas só sobem', async () => {
    const app = open('/equipe/membros');
    connectionsBackend();
    await title('Membros');
    await settled();

    await act(() => app.router.navigate('/equipe/conexoes'));
    await title('Conexões');

    expect(marked()).toBe(false);
  });

  it('o título, as colunas, os cards e as linhas do Histórico são peças', async () => {
    const app = open();
    const vega = await card();
    expect(vega).toHaveAttribute('data-fall');
    expect(vega.closest('section')).toHaveAttribute('data-fall-group');
    const heading = screen.getByRole('heading', { level: 1, name: 'Board' });
    expect(heading.parentElement).toHaveAttribute('data-fall');

    await app.user.click(link('Histórico'));

    const region = await screen.findByRole('region', { name: 'Eventos' });
    expect(within(region).getAllByRole('listitem')[0]).toHaveAttribute('data-fall');
  });

  it.each([
    ['/p/atlas/configuracoes/ambientes', 'Ambientes'],
    ['/p/atlas/configuracoes/servicos', 'Serviços'],
    ['/equipe/membros', 'Membros'],
    ['/equipe/conexoes', 'Conexões'],
  ])('em %s o painel e as linhas são peças', async (path, name) => {
    open(path);
    connectionsBackend();
    settingsBackend({ services: [UI], environments: [HYDRA_ENV, VEGA_ENV] });
    await title(name);

    const rows = await waitFor(() => {
      const found = pageBox().querySelectorAll('li');
      expect(found.length).toBeGreaterThan(0);
      return [...found];
    });

    for (const row of rows) expect(row).toHaveAttribute('data-fall');
    expect(rows[0]!.closest('section')).toHaveAttribute('data-fall-group');
    expect(rows[0]!.closest('section')).toHaveAttribute('data-fall');
  });

  it('sem nenhum projeto, o convite a criar o primeiro também cai', async () => {
    seedSession();
    meAnswers(MEMBER);
    projectsBackend([]);
    renderApp('/');

    const heading = await title('Nenhum projeto ainda');

    expect(marked()).toBe(true);
    expect(pageBox()).toContainElement(heading);
    expect(heading.closest('[data-fall]')).not.toBeNull();
  });

  it('o projeto inexistente também é a primeira página; do projeto seguinte, as peças caem', async () => {
    const app = open('/p/nada');
    const heading = await title('Projeto não encontrado');
    expect(marked()).toBe(true);
    expect(pageBox()).toContainElement(heading);
    await settled();

    await app.user.click(screen.getByRole('link', { name: 'Voltar ao início' }));
    await title('Board');

    expect(marked()).toBe(true);
  });
});
