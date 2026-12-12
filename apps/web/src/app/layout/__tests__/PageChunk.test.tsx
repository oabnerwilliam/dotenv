import { act, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Component, type ReactNode } from 'react';
import { createMemoryRouter } from 'react-router';
import { RouterProvider } from 'react-router/dom';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { lazyPage, PageChunk } from '../PageChunk';

const Loading = lazyPage(() => new Promise<never>(() => {}));
const Missing = lazyPage(() => Promise.reject(new TypeError('Failed to fetch dynamically')));
const Loaded = lazyPage(async () => () => <h1>Histórico</h1>);
const Buggy = lazyPage(async () => () => {
  throw new Error('defeito na tela');
});

function renderAt(path: string, frame?: 'auth') {
  const chunk = (children: ReactNode) => <PageChunk frame={frame}>{children}</PageChunk>;
  const router = createMemoryRouter(
    [
      { path: '/carregando', element: chunk(<Loading />) },
      { path: '/sumiu', element: chunk(<Missing />) },
      { path: '/ok', element: chunk(<Loaded />) },
      { path: '/com-defeito', element: <Outer>{chunk(<Buggy />)}</Outer> },
    ],
    { initialEntries: [path] },
  );
  render(<RouterProvider router={router} />);
  return router;
}

/** Quem cuida de um erro que não é de carregamento. */
class Outer extends Component<{ children: ReactNode }, { message: string | null }> {
  state = { message: null };
  static getDerivedStateFromError(error: Error) {
    return { message: error.message };
  }
  render() {
    return this.state.message ? <p>fora: {this.state.message}</p> : this.props.children;
  }
}

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('PageChunk', () => {
  it('avisa que a tela está carregando', async () => {
    renderAt('/carregando');

    expect(await screen.findByRole('status')).toHaveTextContent('Carregando a tela');
  });

  // O router troca de rota dentro de uma transição, e nela o React segura a tela antiga numa
  // fronteira que já apareceu: sem uma nova, o clique parece não fazer nada.
  it('também avisa ao passar de uma página para outra', async () => {
    const router = renderAt('/ok');
    await screen.findByRole('heading', { name: 'Histórico' });

    await act(() => router.navigate('/carregando'));

    expect(screen.getByRole('status')).toHaveTextContent('Carregando a tela');
    expect(screen.queryByRole('heading', { name: 'Histórico' })).not.toBeInTheDocument();
  });

  // O caso real: a aba ficou aberta, saiu uma versão nova e o arquivo antigo não existe mais.
  it('sem o arquivo da tela, pede para recarregar', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const reload = vi.fn();
    vi.stubGlobal('location', { ...window.location, reload });
    const user = userEvent.setup();
    renderAt('/sumiu');

    const alert = await screen.findByRole('alert');
    expect(alert).toHaveTextContent('Não foi possível carregar a tela.');
    expect(alert).toHaveTextContent('Pode ter saído uma versão nova do app. Recarregue a página.');
    await user.click(screen.getByRole('button', { name: 'Recarregar' }));
    expect(reload).toHaveBeenCalledOnce();
  });

  it('ao ir para outra página, o erro não fica na tela', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const router = renderAt('/sumiu');
    await screen.findByRole('alert');

    await router.navigate('/ok');

    expect(await screen.findByRole('heading', { name: 'Histórico' })).toBeInTheDocument();
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });

  it('um defeito da tela não vira "versão nova"', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    renderAt('/com-defeito');

    expect(await screen.findByText('fora: defeito na tela')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Recarregar' })).not.toBeInTheDocument();
  });

  it('nas telas de acesso, o erro vem na moldura delas', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    renderAt('/sumiu', 'auth');

    await screen.findByRole('alert');
    expect(screen.getByRole('main')).toContainElement(screen.getByRole('alert'));
  });
});
