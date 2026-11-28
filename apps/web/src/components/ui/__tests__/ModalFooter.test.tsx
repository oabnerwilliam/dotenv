import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { ModalFooter } from '../ModalFooter';

describe('ModalFooter', () => {
  it('mostra a ação, Cancelar e a situação em role="status"', async () => {
    const onCancel = vi.fn();
    render(
      <ModalFooter onCancel={onCancel} status="Salvando…">
        <button type="button">Salvar</button>
      </ModalFooter>,
    );

    expect(screen.getAllByRole('button').map((button) => button.textContent)).toEqual([
      'Salvar',
      'Cancelar',
    ]);
    expect(screen.getByRole('status')).toHaveTextContent('Salvando…');

    await userEvent.click(screen.getByRole('button', { name: 'Cancelar' }));
    expect(onCancel).toHaveBeenCalledOnce();
  });

  it('a região de situação existe antes de ter texto', () => {
    render(
      <ModalFooter onCancel={() => {}} status={null}>
        <button type="button">Salvar</button>
      </ModalFooter>,
    );

    expect(screen.getByRole('status')).toBeEmptyDOMElement();
  });

  it('aceita outro rótulo para o botão de desistir', () => {
    render(
      <ModalFooter onCancel={() => {}} status={null} cancelLabel="Manter convite">
        <button type="button">Cancelar convite</button>
      </ModalFooter>,
    );

    expect(screen.getByRole('button', { name: 'Manter convite' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Cancelar' })).not.toBeInTheDocument();
  });
});
