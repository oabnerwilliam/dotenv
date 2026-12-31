import { act, screen, waitFor, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { ATLAS, projectsBackend } from '../../../../test/projects';
import { HAS_TOKEN, manyObservations, noticeBackend } from '../../../../test/pipelineNotice';
import { MEMBER, meAnswers, renderApp } from '../../../../test/renderApp';
import { seedSession } from '../../../../test/session';

async function openPage(search = '') {
  seedSession();
  meAnswers(MEMBER);
  projectsBackend([ATLAS]);
  const app = renderApp(`/p/atlas/configuracoes/deploys${search}`);
  await screen.findByRole('heading', { level: 1, name: 'Deploys' });
  return app;
}

const panel = () => screen.getByRole('region', { name: 'Deploys' });
const list = () => within(panel()).getByRole('list', { name: 'Deploys recentes' });
const branches = () =>
  within(list())
    .getAllByRole('listitem')
    .map((item) => /feat\/ABC-\d+/.exec(item.textContent ?? '')?.[0]);
const nav = () =>
  within(panel()).getByRole('navigation', { name: 'Paginação dos deploys recentes' });
const button = (name: string) => within(nav()).getByRole('button', { name });
const range = (text: string) => within(panel()).findByText(text);

const names = (from: number, to: number) =>
  Array.from({ length: to - from + 1 }, (_, i) => `feat/ABC-${from + i}`);

function backend(count = 12) {
  return noticeBackend({ token: HAS_TOKEN, observations: manyObservations(count) });
}

// Segura as respostas das páginas até `release`.
function holdPages(api: ReturnType<typeof noticeBackend>) {
  let release = () => {};
  api.deploys.hold = new Promise<void>((resolve) => (release = resolve));
  return () => {
    api.deploys.hold = null;
    release();
  };
}

describe('deploys recentes, por página', () => {
  it('mostra os 5 mais novos, a faixa e a paginação', async () => {
    const api = backend();
    await openPage();

    expect(await range('Mostrando 1–5 de 12 deploys')).toHaveAttribute('role', 'status');
    expect(branches()).toEqual(names(1, 5));
    expect(button('Página 1')).toHaveAttribute('aria-current', 'page');
    expect(button('Anterior')).toHaveAttribute('aria-disabled', 'true');
    expect(api.calls.pages).toEqual([1]);
  });

  it('avança, volta e pula, guardando a página na URL sem encher o histórico', async () => {
    backend();
    const { user, router } = await openPage();
    await range('Mostrando 1–5 de 12 deploys');

    await user.click(button('Próxima'));
    await range('Mostrando 6–10 de 12 deploys');
    expect(branches()).toEqual(names(6, 10));
    expect(router.state.location.search).toBe('?avisos=2');
    expect(router.state.historyAction).toBe('REPLACE');

    await user.click(button('Página 3'));
    await range('Mostrando 11–12 de 12 deploys');
    expect(branches()).toEqual(names(11, 12));
    expect(button('Próxima')).toHaveAttribute('aria-disabled', 'true');

    await user.click(button('Anterior'));
    await range('Mostrando 6–10 de 12 deploys');

    // A primeira é o padrão: sai da URL.
    await user.click(button('Página 1'));
    await range('Mostrando 1–5 de 12 deploys');
    expect(router.state.location.search).toBe('');
  });

  it('só com teclado: o foco fica no botão, e na ponta vai ao número', async () => {
    backend();
    const { user } = await openPage();
    await range('Mostrando 1–5 de 12 deploys');

    button('Próxima').focus();
    await user.keyboard('{Enter}');
    await range('Mostrando 6–10 de 12 deploys');
    expect(button('Próxima')).toHaveFocus();

    await user.keyboard('{Enter}');
    await range('Mostrando 11–12 de 12 deploys');
    expect(button('Página 3')).toHaveFocus();
  });

  it('a página vem da URL', async () => {
    const api = backend();
    await openPage('?avisos=3');

    await range('Mostrando 11–12 de 12 deploys');
    expect(api.calls.pages).toEqual([3]);
  });

  it.each(['abc', '0', '-2', '2abc', '1.5', ''])('?avisos=%s vale a primeira', async (value) => {
    const api = backend();
    await openPage(`?avisos=${value}`);

    await range('Mostrando 1–5 de 12 deploys');
    expect(api.calls.pages).toEqual([1]);
  });

  it.each([
    ['7', 7],
    ['999', 200],
  ])('?avisos=%s, além do fim, mostra a última e acerta a URL', async (value, asked) => {
    const api = backend();
    const { router } = await openPage(`?avisos=${value}`);

    await range('Mostrando 11–12 de 12 deploys');
    await waitFor(() => expect(router.state.location.search).toBe('?avisos=3'));
    expect(api.calls.pages[0]).toBe(asked);
    expect(button('Página 3')).toHaveAttribute('aria-current', 'page');
  });

  it('a página some enquanto se navega: vai à última', async () => {
    const api = backend();
    const { user, router } = await openPage('?avisos=2');
    await range('Mostrando 6–10 de 12 deploys');

    api.deploys.all = manyObservations(8);
    await user.click(button('Página 3'));

    await range('Mostrando 6–8 de 8 deploys');
    await waitFor(() => expect(router.state.location.search).toBe('?avisos=2'));
  });

  it('acertada a URL, a lista não apaga nem some se a nova busca falhar', async () => {
    const api = backend();
    api.deploys.failing.add(3);
    const { router } = await openPage('?avisos=7');

    // A pedida (7) responde com a 3; buscar a 3 de novo é que falha.
    await within(panel()).findByText('Não foi possível atualizar os deploys recentes');
    expect(router.state.location.search).toBe('?avisos=3');
    expect(branches()).toEqual(names(11, 12));
    expect(list()).toHaveAttribute('aria-busy', 'false');
  });

  it('voltar a um número que já esteve além do fim busca de novo, sem pular por cache', async () => {
    const api = backend();
    const { router } = await openPage('?avisos=7');
    await waitFor(() => expect(router.state.location.search).toBe('?avisos=3'));

    api.deploys.failing.add(7);
    await act(() => router.navigate('/p/atlas/configuracoes/deploys?avisos=7'));

    await within(panel()).findByText('Não foi possível carregar os deploys recentes');
    expect(router.state.location.search).toBe('?avisos=7');
  });

  it('a atualização falha: mantém os dados, avisa e dá para tentar de novo', async () => {
    const api = noticeBackend({ observations: manyObservations(2) });
    const { user } = await openPage();
    await range('Mostrando 1–2 de 2 deploys');

    api.deploys.failing.add(1);
    await user.click(within(panel()).getByRole('button', { name: 'Gerar token' }));

    await within(panel()).findByText('Não foi possível atualizar os deploys recentes');
    expect(branches()).toEqual(names(1, 2));

    api.deploys.failing.clear();
    await user.click(within(panel()).getByRole('button', { name: 'Tentar de novo' }));
    await waitFor(() =>
      expect(
        within(panel()).queryByText('Não foi possível atualizar os deploys recentes'),
      ).not.toBeInTheDocument(),
    );
  });

  it('o link salvo do endereço antigo abre a mesma página, e o "Voltar" não fica preso', async () => {
    backend();
    const { router } = await openPage();
    await act(() => router.navigate('/p/atlas'));
    await screen.findByRole('heading', { level: 1, name: /Atlas|Board/ });

    await act(() => router.navigate('/p/atlas/configuracoes/aviso-do-pipeline?avisos=2'));

    await screen.findByRole('heading', { level: 1, name: 'Deploys' });
    await range('Mostrando 6–10 de 12 deploys');
    expect(router.state.location.pathname).toBe('/p/atlas/configuracoes/deploys');
    expect(router.state.location.search).toBe('?avisos=2');
    await act(() => router.navigate(-1));
    await waitFor(() => expect(router.state.location.pathname).toBe('/p/atlas'));
  });

  it('um deploy só na última página', async () => {
    backend(11);
    await openPage('?avisos=3');
    expect(await range('Mostrando 11 de 11 deploys')).toBeInTheDocument();
  });

  it('uma página só: sem paginação', async () => {
    backend(1);
    await openPage();

    await range('Mostrando 1 de 1 deploy');
    expect(within(panel()).queryByRole('navigation')).not.toBeInTheDocument();
  });

  it('lista vazia: o texto de sempre, sem faixa nem paginação', async () => {
    backend(0);
    await openPage();

    expect(await within(panel()).findByText(/Nenhum deploy registrado ainda/)).toBeInTheDocument();
    expect(within(panel()).queryByText(/^Mostrando/)).not.toBeInTheDocument();
    expect(within(panel()).queryByRole('navigation')).not.toBeInTheDocument();
  });

  it('carregando: só a lista espera, o resto do painel já aparece', async () => {
    const api = backend();
    const release = holdPages(api);
    await openPage();

    expect(await within(panel()).findByText('Carregando deploys recentes')).toBeInTheDocument();
    expect(within(panel()).getByText('envp_ab12…')).toBeInTheDocument();
    release();
    await range('Mostrando 1–5 de 12 deploys');
    expect(within(panel()).queryByText('Carregando deploys recentes')).not.toBeInTheDocument();
  });

  it('trocando de página: a atual fica na tela, ocupada, e clique duplo anda uma só', async () => {
    const api = backend();
    const { user } = await openPage();
    await range('Mostrando 1–5 de 12 deploys');

    const release = holdPages(api);
    await user.dblClick(button('Próxima'));

    expect(branches()).toEqual(names(1, 5));
    expect(list()).toHaveAttribute('aria-busy', 'true');
    for (const item of within(nav()).getAllByRole('button')) {
      expect(item).toHaveAttribute('aria-disabled', 'true');
    }
    release();
    await range('Mostrando 6–10 de 12 deploys');
    expect(list()).toHaveAttribute('aria-busy', 'false');
    expect(api.calls.pages).toEqual([1, 2]);
  });

  it('falha ao carregar: faixa com "Tentar de novo", sem derrubar o painel', async () => {
    const api = backend();
    api.deploys.failing.add(1);
    const { user } = await openPage();

    expect(
      await within(panel()).findByText('Não foi possível carregar os deploys recentes'),
    ).toBeInTheDocument();
    expect(within(panel()).getByText('envp_ab12…')).toBeInTheDocument();
    expect(within(panel()).getByRole('button', { name: 'Gerar de novo' })).toBeEnabled();
    // Os outros dois cards continuam inteiros.
    expect(within(panel()).getByRole('button', { name: 'Copiar trecho' })).toBeInTheDocument();
    expect(
      within(panel()).getByRole('region', { name: 'Repositórios autorizados' }),
    ).toBeInTheDocument();

    api.deploys.failing.clear();
    await user.click(within(panel()).getByRole('button', { name: 'Tentar de novo' }));
    await range('Mostrando 1–5 de 12 deploys');
    // A faixa sumiu com o foco no botão: ele vai ao título da lista.
    expect(
      within(panel()).getByRole('heading', { level: 2, name: 'Deploys recentes' }),
    ).toHaveFocus();
  });

  it('falha numa página: não mostra a anterior no lugar, e dá para voltar', async () => {
    const api = backend();
    api.deploys.failing.add(2);
    const { user } = await openPage();
    await range('Mostrando 1–5 de 12 deploys');

    await user.click(button('Próxima'));

    await within(panel()).findByText('Não foi possível carregar os deploys recentes');
    expect(within(panel()).queryByRole('list', { name: 'Deploys recentes' })).toBeNull();
    expect(button('Página 2')).toHaveAttribute('aria-current', 'page');

    await user.click(button('Anterior'));
    await range('Mostrando 1–5 de 12 deploys');
    expect(branches()).toEqual(names(1, 5));
  });

  it('gerar o token refaz a página: um deploy novo aparece', async () => {
    const api = noticeBackend({ observations: manyObservations(2) });
    const { user } = await openPage();
    await range('Mostrando 1–2 de 2 deploys');

    api.deploys.all = manyObservations(3);
    await user.click(within(panel()).getByRole('button', { name: 'Gerar token' }));

    await range('Mostrando 1–3 de 3 deploys');
  });
});
