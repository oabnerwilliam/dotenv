import { act, fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { CopyLinkButton } from '../CopyLinkButton';

const button = () => screen.getByRole('button', { name: 'Copiar link do ambiente' });

function renderButton() {
  // O `setup` do user-event troca a área de transferência por uma de mentira.
  const user = userEvent.setup();
  render(<CopyLinkButton path="/p/atlas/ambientes/lyra" />);
  return user;
}

afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe('CopyLinkButton', () => {
  it('copia o endereço completo, sem ?acao nem ?destaque', async () => {
    window.history.replaceState(null, '', '/p/atlas/ambientes/lyra?acao=editar&destaque=uso');
    const user = renderButton();

    await user.click(button());

    expect(await navigator.clipboard.readText()).toBe(
      `${window.location.origin}/p/atlas/ambientes/lyra`,
    );
    expect(screen.getByRole('status')).toHaveTextContent('Link copiado');
    window.history.replaceState(null, '', '/');
  });

  it('o botão, só com ícone, tem a dica ao passar o mouse', () => {
    renderButton();

    expect(button()).toHaveAttribute('title', 'Copiar link do ambiente');
  });

  it('o aviso some sozinho', async () => {
    renderButton();
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
    // `fireEvent`: o `user-event` espera em `setTimeout`, que aqui é de mentira.
    await act(async () => void fireEvent.click(button()));
    expect(screen.getByRole('status')).toHaveTextContent('Link copiado');

    act(() => void vi.advanceTimersByTime(4000));

    expect(screen.getByRole('status')).toBeEmptyDOMElement();
  });

  it('sem permissão, diz que não copiou', async () => {
    const user = renderButton();
    vi.spyOn(navigator.clipboard, 'writeText').mockRejectedValue(new Error('negado'));

    await user.click(button());

    expect(screen.getByRole('status')).toHaveTextContent('Não foi possível copiar o link.');
  });
});
