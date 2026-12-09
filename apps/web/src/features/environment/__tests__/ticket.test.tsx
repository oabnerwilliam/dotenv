// A busca de ticket na edição do ambiente: o ticket ligado aparece no lugar dos campos.
import type { EnvironmentView } from '@env/shared';
import { screen, waitFor, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { BOARD_HYDRA, BOARD_VEGA, boardBackend } from '../../../test/board';
import { membersBackend } from '../../../test/members';
import { ATLAS, projectsBackend } from '../../../test/projects';
import { MEMBER, meAnswers, renderApp } from '../../../test/renderApp';
import { seedSession } from '../../../test/session';
import { settingsBackend } from '../../../test/settings';
import { ticketsBackend, WITH_TRACKER } from '../../../test/tickets';

const LINKED: EnvironmentView = {
  ...BOARD_HYDRA,
  ticket: { key: 'AC-88', title: 'Pagamento recorrente', status: 'Em teste', origin: 'tracker' },
};

async function openEdit(environment: EnvironmentView) {
  const board = boardBackend([environment]);
  membersBackend();
  settingsBackend({ connections: WITH_TRACKER });
  ticketsBackend();
  seedSession();
  meAnswers(MEMBER);
  projectsBackend([ATLAS]);
  const app = renderApp(`/p/atlas/ambientes/${environment.slug}`);
  const dialog = await screen.findByRole('dialog', { name: `Ambiente ${environment.name}` });
  await app.user.click(await within(dialog).findByRole('button', { name: 'Editar' }));
  const form = await screen.findByRole('form', {
    name: `Editar informações de ${environment.name}`,
  });
  return { ...app, board, form };
}

const save = () => screen.getByRole('button', { name: 'Salvar alterações' });

describe('ticket na edição', () => {
  it('ticket que segue o gerenciador abre ligado, sem campos de título e status', async () => {
    const { form } = await openEdit(LINKED);

    const group = within(form).getByRole('group', { name: 'Ticket' });
    expect(within(group).getByText('AC-88')).toBeInTheDocument();
    expect(within(group).getByText('Em teste')).toBeInTheDocument();
    expect(within(group).getByText('Pagamento recorrente')).toBeInTheDocument();
    expect(within(form).queryByRole('textbox', { name: 'Título' })).toBeNull();
    expect(within(form).queryByRole('textbox', { name: 'Status do ticket' })).toBeNull();
  });

  it('"Digitar à mão" mostra os campos com os valores e salva como manual', async () => {
    const app = await openEdit(LINKED);

    await app.user.click(within(app.form).getByRole('button', { name: 'Digitar à mão' }));
    expect(within(app.form).getByRole('combobox', { name: 'Chave' })).toHaveFocus();
    expect(within(app.form).getByRole('textbox', { name: 'Título' })).toHaveValue(
      'Pagamento recorrente',
    );
    await app.user.click(save());

    await waitFor(() => expect(app.board.edits).toHaveLength(1));
    expect(app.board.edits[0]!.ticket).toEqual({
      key: 'AC-88',
      title: 'Pagamento recorrente',
      status: 'Em teste',
      linked: false,
    });
  });

  it('escolher na busca liga o ticket e manda o status da plataforma', async () => {
    const app = await openEdit(BOARD_VEGA);

    await app.user.type(await within(app.form).findByRole('combobox', { name: 'Chave' }), 'AC-12');
    await app.user.click(await within(app.form).findByRole('option', { name: /AC-1236/ }));
    expect(within(app.form).getByRole('group', { name: 'Ticket' })).toBeInTheDocument();
    await app.user.click(save());

    await waitFor(() => expect(app.board.edits).toHaveLength(1));
    expect(app.board.edits[0]!.ticket).toEqual({
      key: 'AC-1236',
      title: 'Checkout: cupom de desconto',
      status: 'Em andamento',
      linked: true,
    });
  });
});
