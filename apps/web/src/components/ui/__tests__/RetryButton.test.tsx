import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { RetryButton } from '../RetryButton';

const button = () => screen.getByRole('button', { name: 'Tentar de novo' });

describe('RetryButton', () => {
  it('chama a nova tentativa', async () => {
    const onRetry = vi.fn();
    render(<RetryButton retrying={false} onRetry={onRetry} />);

    await userEvent.click(button());

    expect(onRetry).toHaveBeenCalledOnce();
    expect(button()).toHaveAttribute('aria-disabled', 'false');
  });

  // `disabled` de verdade jogaria o foco no `body`.
  it('durante a tentativa fica desativado sem perder o foco, e ignora o clique', async () => {
    const onRetry = vi.fn();
    const user = userEvent.setup();
    render(<RetryButton retrying onRetry={onRetry} />);

    await user.tab();
    await user.keyboard('{Enter}');
    await user.keyboard(' ');
    await user.click(button());

    expect(button()).toHaveFocus();
    expect(button()).toHaveAttribute('aria-disabled', 'true');
    expect(button()).not.toHaveAttribute('disabled');
    expect(onRetry).not.toHaveBeenCalled();
  });
});
