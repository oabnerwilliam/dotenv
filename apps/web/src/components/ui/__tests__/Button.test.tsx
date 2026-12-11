import { render, screen } from '@testing-library/react';
import { RefreshCw } from 'lucide-react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { Button } from '../Button';

describe('Button', () => {
  it('prompt é decorativo', () => {
    render(
      <Button variant="green" prompt>
        Reservar
      </Button>,
    );

    expect(screen.getByRole('button', { name: 'Reservar' })).toBeInTheDocument();
    expect(screen.getByText('>')).toHaveAttribute('aria-hidden', 'true');
  });

  it('ícone à esquerda é decorativo e não entra no nome do botão', () => {
    render(
      <Button variant="accent" icon={RefreshCw}>
        Atualizar agora
      </Button>,
    );

    const button = screen.getByRole('button', { name: 'Atualizar agora' });
    const icon = button.querySelector('svg');
    expect(icon).toHaveAttribute('aria-hidden', 'true');
    expect(icon).not.toHaveClass('animate-spin');
    // Vem antes do texto.
    expect(button.firstElementChild).toBe(icon);
  });

  it('o ícone gira enquanto `spinning`, e não gira com movimento reduzido', () => {
    render(
      <Button variant="accent" icon={RefreshCw} spinning>
        Atualizando…
      </Button>,
    );

    const icon = screen.getByRole('button', { name: 'Atualizando…' }).querySelector('svg');
    expect(icon).toHaveClass('animate-spin', 'motion-reduce:animate-none');
  });

  it('é type button e responde a Enter e espaço', async () => {
    const user = userEvent.setup();
    const onClick = vi.fn();
    render(
      <Button variant="accent" onClick={onClick}>
        Salvar
      </Button>,
    );

    const button = screen.getByRole('button', { name: 'Salvar' });
    expect(button).toHaveAttribute('type', 'button');

    await user.tab();
    expect(button).toHaveFocus();
    await user.keyboard('{Enter}');
    await user.keyboard(' ');
    expect(onClick).toHaveBeenCalledTimes(2);
  });

  it('desativado não dispara clique nem teclado', async () => {
    const user = userEvent.setup();
    const onClick = vi.fn();
    render(
      <Button variant="ghost" disabled onClick={onClick}>
        Cancelar
      </Button>,
    );

    const button = screen.getByRole('button', { name: 'Cancelar' });
    await user.click(button);
    button.focus();
    await user.keyboard('{Enter}');
    await user.keyboard(' ');

    expect(button).toBeDisabled();
    expect(onClick).not.toHaveBeenCalled();
  });
});
