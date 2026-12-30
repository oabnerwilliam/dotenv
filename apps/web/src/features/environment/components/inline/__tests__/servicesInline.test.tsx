// A branch e a data de deploy de cada serviço editadas no lugar, na tabela (história 30).
import type { EnvironmentView } from '@env/shared';
import { act, fireEvent, screen, waitFor, within } from '@testing-library/react';
import { delay } from 'msw';
import { describe, expect, it } from 'vitest';
import { BOARD_HYDRA, boardBackend, boardServices, SERVICE_BATCH } from '../../../../../test/board';
import { membersBackend } from '../../../../../test/members';
import { ATLAS, projectsBackend } from '../../../../../test/projects';
import { MEMBER, meAnswers, renderApp } from '../../../../../test/renderApp';
import { seedSession } from '../../../../../test/session';

const DEPLOYED = '2026-11-29T09:00:00.000Z';

async function open(environment: EnvironmentView = BOARD_HYDRA) {
  const board = boardBackend([environment]);
  membersBackend();
  seedSession();
  meAnswers(MEMBER);
  projectsBackend([ATLAS]);
  const app = renderApp(`/p/atlas/ambientes/${environment.slug}`);
  const dialog = await screen.findByRole('dialog', { name: `Ambiente ${environment.name}` });
  const table = await within(dialog).findByRole('table', { name: 'Serviços do ambiente' });
  /** O serviço `batch` como foi no corpo do último envio. */
  const sent = () =>
    board.edits.at(-1)!.services.find((service) => service.serviceId === SERVICE_BATCH)!;
  return { ...app, board, dialog, table, sent };
}

// O botão do campo fechado, preenchido ou vazio.
const BRANCH = /^(Editar branch de batch:|Adicionar branch de batch$)/;
const DATE = /^(Editar data de deploy de batch:|Adicionar data de deploy de batch$)/;
const branchValue = () => screen.getByRole('button', { name: BRANCH });
const dateValue = () => screen.getByRole('button', { name: DATE });
const queryDateValue = () => screen.queryByRole('button', { name: DATE });
const branchInput = () => screen.getByRole('textbox', { name: 'Branch de batch' });
const dateInput = () =>
  screen.getByLabelText('Deploy de batch (horário local)') as HTMLInputElement;
const row = () => screen.getByRole('rowheader', { name: 'batch' }).closest('tr')!;

describe('branch', () => {
  it('o editor ocupa as colunas da linha, e diz o que acontece com a data', async () => {
    const app = await open();

    await app.user.click(branchValue());

    expect(branchInput()).toHaveFocus();
    expect(branchInput()).toHaveValue('main');
    expect(branchInput()).toHaveAccessibleDescription(
      'Sem mudar a data, o deploy vale agora. Apagar a branch limpa a data.',
    );
    expect(branchInput().closest('td')).toHaveAttribute('colspan', '3');
    expect(within(row()).getAllByRole('cell')).toHaveLength(1);
  });

  it('salva só a branch, com a data como estava: é a API que põe o deploy como agora', async () => {
    const app = await open();
    await app.user.click(branchValue());

    await app.user.keyboard('feat/AC-90{Enter}');

    await waitFor(() => expect(branchValue()).toHaveFocus());
    expect(app.sent()).toEqual({
      serviceId: SERVICE_BATCH,
      branch: 'feat/AC-90',
      deployedAt: DEPLOYED,
    });
    expect(app.board.edits[0]!.services).toHaveLength(3);
    expect(branchValue()).toHaveAccessibleName(/feat\/AC-90$/);
    expect(within(row()).getAllByRole('cell')).toHaveLength(3);
  });

  it('clicar num texto do próprio editor não é sair do campo', async () => {
    const app = await open();
    await app.user.click(branchValue());
    await app.user.keyboard('feat/AC-9');

    await app.user.click(screen.getByText(/^Sem mudar a data/));
    await act(() => delay(30));

    expect(app.board.edits).toHaveLength(0);
    expect(branchInput()).toHaveFocus();
  });

  it('apagar a branch limpa a data, que deixa de ser editável', async () => {
    const app = await open();
    await app.user.click(branchValue());
    await app.user.clear(branchInput());

    await app.user.keyboard('{Enter}');

    await waitFor(() => expect(branchValue()).toHaveAccessibleName('Adicionar branch de batch'));
    expect(app.sent().branch).toBeNull();
    expect(queryDateValue()).not.toBeInTheDocument();
  });

  it('o Esc desfaz e a linha volta inteira', async () => {
    const app = await open();
    await app.user.click(branchValue());
    await app.user.keyboard('outra');

    await app.user.keyboard('{Escape}');

    await waitFor(() => expect(branchValue()).toHaveFocus());
    expect(app.board.edits).toHaveLength(0);
    expect(within(row()).getAllByRole('cell')).toHaveLength(3);
  });

  it('um serviço sem branch abre o campo vazio e não tem data para editar', async () => {
    const app = await open({
      ...BOARD_HYDRA,
      services: boardServices(['main', 'main', null]),
    });
    expect(queryDateValue()).not.toBeInTheDocument();
    expect(branchValue()).toHaveAccessibleName('Adicionar branch de batch');
    // Sem branch, a data não se edita: fica o travessão.
    expect(within(row()).getByText('Não informado')).toBeInTheDocument();

    await app.user.click(branchValue());

    expect(branchInput()).toHaveValue('');
  });
});

describe('data de deploy', () => {
  it('com branch e sem data, convida a adicionar', async () => {
    const app = await open({
      ...BOARD_HYDRA,
      services: boardServices(['main', 'main', 'main'], null),
    });

    expect(dateValue()).toHaveAccessibleName('Adicionar data de deploy de batch');
    expect(dateValue()).toHaveTextContent(/^Adicionar data de deploy de batch$/);
    await app.user.click(dateValue());

    expect(dateInput()).toHaveFocus();
    expect(dateInput()).toHaveValue('');
  });

  it('mostra e grava no horário local', async () => {
    const app = await open();

    await app.user.click(dateValue());
    expect(dateInput()).toHaveFocus();
    // 09:00 em UTC, no horário de Brasília.
    expect(dateInput()).toHaveValue('2026-11-29T06:00');
    fireEvent.change(dateInput(), { target: { value: '2026-11-28T10:30' } });
    await app.user.keyboard('{Enter}');

    await waitFor(() => expect(dateValue()).toHaveFocus());
    expect(app.sent().deployedAt).toBe('2026-11-28T13:30:00.000Z');
    expect(app.sent().branch).toBe('main');
  });

  it('sem mexer, não envia nada', async () => {
    const app = await open();
    await app.user.click(dateValue());

    await app.user.click(within(app.dialog).getByRole('heading', { name: 'Detalhes' }));

    await waitFor(() => expect(dateValue()).toBeInTheDocument());
    expect(app.board.edits).toHaveLength(0);
  });

  it('uma data pela metade não apaga a gravada', async () => {
    const app = await open();
    await app.user.click(dateValue());
    fireEvent.change(dateInput(), { target: { value: '' } });
    // O navegador marca assim o campo com partes em branco.
    Object.defineProperty(dateInput(), 'validity', { value: { badInput: true } });

    await app.user.keyboard('{Enter}');

    expect(await screen.findByRole('alert')).toHaveTextContent('Complete a data e a hora.');
    expect(app.board.edits).toHaveLength(0);
  });
});
