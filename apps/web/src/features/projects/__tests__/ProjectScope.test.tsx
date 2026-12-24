import { act, screen, waitFor } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { queryKeys } from '../../../lib/queryKeys';
import { boardBackend } from '../../../test/board';
import { historyBackend } from '../../../test/history';
import { membersBackend } from '../../../test/members';
import {
  ATLAS,
  HYDRA,
  projectsAnswers,
  projectsBackend,
  projectsHeld,
} from '../../../test/projects';
import { MEMBER, meAnswers, renderApp } from '../../../test/renderApp';
import { seedSession } from '../../../test/session';
import { settingsBackend } from '../../../test/settings';

function openAsMember(path: string) {
  seedSession();
  meAnswers(MEMBER);
  // A tela de histórico busca os eventos e a lista de ambientes dos filtros.
  historyBackend([]);
  settingsBackend();
  return renderApp(path);
}

const heading = (name: string) => screen.findByRole('heading', { level: 1, name });
const FAILURE = { code: 'INTERNAL', message: 'Erro interno.' };

describe('rotas de projeto', () => {
  it.each([
    ['/p/atlas', 'Board', '~/projetos/atlas', 'env list --project=atlas'],
    ['/p/atlas/historico', 'Histórico', '~/projetos/atlas/historico', 'env log --project=atlas'],
    ['/p/atlas/configuracoes/projeto', 'Projeto', '~/projetos/atlas/configuracoes/projeto', null],
    [
      '/p/atlas/configuracoes/ambientes',
      'Ambientes',
      '~/projetos/atlas/configuracoes/ambientes',
      null,
    ],
    [
      '/p/atlas/configuracoes/servicos',
      'Serviços',
      '~/projetos/atlas/configuracoes/servicos',
      null,
    ],
    ['/p/atlas/configuracoes/regras', 'Regras', '~/projetos/atlas/configuracoes/regras', null],
    [
      '/p/atlas/configuracoes/aviso-do-pipeline',
      'Aviso do pipeline',
      '~/projetos/atlas/configuracoes/aviso-do-pipeline',
      null,
    ],
    [
      '/p/atlas/configuracoes/leituras',
      'Leituras das conexões',
      '~/projetos/atlas/configuracoes/leituras',
      null,
    ],
  ])('%s mostra o título da seção do projeto', async (path, title, breadcrumb, command) => {
    openAsMember(path);

    // O caminho antes do título: carregando, a casca tem um `h1` oculto "Projeto".
    expect(await screen.findByText(breadcrumb)).toBeInTheDocument();
    expect(await heading(title)).toBeInTheDocument();
    if (command) expect(await screen.findByText(command)).toBeInTheDocument();
  });

  it.each(['projeto', 'ambientes', 'servicos', 'regras', 'aviso-do-pipeline', 'leituras'])(
    'a subpágina %s tem um só h1, que nomeia o painel',
    async (page) => {
      openAsMember(`/p/atlas/configuracoes/${page}`);
      await screen.findByText(`~/projetos/atlas/configuracoes/${page}`);

      const titles = screen.getAllByRole('heading', { level: 1 });
      expect(titles).toHaveLength(1);
      const name = titles[0]?.textContent ?? '';
      expect(screen.getByRole('region', { name })).toBeInTheDocument();
      expect(screen.queryByRole('heading', { level: 2, name })).not.toBeInTheDocument();
    },
  );

  it.each([
    ['/p/atlas/configuracoes', 'o endereço antigo'],
    ['/p/atlas/configuracoes/xyz', 'um subcaminho desconhecido'],
  ])('%s (%s) leva à subpágina Projeto sem entrada a mais no histórico', async (path) => {
    const app = openAsMember('/p/atlas');
    await heading('Board');

    await act(() => app.router.navigate(path));

    expect(await screen.findByText('~/projetos/atlas/configuracoes/projeto')).toBeInTheDocument();
    expect(app.path()).toBe('/p/atlas/configuracoes/projeto');
    await act(() => app.router.navigate(-1));
    await waitFor(() => expect(app.path()).toBe('/p/atlas'));
  });

  it.each(['/p/draco', '/p/draco/historico', '/p/draco/configuracoes/regras'])(
    'slug desconhecido em %s mostra "Projeto não encontrado" com volta',
    async (path) => {
      const app = openAsMember(path);

      expect(await heading('Projeto não encontrado')).toBeInTheDocument();
      expect(screen.getByText('env status --project=draco')).toBeInTheDocument();
      expect(
        screen.getByText('O endereço pode estar errado, ou o projeto foi arquivado.'),
      ).toBeInTheDocument();
      expect(screen.getByRole('combobox', { name: 'Projeto' })).toHaveTextContent('escolher');

      const back = screen.getByRole('link', { name: 'Voltar ao início' });
      expect(back).toHaveAttribute('href', '/p/atlas');
      await app.user.click(back);
      expect(await heading('Board')).toBeInTheDocument();
    },
  );

  it.each([
    ['o padrão, se estiver na lista', [ATLAS, HYDRA], 'hydra', '/p/hydra'],
    ['o primeiro, se o padrão não estiver nela', [ATLAS, HYDRA], 'sumiu', '/p/atlas'],
    ['o início, sem projeto', [], null, '/'],
  ])('a volta leva a: %s', async (_case, projects, defaultProjectSlug, href) => {
    seedSession();
    meAnswers({ ...MEMBER, defaultProjectSlug });
    projectsAnswers(projects);

    renderApp('/p/draco');

    expect(await screen.findByRole('link', { name: 'Voltar ao início' })).toHaveAttribute(
      'href',
      href,
    );
  });

  it('carregando a lista tem role="status" e um título para o leitor de tela', async () => {
    const release = projectsHeld([ATLAS]);
    openAsMember('/p/atlas');

    const title = await heading('Projeto');
    expect(title).toHaveClass('sr-only');
    // A casca tem outra região de status, a do andamento da saída.
    const status = screen.getByRole('status', { busy: true });
    expect(status).toHaveAttribute('aria-busy', 'true');
    expect(status).toHaveTextContent('Carregando projetos');
    expect(screen.getByRole('combobox', { name: 'Projeto' })).toBeDisabled();
    expect(screen.getByRole('combobox', { name: 'Projeto' })).toHaveTextContent('carregando…');

    release();
    expect(await heading('Board')).toBeInTheDocument();
  });

  it('falha ao listar mostra "Tentar de novo", que refaz a consulta', async () => {
    const failed = projectsAnswers(FAILURE, 500);
    const app = openAsMember('/p/atlas');

    const alert = await screen.findByRole('alert');
    expect(alert).toHaveTextContent('Não foi possível carregar os projetos');
    expect(alert).toHaveTextContent('Confira sua conexão e tente de novo.');
    expect(
      screen.getByRole('heading', { level: 1, name: 'Falha ao carregar os projetos' }),
    ).toHaveClass('sr-only');
    expect(screen.getByRole('combobox', { name: 'Projeto' })).toHaveTextContent('indisponível');
    expect(failed.count).toBe(4);

    const release = projectsHeld([ATLAS]);
    const retry = screen.getByRole('button', { name: 'Tentar de novo' });
    await app.user.click(retry);
    await waitFor(() => expect(retry).toHaveAttribute('aria-disabled', 'true'));
    expect(retry).toHaveFocus();

    release();
    const title = await heading('Board');
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    await waitFor(() => expect(title).toHaveFocus());
  });

  it('nova tentativa que falha mantém o foco em "Tentar de novo"', async () => {
    projectsAnswers(FAILURE, 500);
    const app = openAsMember('/p/atlas');
    await screen.findByRole('alert');
    const retry = screen.getByRole('button', { name: 'Tentar de novo' });
    // 400 não é repetido: a falha da nova tentativa chega na hora.
    const failed = projectsAnswers(FAILURE, 400);

    await app.user.click(retry);

    await waitFor(() => expect(failed.count).toBe(1));
    await waitFor(() => expect(retry).toHaveAttribute('aria-disabled', 'false'));
    expect(retry).toHaveFocus();
  });

  it.each([
    ['pelo início, que redireciona ao projeto', '/', [ATLAS], 'Board'],
    ['pelo início, sem projeto', '/', [], 'Nenhum projeto ainda'],
    ['num endereço sem projeto', '/p/draco', [ATLAS], 'Projeto não encontrado'],
    ['nos membros', '/equipe/membros', [ATLAS], 'Membros'],
  ])('depois de recuperar %s, o foco vai ao título', async (_case, path, projects, name) => {
    // Os membros aparecem mesmo com os projetos falhando, e consultam a própria lista.
    membersBackend();
    projectsAnswers(FAILURE, 500);
    const app = openAsMember(path);
    await screen.findByRole('alert');

    projectsAnswers(projects);
    await app.user.click(screen.getByRole('button', { name: 'Tentar de novo' }));

    const title = await heading(name);
    await waitFor(() => expect(title).toHaveFocus());
  });

  it('não puxa o foco de quem saiu de "Tentar de novo" durante a tentativa', async () => {
    projectsAnswers(FAILURE, 500);
    const app = openAsMember('/p/atlas');
    await screen.findByRole('alert');
    const release = projectsHeld([ATLAS]);
    await app.user.click(screen.getByRole('button', { name: 'Tentar de novo' }));
    const link = screen.getAllByRole('link')[0]!;
    act(() => link.focus());

    release();

    await heading('Board');
    expect(link).toHaveFocus();
  });

  it('falha ao atualizar mantém a tela e mostra a faixa', async () => {
    const app = openAsMember('/p/atlas');
    await heading('Board');

    projectsAnswers(FAILURE, 500);
    await act(() => app.client.refetchQueries({ queryKey: queryKeys.projects('user-alex') }));

    const alert = await screen.findByRole('alert');
    expect(alert).toHaveTextContent('Não foi possível atualizar os projetos');
    expect(alert).toHaveTextContent(
      'Mostrando os últimos dados carregados. Confira sua conexão e tente de novo.',
    );
    expect(screen.getByRole('heading', { level: 1, name: 'Board' })).toBeInTheDocument();
    expect(screen.getByRole('combobox', { name: 'Projeto' })).toHaveTextContent('atlas');

    projectsAnswers([ATLAS]);
    await app.user.click(screen.getByRole('button', { name: 'Tentar de novo' }));
    await waitFor(() => expect(screen.queryByRole('alert')).not.toBeInTheDocument());
    await waitFor(() =>
      expect(screen.getByRole('heading', { level: 1, name: 'Board' })).toHaveFocus(),
    );
  });

  it('slug desconhecido durante uma atualização mostra carregando, não "não encontrado"', async () => {
    const app = openAsMember('/p/atlas');
    await heading('Board');

    const release = projectsHeld([ATLAS, HYDRA]);
    act(() => {
      void app.client.refetchQueries({ queryKey: queryKeys.projects('user-alex') });
    });
    await act(() => app.router.navigate('/p/hydra'));

    expect(await heading('Projeto')).toBeInTheDocument();
    expect(screen.queryByText('Projeto não encontrado')).not.toBeInTheDocument();

    release();
    expect(await heading('Board')).toBeInTheDocument();
    expect(screen.getByText('~/projetos/hydra')).toBeInTheDocument();
  });
});

describe('projeto que some com a tela aberta', () => {
  const notFound = () => heading('Projeto não encontrado');
  const GONE = { code: 'NOT_FOUND', message: 'Projeto não encontrado.' };

  async function openProject(path: string) {
    const projects = projectsBackend([ATLAS, HYDRA]);
    const board = boardBackend();
    const app = openAsMember(path);
    // As seções do menu só aparecem com o projeto na tela.
    await screen.findByRole('link', { name: 'Histórico', hidden: true });
    /** Outra pessoa arquivou o Atlas, e a lista é consultada de novo. */
    const archive = async () => {
      projects.set([HYDRA]);
      await act(() => app.client.refetchQueries({ queryKey: queryKeys.projects('user-alex') }));
    };
    return { ...app, projects, board, archive };
  }

  async function expectFocusOnTitle() {
    const title = await notFound();
    await waitFor(() => expect(title).toHaveFocus());
    // Um diálogo que fechou junto não pode levar o foco depois.
    await new Promise((resolve) => setTimeout(resolve, 20));
    expect(title).toHaveFocus();
  }

  it('projeto que some com o foco na página leva o foco ao título (card do board)', async () => {
    const app = await openProject('/p/atlas');
    const card = await screen.findByRole('link', { name: 'Vega' });
    act(() => card.focus());

    await app.archive();

    await expectFocusOnTitle();
  });

  it('com o modal aberto, quando o board descobre que o projeto sumiu', async () => {
    const app = await openProject('/p/atlas/ambientes/vega');
    await screen.findByRole('dialog', { name: 'Ambiente Vega' });
    await waitFor(() => expect(screen.getByRole('button', { name: 'Fechar' })).toHaveFocus());

    app.projects.set([HYDRA]);
    app.board.fail(404, GONE);
    await act(() => void window.dispatchEvent(new Event('visibilitychange')));

    await expectFocusOnTitle();
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('projeto que some com o foco na página leva o foco ao título (modal nas configurações)', async () => {
    const app = await openProject('/p/atlas/configuracoes/ambientes');
    await app.user.click(await screen.findByRole('button', { name: 'Novo ambiente' }));
    await screen.findByRole('dialog', { name: 'Novo ambiente' });

    await app.archive();

    await expectFocusOnTitle();
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('com o foco nas seções do menu, que saem junto', async () => {
    // Como depois de recarregar: há uma posição salva. Recuperá-la na montagem fazia o menu e a
    // página redesenharem em momentos separados, e o foco caía no `body`.
    sessionStorage.setItem('react-router-scroll-positions', '{"default":400}');
    const app = await openProject('/p/atlas');
    const section = screen.getByRole('link', { name: 'Histórico' });
    act(() => section.focus());

    await app.archive();

    await expectFocusOnTitle();
  });

  it('não puxa o foco de quem está fora da página', async () => {
    const app = await openProject('/p/atlas');
    const select = screen.getByRole('combobox', { name: 'Projeto' });
    act(() => select.focus());

    await app.archive();

    await notFound();
    expect(select).toHaveFocus();
  });

  it('um endereço que nunca existiu não rouba o foco', async () => {
    openAsMember('/p/draco');

    expect(await notFound()).not.toHaveFocus();
  });
});
