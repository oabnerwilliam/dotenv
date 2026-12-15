import { screen, waitFor } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { focusTitleOn } from '../../lib/titleFocus';
import { meAnswers, EMAIL_UNVERIFIED, renderApp } from '../../test/renderApp';
import { logoutAnswers, seedSession, storedSession } from '../../test/session';

const TITLE = { level: 1, name: 'O Google não confirmou este e-mail' } as const;

describe('NoAccessPage', () => {
  it('mostra o título em h1, o e-mail em uso e só a ação "Sair"', async () => {
    seedSession();
    meAnswers(EMAIL_UNVERIFIED);

    renderApp('/sem-permissao');

    expect(await screen.findByRole('heading', TITLE)).toBeInTheDocument();
    expect(screen.getByRole('term')).toHaveTextContent('E-mail em uso');
    expect(screen.getByRole('definition')).toHaveTextContent('alex@acme.example');
    expect(screen.getByText(/Sem o e-mail confirmado/)).toHaveTextContent(
      'Sem o e-mail confirmado, não dá para criar nem entrar em uma equipe. Confirme o e-mail na sua conta do Google ou saia para usar outra conta.',
    );
    expect(screen.getAllByRole('button')).toHaveLength(1);
  });

  it('"Sair" encerra a sessão deste navegador, limpa o cache e leva ao login', async () => {
    seedSession();
    meAnswers(EMAIL_UNVERIFIED);
    const logouts = logoutAnswers(204);
    const app = renderApp('/sem-permissao');
    await screen.findByRole('heading', TITLE);

    await app.user.click(screen.getByRole('button', { name: 'Sair' }));

    await waitFor(() => expect(app.path()).toBe('/login'));
    expect(storedSession()).toBeNull();
    const cached = app.client.getQueryCache().getAll();
    expect(cached.filter((query) => query.state.data !== undefined)).toEqual([]);
    expect(logouts).toEqual(['local']);
  });

  it('quem chega por ter perdido o acesso começa no título', async () => {
    seedSession();
    meAnswers(EMAIL_UNVERIFIED);
    focusTitleOn('/sem-permissao');

    renderApp('/sem-permissao');

    const title = await screen.findByRole('heading', TITLE);
    await waitFor(() => expect(title).toHaveFocus());
  });
});
