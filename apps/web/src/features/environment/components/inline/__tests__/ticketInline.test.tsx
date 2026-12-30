// O ticket e o status do ticket editados no lugar, em "Ligado a" (história 30).
import type { EnvironmentView } from '@env/shared';
import { act, screen, waitFor, within } from '@testing-library/react';
import { delay } from 'msw';
import { describe, expect, it } from 'vitest';
import { BOARD_HYDRA, BOARD_VEGA, boardBackend } from '../../../../../test/board';
import { membersBackend } from '../../../../../test/members';
import { ATLAS, projectsBackend } from '../../../../../test/projects';
import { MEMBER, meAnswers, renderApp } from '../../../../../test/renderApp';
import { seedSession } from '../../../../../test/session';
import { settingsBackend } from '../../../../../test/settings';
import { ticketsBackend, WITH_TRACKER } from '../../../../../test/tickets';

// A recusa da API quando o gerenciador não tem o ticket escolhido.
const TICKET_NOT_FOUND = 'Este ticket não foi encontrado no gerenciador de tarefas.';

const LINKED: EnvironmentView = {
  ...BOARD_HYDRA,
  ticket: { key: 'AC-88', title: 'Pagamento recorrente', status: 'Em teste', origin: 'tracker' },
};

// O botão do campo fechado, preenchido ou vazio.
const TICKET = /^(Editar ticket:|Adicionar ticket$)/;
const STATUS = /^(Editar status do ticket:|Adicionar status do ticket$)/;

async function open(environment: EnvironmentView) {
  const board = boardBackend([environment]);
  membersBackend();
  settingsBackend({ connections: WITH_TRACKER });
  ticketsBackend();
  seedSession();
  meAnswers(MEMBER);
  projectsBackend([ATLAS]);
  const app = renderApp(`/p/atlas/ambientes/${environment.slug}`);
  const dialog = await screen.findByRole('dialog', { name: `Ambiente ${environment.name}` });
  await within(dialog).findByRole('button', { name: TICKET });
  const heading = () => within(dialog).getByRole('heading', { name: 'Detalhes' });
  /** Sair do campo: um clique em algo que não é controle. */
  const leave = () => app.user.click(heading());
  return { ...app, board, dialog, leave };
}

const button = (name: string) => screen.getByRole('button', { name });
const ticketValue = () => screen.getByRole('button', { name: TICKET });
const statusValue = () => screen.getByRole('button', { name: STATUS });
const queryStatusValue = () => screen.queryByRole('button', { name: STATUS });
const title = () => screen.getByRole('textbox', { name: 'Título' });
const key = () => screen.findByRole('combobox', { name: 'Chave' });

describe('ticket', () => {
  it('abre com a chave em foco e o título, sem botões de salvar', async () => {
    const app = await open(BOARD_HYDRA);

    await app.user.click(ticketValue());

    expect(await key()).toHaveFocus();
    expect(await key()).toHaveValue('AC-88');
    expect(title()).toHaveValue('Pagamento recorrente');
    expect(screen.queryByRole('button', { name: 'Salvar' })).not.toBeInTheDocument();
  });

  it('um ambiente sem ticket abre o editor vazio', async () => {
    const app = await open(BOARD_VEGA);
    expect(ticketValue()).toHaveAccessibleName('Adicionar ticket');
    expect(statusValue()).toHaveTextContent(/^Adicionar status do ticket$/);

    await app.user.click(ticketValue());

    expect(await key()).toHaveValue('');
    expect(title()).toHaveValue('');
  });

  it('só com o título, não está vazio', async () => {
    await open({
      ...BOARD_HYDRA,
      ticket: { key: null, title: 'Filtros novos', status: null, origin: 'manual' },
    });

    expect(ticketValue()).toHaveAccessibleName('Editar ticket: Filtros novos');
  });

  it('só com a chave, não está vazio', async () => {
    await open({
      ...BOARD_HYDRA,
      ticket: { key: 'AC-88', title: null, status: null, origin: 'manual' },
    });

    expect(ticketValue()).toHaveAccessibleName('Editar ticket: AC-88');
  });

  it('escolher na busca salva ligado, na hora', async () => {
    const app = await open(BOARD_VEGA);
    await app.user.click(ticketValue());
    await app.user.type(await key(), 'AC-12');

    await app.user.click(await screen.findByRole('option', { name: /AC-1236/ }));

    await waitFor(() => expect(app.board.edits).toHaveLength(1));
    expect(app.board.edits[0]!.ticket).toEqual({
      key: 'AC-1236',
      title: 'Checkout: cupom de desconto',
      status: 'Em andamento',
      linked: true,
    });
    await waitFor(() => expect(ticketValue()).toHaveFocus());
  });

  it('passar da chave ao título não salva; sair do editor salva os dois', async () => {
    const app = await open(BOARD_VEGA);
    await app.user.click(ticketValue());
    await app.user.type(await key(), 'ac-7');

    await app.user.click(title());
    await act(() => delay(30));
    expect(app.board.edits).toHaveLength(0);
    await app.user.keyboard('Filtros novos');
    await app.leave();

    await waitFor(() => expect(app.board.edits).toHaveLength(1));
    expect(app.board.edits[0]!.ticket).toMatchObject({
      // O texto mantém a caixa digitada.
      key: 'ac-7',
      title: 'Filtros novos',
      linked: false,
    });
  });

  it('o Enter no título salva', async () => {
    const app = await open(BOARD_HYDRA);
    await app.user.click(ticketValue());
    await app.user.clear(title());

    await app.user.type(title(), 'Outro título{Enter}');

    await waitFor(() => expect(ticketValue()).toHaveFocus());
    expect(app.board.edits[0]!.ticket).toMatchObject({ key: 'AC-88', title: 'Outro título' });
  });

  it('o ticket ligado abre sem campos, e "Digitar à mão" mostra os campos para desligar', async () => {
    const app = await open(LINKED);
    await app.user.click(ticketValue());
    expect(screen.queryByRole('textbox', { name: 'Título' })).not.toBeInTheDocument();

    await app.user.click(button('Digitar à mão'));

    expect(await key()).toHaveFocus();
    expect(title()).toHaveValue('Pagamento recorrente');
    await act(() => delay(30));
    expect(app.board.edits).toHaveLength(0);
    await app.leave();
    await waitFor(() => expect(app.board.edits).toHaveLength(1));
    expect(app.board.edits[0]!.ticket).toEqual({
      key: 'AC-88',
      title: 'Pagamento recorrente',
      status: 'Em teste',
      linked: false,
    });
  });

  it('apagar chave e título leva o status junto', async () => {
    const app = await open(BOARD_HYDRA);
    await app.user.click(ticketValue());
    await app.user.clear(await key());
    await app.user.clear(title());

    await app.leave();

    await waitFor(() => expect(ticketValue()).toHaveAccessibleName('Adicionar ticket'));
    expect(statusValue()).toHaveAccessibleName('Adicionar status do ticket');
  });

  it('ligado, abre com o foco em "Digitar à mão", e o Esc desfaz só o campo', async () => {
    const app = await open(LINKED);

    await app.user.click(ticketValue());
    expect(button('Digitar à mão')).toHaveFocus();
    await app.user.keyboard('{Escape}');

    await waitFor(() => expect(ticketValue()).toHaveFocus());
    expect(app.path()).toBe('/p/atlas/ambientes/hydra');
  });

  it('ligado, sair do editor o fecha sem enviar', async () => {
    const app = await open(LINKED);
    await app.user.click(ticketValue());

    await app.leave();

    await waitFor(() =>
      expect(screen.queryByRole('button', { name: 'Digitar à mão' })).not.toBeInTheDocument(),
    );
    expect(app.board.edits).toHaveLength(0);
  });

  it('com a escolha recusada, tentar fechar o modal leva o foco ao editor', async () => {
    const app = await open(BOARD_VEGA);
    app.board.failEdit({ status: 500, body: { code: 'INTERNAL', message: 'Erro interno.' } });
    await app.user.click(ticketValue());
    await app.user.type(await key(), 'AC-12');
    await app.user.click(await screen.findByRole('option', { name: /AC-1236/ }));
    await screen.findByRole('alert');

    await app.user.click(button('Fechar'));

    await waitFor(() => expect(button('Digitar à mão')).toHaveFocus());
  });

  it('um ticket que o gerenciador não tem mostra o erro e mantém o digitado', async () => {
    const app = await open(BOARD_VEGA);
    app.board.failEdit({
      status: 400,
      body: {
        code: 'VALIDATION',
        message: TICKET_NOT_FOUND,
        fields: { 'ticket.key': TICKET_NOT_FOUND },
      },
    });
    await app.user.click(ticketValue());
    await app.user.type(await key(), 'AC-12');

    await app.user.click(await screen.findByRole('option', { name: /AC-1236/ }));

    expect(await screen.findByRole('alert')).toHaveTextContent(TICKET_NOT_FOUND);
    await app.user.click(button('Digitar à mão'));
    expect(await key()).toHaveValue('AC-1236');
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });

  it('o Esc com a busca aberta fecha só a lista; o seguinte desfaz o campo', async () => {
    const app = await open(BOARD_VEGA);
    await app.user.click(ticketValue());
    await app.user.type(await key(), 'AC-12');
    await screen.findAllByRole('option');

    await app.user.keyboard('{Escape}');
    expect(screen.queryByRole('option')).not.toBeInTheDocument();
    expect(await key()).toHaveValue('AC-12');
    await app.user.keyboard('{Escape}');

    await waitFor(() => expect(ticketValue()).toHaveFocus());
    expect(app.board.edits).toHaveLength(0);
  });
});

describe('status do ticket', () => {
  it('sem ligação, edita no lugar', async () => {
    const app = await open(BOARD_HYDRA);
    await app.user.click(statusValue());
    const field = screen.getByRole('textbox', { name: 'Status do ticket' }) as HTMLInputElement;
    expect(field).toHaveFocus();

    await app.user.keyboard('Em revisão{Enter}');

    await waitFor(() => expect(statusValue()).toHaveFocus());
    expect(app.board.edits[0]!.ticket).toMatchObject({ key: 'AC-88', status: 'Em revisão' });
    expect(statusValue()).toHaveAccessibleName(/Em revisão/);
  });

  it('um ambiente sem status abre o campo vazio', async () => {
    const app = await open(BOARD_VEGA);

    await app.user.click(statusValue());

    expect(screen.getByRole('textbox', { name: 'Status do ticket' })).toHaveValue('');
  });

  it('ligado e sem status, não convida a adicionar', async () => {
    const app = await open({ ...LINKED, ticket: { ...LINKED.ticket!, status: null } });

    expect(queryStatusValue()).not.toBeInTheDocument();
    const note = within(app.dialog).getByText('Vem do gerenciador de tarefas.');
    expect(note.closest('dd')).toHaveTextContent('Não informado');
  });

  it('ligado ao gerenciador, é só leitura e diz de onde vem', async () => {
    const app = await open(LINKED);

    expect(queryStatusValue()).not.toBeInTheDocument();
    expect(within(app.dialog).getByText('Vem do gerenciador de tarefas.')).toBeInTheDocument();
  });
});
