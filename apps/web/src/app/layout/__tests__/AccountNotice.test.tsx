import { act, screen, waitFor } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { membersBackend } from '../../../test/members';
import { ATLAS, projectsAnswers, projectsHeld } from '../../../test/projects';
import { MEMBER, meAnswers, renderApp } from '../../../test/renderApp';
import { seedSession } from '../../../test/session';

const TITLE = 'Não foi possível adicionar a conta';

function renderWithFailure(path = '/p/atlas/historico') {
  seedSession();
  meAnswers(MEMBER);
  sessionStorage.setItem('env.conta-falhou', '1');
  return renderApp(path);
}

const notice = () => screen.queryByText(TITLE);
const close = () => screen.getByRole('button', { name: 'Fechar aviso' });
const title = (name: string) => screen.findByRole('heading', { level: 1, name });

describe('AccountNotice', () => {
  it('o aviso aparece uma vez, não rouba o foco e não volta depois de fechado', async () => {
    const app = renderWithFailure();
    await title('Histórico');

    expect(screen.getByRole('alert')).toHaveTextContent(TITLE);
    expect(close()).toHaveTextContent('Fechar');
    expect(document.body).toHaveFocus();
    expect(sessionStorage.getItem('env.conta-falhou')).toBeNull();

    await app.user.click(close());

    expect(notice()).not.toBeInTheDocument();
    await waitFor(() =>
      expect(screen.getByRole('heading', { level: 1, name: 'Histórico' })).toHaveFocus(),
    );
    // A casca é remontada ao sair dela e voltar.
    await act(() => app.router.navigate('/status'));
    await act(() => app.router.navigate('/p/atlas/historico'));
    await title('Histórico');
    expect(notice()).not.toBeInTheDocument();
  });

  it('continua ao navegar entre as páginas da casca', async () => {
    membersBackend();
    const app = renderWithFailure();
    await title('Histórico');

    await act(() => app.router.navigate('/equipe/membros'));
    await title('Membros');
    expect(notice()).toBeInTheDocument();

    await act(() => app.router.navigate('/p/atlas'));
    await title('Board');
    expect(notice()).toBeInTheDocument();
  });

  it('aparece com os projetos carregando, e o foco vai ao título quando ele chega', async () => {
    const release = projectsHeld([ATLAS]);
    const app = renderWithFailure();
    expect(await screen.findByText(TITLE)).toBeInTheDocument();

    await app.user.click(close());
    expect(notice()).not.toBeInTheDocument();
    release();

    const heading = await title('Histórico');
    await waitFor(() => expect(heading).toHaveFocus());
  });

  it('aparece acima da faixa de falha dos projetos', async () => {
    projectsAnswers({ code: 'INTERNAL', message: 'Erro interno.' }, 500);
    renderWithFailure();

    await waitFor(() => expect(screen.getAllByRole('alert')).toHaveLength(2));
    const [first, second] = screen.getAllByRole('alert');
    expect(first).toHaveTextContent(TITLE);
    expect(second).toHaveTextContent('Não foi possível carregar os projetos');
  });

  it('sem a marca, não há aviso', async () => {
    seedSession();
    meAnswers(MEMBER);
    renderApp('/p/atlas/historico');
    await title('Histórico');

    expect(notice()).not.toBeInTheDocument();
  });
});
