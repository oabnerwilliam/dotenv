import { act, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useQueryState } from 'nuqs';
import { NuqsAdapter } from 'nuqs/adapters/react-router/v7';
import { createMemoryRouter, Link, useLocation } from 'react-router';
import { RouterProvider } from 'react-router/dom';
import { describe, expect, it } from 'vitest';
import { syncWindowUrl } from '../../test/syncWindowUrl';
import { destaqueParser } from '../urlState';

// Uma página mínima, com o adaptador de verdade e o mesmo apoio que o `renderApp` usa.
function Probe() {
  const [destaque, setDestaque] = useQueryState('destaque', destaqueParser);
  const { search } = useLocation();

  return (
    <>
      <p>destaque: {destaque ?? 'nenhum'}</p>
      <p>roteador: {search || 'sem busca'}</p>
      <button type="button" onClick={() => void setDestaque('uso')}>
        destacar
      </button>
      <button type="button" onClick={() => void setDestaque(null)}>
        limpar
      </button>
      <Link to="?destaque=livre">livres</Link>
    </>
  );
}

function open(entry: string) {
  const router = createMemoryRouter(
    [
      {
        path: '/p/atlas',
        element: (
          <NuqsAdapter>
            <Probe />
          </NuqsAdapter>
        ),
      },
    ],
    { initialEntries: [entry] },
  );
  syncWindowUrl(router);
  render(<RouterProvider router={router} />);
  return { router, user: userEvent.setup() };
}

describe('destaqueParser', () => {
  it.each(['livre', 'reservado', 'uso', 'bloqueado'])('lê "%s" do endereço', async (status) => {
    open(`/p/atlas?destaque=${status}`);

    expect(await screen.findByText(`destaque: ${status}`)).toBeInTheDocument();
  });

  it.each(['', 'tudo', 'USO'])('valor desconhecido (%j) não destaca nada', async (value) => {
    open(`/p/atlas?destaque=${value}`);

    expect(await screen.findByText('destaque: nenhum')).toBeInTheDocument();
  });

  // Sem `shallow: false` o react-router não saberia da mudança, e os links montados com o
  // endereço atual perderiam o destaque.
  it('gravar e limpar chegam ao react-router', async () => {
    const { router, user } = open('/p/atlas');

    await user.click(await screen.findByRole('button', { name: 'destacar' }));

    expect(await screen.findByText('roteador: ?destaque=uso')).toBeInTheDocument();
    expect(screen.getByText('destaque: uso')).toBeInTheDocument();
    expect(router.state.location.pathname).toBe('/p/atlas');

    await user.click(screen.getByRole('button', { name: 'limpar' }));

    expect(await screen.findByText('roteador: sem busca')).toBeInTheDocument();
    expect(screen.getByText('destaque: nenhum')).toBeInTheDocument();
  });

  it('acompanha a navegação por link e o voltar no roteador em memória', async () => {
    const { router, user } = open('/p/atlas');

    await user.click(await screen.findByRole('link', { name: 'livres' }));
    expect(await screen.findByText('destaque: livre')).toBeInTheDocument();

    await act(() => router.navigate(-1));
    expect(await screen.findByText('destaque: nenhum')).toBeInTheDocument();
  });
});
