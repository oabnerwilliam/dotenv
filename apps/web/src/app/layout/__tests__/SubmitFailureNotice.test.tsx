import { act, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { useSubmitFailure } from '../../../lib/useSubmitFailure';
import { SubmitFailureNotice } from '../SubmitFailureNotice';

describe('SubmitFailureNotice', () => {
  it('não aparece sem falha', () => {
    render(<SubmitFailureNotice />);
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });

  it('mostra a falha, leva à vista e fecha no botão', async () => {
    const scroll = vi.spyOn(Element.prototype, 'scrollIntoView');
    render(<SubmitFailureNotice />);

    act(() => useSubmitFailure.getState().show({ title: 'Falhou', message: 'Sem rede.' }));

    expect(screen.getByRole('alert')).toHaveTextContent('Falhou');
    expect(screen.getByRole('alert')).toHaveTextContent('Sem rede.');
    expect(scroll).toHaveBeenCalledWith({ block: 'nearest' });

    await userEvent.click(screen.getByRole('button', { name: 'Fechar aviso' }));
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });
});
