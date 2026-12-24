// O formulário de editar as informações do ambiente, pelo app inteiro: abrir o modal, apertar
// "Editar", preencher e salvar. A API é a de mentira de `test/board.ts`, que valida o corpo com o
// schema de verdade e confere a `version`.
import { USE_NEEDS_DEV, type EnvironmentView } from '@env/shared';
import { focusManager, onlineManager } from '@tanstack/react-query';
import { act, fireEvent, screen, waitFor, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  BOARD_HYDRA,
  BOARD_VEGA,
  boardBackend,
  SERVICE_BATCH,
  SERVICE_SERVER,
  SERVICE_UI,
} from '../../../test/board';
import { membersBackend } from '../../../test/members';
import { ATLAS, projectsBackend } from '../../../test/projects';
import { MEMBER, meAnswers, renderApp } from '../../../test/renderApp';
import { seedSession } from '../../../test/session';

const FAILURE = { code: 'INTERNAL', message: 'Erro interno.' };
const TOO_LONG = 'A chave do ticket pode ter no máximo 40 caracteres.';

afterEach(() => {
  act(() => {
    onlineManager.setOnline(true);
    focusManager.setFocused(undefined);
  });
});

const envModal = (name: string) => screen.findByRole('dialog', { name: `Ambiente ${name}` });
const editButton = () => screen.getByRole('button', { name: 'Editar' });
const saveButton = () => screen.getByRole('button', { name: 'Salvar alterações' });
// Dev e QA têm lista de sugestões: para o leitor de tela são caixas de combinação.
const field = (name: string) =>
  screen.getByRole(name === 'Dev' || name === 'QA' ? 'combobox' : 'textbox', { name });
const service = (name: string) => screen.getByRole('group', { name });
const branch = (name: string) => within(service(name)).getByRole('textbox', { name: 'Branch' });
const deploy = (name: string) => within(service(name)).getByLabelText('Deploy (horário local)');

/** Abre o modal do ambiente e o formulário de editar. */
async function openEdit(environment: EnvironmentView = BOARD_HYDRA, path?: string) {
  const board = boardBackend([environment]);
  membersBackend();
  seedSession();
  meAnswers(MEMBER);
  projectsBackend([ATLAS]);
  const app = renderApp(path ?? `/p/atlas/ambientes/${environment.slug}`);
  const dialog = await envModal(environment.name);
  if (!path) await app.user.click(await within(dialog).findByRole('button', { name: 'Editar' }));
  await screen.findByRole('form', { name: `Editar informações de ${environment.name}` });
  const address = () => app.router.state.location.pathname + app.router.state.location.search;
  return { ...app, board, dialog, address };
}

/** O que o `useBoard` faz ao voltar para a aba. */
const focusTab = () => act(() => void window.dispatchEvent(new Event('visibilitychange')));

describe('abrir o formulário', () => {
  it('projeto sem serviços diz onde cadastrá-los, sem link (sair perderia a edição)', async () => {
    await openEdit({ ...BOARD_VEGA, services: [], mainServiceId: null, consistency: null });

    const form = screen.getByRole('form', { name: 'Editar informações de Vega' });
    expect(within(form).getByText(/^Nenhum serviço cadastrado\./)).toHaveTextContent(
      'Nenhum serviço cadastrado. Cadastre os serviços em Configurações > Serviços.',
    );
    expect(within(form).queryByRole('link')).not.toBeInTheDocument();
  });

  it('abre preenchido com os dados atuais', async () => {
    await openEdit(BOARD_HYDRA);

    expect(screen.getByRole('radio', { name: 'Em uso' })).toBeChecked();
    expect(field('Chave')).toHaveValue('AC-88');
    expect(field('Título')).toHaveValue('Pagamento recorrente');
    expect(field('Status do ticket')).toHaveValue('Em teste');
    expect(field('Dev')).toHaveValue('Caio F.');
    expect(field('QA')).toHaveValue('Marina T.');
    expect(branch('ui')).toHaveValue('feat/AC-88-recorrencia');
    expect(branch('batch')).toHaveValue('main');
    // 09:00 em UTC, no horário de Brasília.
    expect(deploy('ui')).toHaveValue('2026-11-29T06:00');
  });

  it('ticket e pessoas vazios ficam em branco, e serviço sem branch fica sem data', async () => {
    await openEdit(BOARD_VEGA);

    expect(screen.getByRole('radio', { name: 'Livre' })).toBeChecked();
    for (const name of ['Chave', 'Título', 'Status do ticket', 'Dev', 'QA']) {
      expect(field(name)).toHaveValue('');
    }
    expect(branch('ui')).toHaveValue('main');
  });

  it('o foco vai ao chip de uso marcado', async () => {
    await openEdit(BOARD_HYDRA);

    await waitFor(() => expect(screen.getByRole('radio', { name: 'Em uso' })).toHaveFocus());
  });

  it('em ambiente reservado, avisa que só o uso por baixo é editado', async () => {
    const temp = { ...BOARD_HYDRA, status: 'reservado' as const };
    await openEdit(temp);

    expect(screen.getByText('Este ambiente está reservado.')).toBeInTheDocument();
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });
});

describe('Dev e QA', () => {
  it('sugerem os membros num combobox e aceitam texto livre', async () => {
    const app = await openEdit(BOARD_VEGA);

    expect(field('Dev')).toHaveAttribute('aria-expanded', 'false');
    await app.user.click(field('Dev'));
    const options = await screen.findAllByRole('option');
    expect(options.map((option) => option.textContent)).toEqual([
      'Alex Souza',
      'Bruno Lima',
      'Carla Nunes',
    ]);
    expect(field('Dev')).toHaveAttribute('aria-expanded', 'true');

    await app.user.type(field('Dev'), 'Pessoa Sem Conta');
    expect(screen.queryByRole('option')).not.toBeInTheDocument();
    await app.user.click(saveButton());

    await waitFor(() => expect(app.board.edits).toHaveLength(1));
    expect(app.board.edits[0]!.devName).toBe('Pessoa Sem Conta');
  });

  it('filtra pelo texto e escolhe com o teclado, sem enviar o formulário', async () => {
    const app = await openEdit(BOARD_VEGA);

    await app.user.type(field('QA'), 'lima');
    expect(screen.getAllByRole('option').map((option) => option.textContent)).toEqual([
      'Bruno Lima',
    ]);

    await app.user.keyboard('{ArrowDown}');
    expect(field('QA')).toHaveAttribute('aria-activedescendant', screen.getByRole('option').id);
    await app.user.keyboard('{Enter}');

    expect(field('QA')).toHaveValue('Bruno Lima');
    expect(screen.queryByRole('option')).not.toBeInTheDocument();
    expect(app.board.edits).toHaveLength(0);
    await app.user.click(saveButton());
    await waitFor(() => expect(app.board.edits).toHaveLength(1));
    expect(app.board.edits[0]!.qaName).toBe('Bruno Lima');
  });

  it('escolhe uma sugestão com o clique', async () => {
    const app = await openEdit(BOARD_VEGA);

    await app.user.type(field('Dev'), 'carla');
    await app.user.click(await screen.findByRole('option', { name: 'Carla Nunes' }));

    expect(field('Dev')).toHaveValue('Carla Nunes');
    expect(field('Dev')).toHaveFocus();
  });
});

describe('salvar', () => {
  it('manda a version da abertura e o corpo completo, e mostra o resultado', async () => {
    const app = await openEdit(BOARD_VEGA);

    await app.user.click(screen.getByRole('radio', { name: 'Em uso' }));
    // Livre para em uso exige Dev.
    await app.user.type(field('Dev'), 'Maria');
    await app.user.type(field('Chave'), 'AC-12');
    await app.user.type(field('Título'), 'Filtros novos');
    await app.user.clear(branch('ui'));
    await app.user.type(branch('ui'), 'feat/AC-12');
    await app.user.click(saveButton());

    await waitFor(() => expect(app.board.edits).toHaveLength(1));
    expect(app.board.edits[0]).toEqual({
      version: 1,
      usage: 'in_use',
      ticket: { key: 'AC-12', title: 'Filtros novos', status: null, linked: false },
      devName: 'Maria',
      qaName: null,
      services: [
        { serviceId: SERVICE_UI, branch: 'feat/AC-12', deployedAt: '2026-11-27T12:00:00.000Z' },
        { serviceId: SERVICE_SERVER, branch: 'main', deployedAt: '2026-11-27T12:00:00.000Z' },
        { serviceId: SERVICE_BATCH, branch: 'master', deployedAt: '2026-11-27T12:00:00.000Z' },
      ],
    });

    // Volta ao detalhe, com o dado novo, o status anunciado e o foco em "Editar".
    await waitFor(() => expect(editButton()).toHaveFocus());
    expect(screen.queryByRole('form')).not.toBeInTheDocument();
    expect(await screen.findByText('Ambiente salvo.')).toBeInTheDocument();
    expect(
      within(screen.getByRole('dialog')).getByText('Status:', { selector: 'span' }).closest('button'),
    ).toHaveTextContent('Status: Em uso');
    expect(within(screen.getByRole('dialog')).getByText('AC-12')).toBeInTheDocument();
    expect(app.address()).toBe('/p/atlas/ambientes/vega');
    // O card atrás do modal mudou de coluna.
    const emUso = screen.getByRole('region', { name: 'Em uso', hidden: true });
    expect(within(emUso).getByRole('link', { name: 'Vega', hidden: true })).toBeInTheDocument();
  });

  it('a data digitada em horário local vai em UTC no corpo', async () => {
    const app = await openEdit(BOARD_HYDRA);

    fireEvent.change(deploy('ui'), { target: { value: '2026-11-30T10:30' } });
    await app.user.click(saveButton());

    await waitFor(() => expect(app.board.edits).toHaveLength(1));
    expect(app.board.edits[0]!.services[0]!.deployedAt).toBe('2026-11-30T13:30:00.000Z');
  });

  it('o texto mantém a caixa digitada', async () => {
    const app = await openEdit(BOARD_VEGA);

    await app.user.type(field('Dev'), 'maria da Silva');
    await app.user.type(field('Chave'), 'ac-12');
    await app.user.click(saveButton());

    await waitFor(() => expect(app.board.edits).toHaveLength(1));
    expect(app.board.edits[0]!.devName).toBe('maria da Silva');
    expect(app.board.edits[0]!.ticket.key).toBe('ac-12');
  });

  it('enviar duas vezes manda um pedido só, e o botão não perde o foco', async () => {
    const app = await openEdit(BOARD_VEGA);
    const release = app.board.holdEdit();
    await app.user.type(field('Dev'), 'Maria');

    await app.user.click(saveButton());
    await waitFor(() => expect(app.board.edits).toHaveLength(1));
    await app.user.click(saveButton());

    expect(saveButton()).toHaveAttribute('aria-disabled', 'true');
    expect(saveButton()).toHaveFocus();
    expect(screen.getByText('Salvando o ambiente…')).toBeInTheDocument();
    release();
    await waitFor(() => expect(editButton()).toBeInTheDocument());
    expect(app.board.edits).toHaveLength(1);
  });

  it('sem nenhuma alteração, salvar fecha o formulário', async () => {
    const app = await openEdit(BOARD_VEGA);

    await app.user.click(saveButton());

    await waitFor(() => expect(editButton()).toHaveFocus());
    expect(screen.getByText('Ambiente salvo.')).toBeInTheDocument();
  });
});

describe('a atualização automática', () => {
  it('não sobrescreve o formulário aberto; salvar manda a version da abertura', async () => {
    const app = await openEdit(BOARD_VEGA);
    await app.user.type(field('Título'), 'Meu título');

    // Outra pessoa salvou: o board agora tem outra version e outro título.
    app.board.set([
      {
        ...BOARD_VEGA,
        version: 2,
        ticket: { key: 'AC-1', title: 'Do servidor', status: null, origin: 'manual' },
      },
    ]);
    focusTab();
    await waitFor(() => expect(app.board.slugs.length).toBeGreaterThan(1));

    expect(field('Título')).toHaveValue('Meu título');
    expect(field('Chave')).toHaveValue('');
    await app.user.click(saveButton());
    await waitFor(() => expect(app.board.edits).toHaveLength(1));
    expect(app.board.edits[0]!.version).toBe(1);
  });
});

describe('cancelar', () => {
  it('descarta, volta ao detalhe com o foco em "Editar", e reabrir mostra os dados salvos', async () => {
    const app = await openEdit(BOARD_VEGA);
    await app.user.type(field('Dev'), 'Maria');

    await app.user.click(screen.getByRole('button', { name: 'Cancelar' }));

    // Sem pergunta: o botão descarta de uma vez.
    expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument();
    await waitFor(() => expect(editButton()).toHaveFocus());
    expect(app.board.edits).toHaveLength(0);
    expect(app.address()).toBe('/p/atlas/ambientes/vega');
    await app.user.click(editButton());
    expect(await screen.findByRole('combobox', { name: 'Dev' })).toHaveValue('');
  });
});

describe('conflito', () => {
  async function conflict() {
    const app = await openEdit(BOARD_VEGA);
    await app.user.type(field('Dev'), 'Maria');
    // Outra pessoa salvou antes: o servidor está na version 2, com um Dev novo.
    app.board.set([{ ...BOARD_VEGA, version: 2, dev: { name: 'Sofia N.', origin: 'manual' } }]);
    await app.user.click(saveButton());
    await screen.findByText('Outra pessoa alterou este ambiente');
    return app;
  }

  it('mostra o aviso com "Recarregar", mantém o digitado e leva o foco ao botão', async () => {
    await conflict();

    expect(field('Dev')).toHaveValue('Maria');
    expect(screen.getByRole('button', { name: 'Recarregar' })).toHaveFocus();
    expect(screen.getByRole('alert')).toHaveTextContent('Nada foi salvo.');
  });

  it('"Recarregar" busca o board e coloca os valores do servidor, com a nova version', async () => {
    const app = await conflict();

    await app.user.click(screen.getByRole('button', { name: 'Recarregar' }));

    await waitFor(() => expect(field('Dev')).toHaveValue('Sofia N.'));
    expect(screen.queryByText('Outra pessoa alterou este ambiente')).not.toBeInTheDocument();
    await waitFor(() => expect(screen.getByRole('radio', { name: 'Livre' })).toHaveFocus());
    await app.user.type(field('QA'), 'Lia');
    await app.user.click(saveButton());
    await waitFor(() => expect(app.board.edits).toHaveLength(2));
    expect(app.board.edits[1]!.version).toBe(2);
  });

  it('"Cancelar" com o aviso aberto descarta', async () => {
    const app = await conflict();

    await app.user.click(screen.getByRole('button', { name: 'Cancelar' }));

    await waitFor(() => expect(editButton()).toHaveFocus());
    expect(screen.queryByText('Outra pessoa alterou este ambiente')).not.toBeInTheDocument();
  });
});

describe('erros', () => {
  it('o erro de campo do servidor aparece no campo, que recebe o foco', async () => {
    const app = await openEdit(BOARD_VEGA);
    app.board.failEdit({
      status: 400,
      body: { code: 'VALIDATION', message: 'Dados inválidos.', fields: { 'ticket.key': TOO_LONG } },
    });
    await app.user.type(field('Chave'), 'AC-1');

    await app.user.click(saveButton());

    expect(await screen.findByText(TOO_LONG)).toBeInTheDocument();
    expect(field('Chave')).toHaveAttribute('aria-invalid', 'true');
    expect(field('Chave')).toHaveFocus();
    expect(field('Chave')).toHaveValue('AC-1');
  });

  it('passar para "em uso" sem Dev: o erro aparece no campo do Dev, sem chamar a API', async () => {
    const app = await openEdit(BOARD_VEGA);
    await app.user.click(screen.getByRole('radio', { name: 'Em uso' }));

    await app.user.click(saveButton());

    expect(await screen.findByText(USE_NEEDS_DEV)).toBeInTheDocument();
    expect(field('Dev')).toHaveAttribute('aria-invalid', 'true');
    expect(field('Dev')).toHaveFocus();
    expect(app.board.edits).toHaveLength(0);
  });

  it('já em uso sem Dev: editar outro campo não pede o Dev', async () => {
    const app = await openEdit({ ...BOARD_HYDRA, dev: null });
    await app.user.type(field('QA'), 'Marina');

    await app.user.click(saveButton());

    await waitFor(() => expect(app.board.edits).toHaveLength(1));
    expect(screen.queryByText(USE_NEEDS_DEV)).not.toBeInTheDocument();
  });

  it('o Dev preenchido deixa passar para "em uso"', async () => {
    const app = await openEdit(BOARD_VEGA);
    await app.user.click(screen.getByRole('radio', { name: 'Em uso' }));
    await app.user.type(field('Dev'), 'Maria');

    await app.user.click(saveButton());

    await waitFor(() => expect(app.board.edits).toHaveLength(1));
    expect(app.board.edits[0]).toMatchObject({ usage: 'in_use', devName: 'Maria' });
  });

  it('passar para "em uso" sem Dev, mas a API recusa (o ambiente mudou por fora): o erro aparece no campo do Dev', async () => {
    const app = await openEdit(BOARD_VEGA);
    app.board.failEdit({
      status: 400,
      body: { code: 'VALIDATION', message: USE_NEEDS_DEV, fields: { devName: USE_NEEDS_DEV } },
    });
    await app.user.click(screen.getByRole('radio', { name: 'Em uso' }));

    await app.user.click(saveButton());

    expect(await screen.findByText(USE_NEEDS_DEV)).toBeInTheDocument();
    expect(field('Dev')).toHaveAttribute('aria-invalid', 'true');
    expect(field('Dev')).toHaveFocus();
  });

  it('o erro do cliente aparece no campo sem chamar a API', async () => {
    const app = await openEdit(BOARD_VEGA);

    fireEvent.change(field('Chave'), { target: { value: 'A'.repeat(41) } });
    await app.user.click(saveButton());

    expect(await screen.findByText(TOO_LONG)).toBeInTheDocument();
    expect(field('Chave')).toHaveFocus();
    expect(app.board.edits).toHaveLength(0);
  });

  // Repetir às cegas não é o convite: a alteração pode ter sido gravada.
  it('sem resposta no prazo, a faixa avisa que pode ter sido salvo', async () => {
    const app = await openEdit(BOARD_VEGA);
    app.board.holdEdit();
    await app.user.type(field('Dev'), 'Maria');
    vi.useFakeTimers();

    fireEvent.click(saveButton());
    await vi.advanceTimersByTimeAsync(30_000);
    vi.useRealTimers();

    const banner = await screen.findByRole('alert');
    expect(banner).toHaveTextContent('A resposta demorou demais.');
    expect(banner).toHaveTextContent('a alteração pode ter sido feita.');
    expect(field('Dev')).toHaveValue('Maria');
  });

  it('a falha geral aparece na faixa e mantém o digitado', async () => {
    const app = await openEdit(BOARD_VEGA);
    app.board.failEdit({ status: 500, body: FAILURE });
    await app.user.type(field('Dev'), 'Maria');

    await app.user.click(saveButton());

    const banner = await screen.findByRole('alert');
    expect(banner).toHaveTextContent('Não foi possível salvar o ambiente');
    expect(banner).toHaveTextContent('O que você digitou foi mantido.');
    expect(field('Dev')).toHaveValue('Maria');
    expect(saveButton()).toHaveFocus();
    // Tentar de novo é salvar de novo.
    app.board.failEdit(null);
    await app.user.click(saveButton());
    await waitFor(() => expect(editButton()).toBeInTheDocument());
  });
});
