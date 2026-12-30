// O uso (Livre ou Em uso) trocado pelo status, na lateral do modal (história 30).
import { USE_NEEDS_DEV, type EnvironmentView } from '@env/shared';
import { act, screen, waitFor, within } from '@testing-library/react';
import { delay } from 'msw';
import { describe, expect, it } from 'vitest';
import {
  BOARD_HOMOLOG,
  BOARD_HYDRA,
  BOARD_TEMP,
  BOARD_VEGA,
  boardBackend,
} from '../../../../../test/board';
import { membersBackend } from '../../../../../test/members';
import { ATLAS, projectsBackend } from '../../../../../test/projects';
import { MEMBER, meAnswers, renderApp } from '../../../../../test/renderApp';
import { seedSession } from '../../../../../test/session';

async function open(environment: EnvironmentView = BOARD_HYDRA) {
  const board = boardBackend([environment]);
  membersBackend();
  seedSession();
  meAnswers(MEMBER);
  projectsBackend([ATLAS]);
  const app = renderApp(`/p/atlas/ambientes/${environment.slug}`);
  const dialog = await screen.findByRole('dialog', { name: `Ambiente ${environment.name}` });
  const trigger = await within(dialog).findByRole('button', { name: /^Editar uso:/ });
  return { ...app, board, dialog, trigger };
}

const option = (name: 'Livre' | 'Em uso') => screen.getByRole('menuitemradio', { name });

describe('o status que troca o uso', () => {
  it('é um botão que diz o status atual e abre um menu com o uso marcado', async () => {
    const app = await open();
    expect(app.trigger).toHaveAccessibleName('Editar uso: Em uso');

    await app.user.click(app.trigger);

    expect(screen.getByRole('menu', { name: 'Uso' })).toBeInTheDocument();
    expect(option('Em uso')).toHaveAttribute('aria-checked', 'true');
    expect(option('Livre')).toHaveAttribute('aria-checked', 'false');
  });

  it('pelo teclado, passa a Livre sem apagar ticket, Dev e QA', async () => {
    const app = await open();
    app.trigger.focus();

    await app.user.keyboard('{Enter}');
    await app.user.keyboard('{Home}{Enter}');

    await waitFor(() => expect(app.trigger).toHaveAccessibleName('Editar uso: Livre'));
    expect(app.board.edits).toHaveLength(1);
    expect(app.board.edits[0]).toMatchObject({
      usage: 'free',
      ticket: { key: 'AC-88', title: 'Pagamento recorrente' },
      devName: 'Caio F.',
      qaName: 'Marina T.',
    });
    expect(app.trigger).toHaveFocus();
    expect(screen.getByText('Ambiente salvo.')).toBeInTheDocument();
  });

  it('escolher o que já vale não envia nada', async () => {
    const app = await open();
    await app.user.click(app.trigger);

    await app.user.click(option('Em uso'));

    await act(() => delay(20));
    expect(app.board.edits).toHaveLength(0);
  });

  it('livre para em uso sem Dev avisa e não envia', async () => {
    const app = await open(BOARD_VEGA);
    await app.user.click(app.trigger);

    await app.user.click(option('Em uso'));

    expect(await screen.findByRole('alert')).toHaveTextContent(USE_NEEDS_DEV);
    expect(app.board.edits).toHaveLength(0);
    expect(app.trigger).toHaveAccessibleName('Editar uso: Livre');
  });

  it('o Dev digitado ainda aberto é gravado antes, e o uso vai em seguida', async () => {
    const app = await open(BOARD_VEGA);
    await app.user.click(screen.getByRole('button', { name: 'Adicionar Dev' }));
    await app.user.keyboard('Lia');

    await app.user.click(app.trigger);
    await app.user.click(option('Em uso'));

    await waitFor(() => expect(app.trigger).toHaveAccessibleName('Editar uso: Em uso'));
    expect(app.board.edits.map(({ usage, devName }) => [usage, devName])).toEqual([
      ['free', 'Lia'],
      ['in_use', 'Lia'],
    ]);
  });

  it.each([
    [BOARD_TEMP, 'Este ambiente está reservado.', 'da reserva', 'Reservado'],
    [BOARD_HOMOLOG, 'Este ambiente está bloqueado.', 'do bloqueio', 'Bloqueado'],
  ])('%#: avisa que muda só o uso por baixo, e o status fica', async (environment, ...texts) => {
    const [strong, under, status] = texts;
    const app = await open({ ...environment, dev: { name: 'Sofia N.', origin: 'manual' } });
    await app.user.click(app.trigger);
    expect(screen.getByRole('menu', { name: 'Uso' })).toHaveAccessibleDescription(
      `${strong} Aqui você muda só o uso que fica por baixo ${under}; o status continua ${status}.`,
    );

    await app.user.click(option('Em uso'));

    await waitFor(() => expect(app.board.edits.map((edit) => edit.usage)).toEqual(['in_use']));
    expect(app.trigger).toHaveAccessibleName(`Editar uso: ${status}`);
  });

  it('o Esc fecha só o menu', async () => {
    const app = await open();
    await app.user.click(app.trigger);

    await app.user.keyboard('{Escape}');

    expect(screen.queryByRole('menu')).not.toBeInTheDocument();
    expect(app.path()).toBe('/p/atlas/ambientes/hydra');
    await waitFor(() => expect(app.trigger).toHaveFocus());
  });

  it('a recusa que chega depois de o ambiente mudar continua na tela', async () => {
    // Na tela ainda há Dev; no servidor outra pessoa o tirou, e a versão subiu.
    const stale = { ...BOARD_VEGA, dev: { name: 'Sofia N.', origin: 'manual' as const } };
    const app = await open(stale);
    app.board.set([{ ...BOARD_VEGA, version: stale.version + 1 }]);
    await app.user.click(app.trigger);

    await app.user.click(option('Em uso'));

    expect(await screen.findByRole('alert')).toHaveTextContent(USE_NEEDS_DEV);
  });

  it('a recusa que o Dev desfez não volta quando ele é apagado de novo', async () => {
    const app = await open(BOARD_VEGA);
    const dev = () => screen.getByRole('button', { name: /^(Editar Dev:|Adicionar Dev$)/ });
    await app.user.click(app.trigger);
    await app.user.click(option('Em uso'));
    await screen.findByRole('alert');

    await app.user.click(dev());
    await app.user.keyboard('Lia{Enter}');
    await waitFor(() => expect(screen.queryByRole('alert')).not.toBeInTheDocument());
    await app.user.click(dev());
    await app.user.clear(screen.getByRole('combobox', { name: 'Dev' }));
    await app.user.keyboard('{Enter}');

    await waitFor(() => expect(dev()).toHaveAccessibleName('Adicionar Dev'));
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });

  it('o envio recusado avisa embaixo do status', async () => {
    const app = await open();
    app.board.failEdit({ status: 500, body: { code: 'INTERNAL', message: 'Erro interno.' } });
    await app.user.click(app.trigger);

    await app.user.click(option('Livre'));

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Não foi possível salvar. Confira sua conexão e tente de novo.',
    );
    expect(app.trigger).toHaveAccessibleName('Editar uso: Em uso');
  });
});
