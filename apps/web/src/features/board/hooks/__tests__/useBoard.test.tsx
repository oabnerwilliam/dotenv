import { QueryClientProvider } from '@tanstack/react-query';
import { act, render, screen } from '@testing-library/react';
import { createMemoryRouter } from 'react-router';
import { RouterProvider } from 'react-router/dom';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { AuthProvider } from '../../../../lib/auth';
import { createQueryClient } from '../../../../lib/queryClient';
import { BOARD_HYDRA, BOARD_VEGA, boardBackend } from '../../../../test/board';
import { ATLAS, projectsBackend } from '../../../../test/projects';
import { MEMBER, meAnswers } from '../../../../test/renderApp';
import { seedSession } from '../../../../test/session';
import { ProjectScope } from '../../../projects/components/ProjectScope';
import { useBoard } from '../useBoard';

// Mostra o que o hook entrega, do jeito mais simples possível.
function Probe() {
  const { data, isError, failedToLoad } = useBoard();

  return (
    <>
      <ul>
        {data?.environments.map((environment) => (
          <li key={environment.id}>{environment.name}</li>
        ))}
      </ul>
      {isError && <p>a última busca falhou</p>}
      {failedToLoad && <p>sem dados para mostrar</p>}
    </>
  );
}

// O hook depende da sessão, do cache e do projeto do endereço: monta só isso, sem o app.
function open() {
  seedSession();
  meAnswers(MEMBER);
  const projects = projectsBackend([ATLAS]);
  const client = createQueryClient();
  const { queries } = client.getDefaultOptions();
  client.setDefaultOptions({ queries: { ...queries, retryDelay: 0 } });
  const router = createMemoryRouter(
    [
      {
        path: '/p/:projeto',
        element: <ProjectScope />,
        children: [{ index: true, element: <Probe /> }],
      },
    ],
    { initialEntries: ['/p/atlas'] },
  );
  render(
    <QueryClientProvider client={client}>
      <AuthProvider>
        <RouterProvider router={router} />
      </AuthProvider>
    </QueryClientProvider>,
  );
  return { client, projects };
}

/** O evento que o navegador dispara ao voltar para a aba. */
const focusTab = () => act(() => void window.dispatchEvent(new Event('visibilitychange')));

describe('useBoard', () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it('busca o board do projeto aberto', async () => {
    const board = boardBackend([BOARD_VEGA, BOARD_HYDRA]);
    open();

    expect(await screen.findByText('Vega')).toBeInTheDocument();
    expect(screen.getByText('Hydra')).toBeInTheDocument();
    expect(board.slugs).toEqual(['atlas']);
  });

  it('busca de novo a cada 30 s e ao focar a aba', async () => {
    // Só o `setInterval` é de mentira: é com ele que o React Query repete a busca.
    vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval'] });
    const board = boardBackend([BOARD_VEGA]);
    const app = open();
    await screen.findByText('Vega');

    board.set([BOARD_HYDRA]);
    await act(() => vi.advanceTimersByTimeAsync(25_000));
    expect(app.client.isFetching()).toBe(0);
    expect(board.slugs).toHaveLength(1);

    await act(() => vi.advanceTimersByTimeAsync(5_000));
    expect(await screen.findByText('Hydra')).toBeInTheDocument();
    expect(board.slugs).toHaveLength(2);

    board.set([BOARD_VEGA]);
    await focusTab();
    expect(await screen.findByText('Vega')).toBeInTheDocument();
    expect(board.slugs).toHaveLength(3);
  });

  it('mantém os dados quando a atualização falha', async () => {
    const board = boardBackend([BOARD_VEGA]);
    const app = open();
    await screen.findByText('Vega');

    board.fail(500, { code: 'INTERNAL', message: 'Erro interno.' });
    await focusTab();

    expect(await screen.findByText('a última busca falhou')).toBeInTheDocument();
    expect(screen.getByText('Vega')).toBeInTheDocument();
    expect(screen.queryByText('sem dados para mostrar')).not.toBeInTheDocument();
    // Só o 404 diz algo sobre o projeto.
    expect(app.projects.reads.count).toBe(1);
  });

  it('avisa que não há dados quando a primeira busca falha, até uma dar certo', async () => {
    const board = boardBackend();
    board.fail(500, { code: 'INTERNAL', message: 'Erro interno.' });
    open();

    expect(await screen.findByText('sem dados para mostrar')).toBeInTheDocument();

    board.set([BOARD_VEGA]);
    await focusTab();

    expect(await screen.findByText('Vega')).toBeInTheDocument();
    expect(screen.queryByText('sem dados para mostrar')).not.toBeInTheDocument();
  });

  it('404 atualiza a lista de projetos', async () => {
    const board = boardBackend([BOARD_VEGA]);
    const app = open();
    await screen.findByText('Vega');

    // Outra pessoa arquivou o projeto.
    app.projects.set([]);
    board.fail(404, { code: 'NOT_FOUND', message: 'Projeto não encontrado.' });
    await focusTab();

    expect(
      await screen.findByRole('heading', { level: 1, name: 'Projeto não encontrado' }),
    ).toBeInTheDocument();
    expect(app.projects.reads.count).toBe(2);
  });
});
