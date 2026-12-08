import { render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ModalFailure } from '../ModalFailure';

describe('ModalFailure', () => {
  const original = Element.prototype.scrollIntoView;
  afterEach(() => {
    Element.prototype.scrollIntoView = original;
  });

  it('anuncia a falha e rola o corpo do modal até ela', () => {
    const scroll = vi.fn();
    Element.prototype.scrollIntoView = scroll;

    render(<ModalFailure title="Não foi possível salvar">Confira sua conexão.</ModalFailure>);

    expect(screen.getByRole('alert')).toHaveTextContent('Confira sua conexão.');
    expect(scroll).toHaveBeenCalledWith({ block: 'nearest' });
  });

  it('funciona onde o navegador não sabe rolar', () => {
    // @ts-expect-error: simula um navegador sem `scrollIntoView`.
    Element.prototype.scrollIntoView = undefined;
    render(<ModalFailure title="Falhou">x</ModalFailure>);
    expect(screen.getByRole('alert')).toBeInTheDocument();
  });
});
