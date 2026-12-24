// A branch e a data de deploy de cada serviço editadas no lugar, na tabela (história 30).
import type { EnvironmentView } from '@env/shared';
import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { BOARD_HYDRA, boardBackend, boardServices, SERVICE_BATCH } from '../../../../test/board';
import { membersBackend } from '../../../../test/members';
import { ATLAS, projectsBackend } from '../../../../test/projects';
import { MEMBER, meAnswers, renderApp } from '../../../../test/renderApp';
import { seedSession } from '../../../../test/session';
import { fromLocalInput, toLocalInput } from '../../../../lib/tempo';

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

const button = (name: string) => screen.getByRole('button', { name });
const queryButton = (name: string) => screen.queryByRole('button', { name });
const branchValue = () => button('Editar branch de batch');
const dateValue = () => button('Editar data de deploy de batch');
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
    expect(branchValue()).toHaveAccessibleDescription('feat/AC-90');
    expect(within(row()).getAllByRole('cell')).toHaveLength(3);
  });

  it('apagar a branch limpa a data, que deixa de ser editável', async () => {
    const app = await open();
    await app.user.click(branchValue());
    await app.user.clear(branchInput());

    await app.user.keyboard('{Enter}');

    await waitFor(() => expect(branchValue()).toHaveAccessibleDescription(/Não informado/));
    expect(app.sent().branch).toBeNull();
    expect(queryButton('Editar data de deploy de batch')).not.toBeInTheDocument();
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
    expect(queryButton('Editar data de deploy de batch')).not.toBeInTheDocument();

    await app.user.click(branchValue());

    expect(branchInput()).toHaveValue('');
  });
});

describe('data de deploy', () => {
  it('mostra e grava no horário local', async () => {
    const app = await open();

    await app.user.click(dateValue());
    expect(dateInput()).toHaveFocus();
    expect(dateInput()).toHaveValue(toLocalInput(DEPLOYED));
    fireEvent.change(dateInput(), { target: { value: '2026-11-28T10:30' } });
    await app.user.keyboard('{Enter}');

    await waitFor(() => expect(dateValue()).toHaveFocus());
    expect(app.sent().deployedAt).toBe(fromLocalInput('2026-11-28T10:30'));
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
