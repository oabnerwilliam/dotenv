// O campo que se edita no lugar (história 30), pelo app inteiro, com Dev e QA.
import { USE_NEEDS_DEV, type EnvironmentView } from '@env/shared';
import { act, screen, waitFor, within } from '@testing-library/react';
import { delay, http, HttpResponse } from 'msw';
import { describe, expect, it } from 'vitest';
import { BOARD_HYDRA, BOARD_TEMP, BOARD_VEGA, boardBackend } from '../../../../../test/board';
import { membersBackend } from '../../../../../test/members';
import { ATLAS, projectsBackend } from '../../../../../test/projects';
import { MEMBER, meAnswers, renderApp } from '../../../../../test/renderApp';
import { server } from '../../../../../test/server';
import { seedSession } from '../../../../../test/session';

const ENVIRONMENT_URL = 'http://localhost:3333/projects/:project/environments/:env';
const FAILURE = { status: 500, body: { code: 'INTERNAL', message: 'Erro interno.' } };
const SAVE_FAILED = 'Não foi possível salvar. Confira sua conexão e tente de novo.';

async function open(environment: EnvironmentView = BOARD_HYDRA) {
  const board = boardBackend([environment]);
  membersBackend();
  seedSession();
  meAnswers(MEMBER);
  projectsBackend([ATLAS]);
  const app = renderApp(`/p/atlas/ambientes/${environment.slug}`);
  const dialog = await screen.findByRole('dialog', { name: `Ambiente ${environment.name}` });
  await within(dialog).findByRole('button', { name: /^(Editar Dev:|Adicionar Dev$)/ });
  return { ...app, board, dialog };
}

/** O botão do campo fechado, preenchido ou vazio. */
const value = (name: 'Dev' | 'QA') =>
  screen.getByRole('button', { name: new RegExp(`^(Editar ${name}:|Adicionar ${name}$)`) });
const input = (name: 'Dev' | 'QA') => screen.getByRole('combobox', { name });
const queryInput = (name: 'Dev' | 'QA') => screen.queryByRole('combobox', { name });
const button = (name: string) => screen.getByRole('button', { name });
const options = () => screen.queryAllByRole('option').map((option) => option.textContent);

/** Uma rota de ação que anota o corpo recebido e devolve o ambiente como está. */
function actionRoute(path: string, environment: EnvironmentView) {
  const bodies: unknown[] = [];
  server.use(
    http.post(`${ENVIRONMENT_URL}/${path}`, async ({ request }) => {
      bodies.push(await request.json());
      return HttpResponse.json(environment);
    }),
  );
  return bodies;
}

describe('abrir', () => {
  it('o valor é um botão com o nome do campo e o que está gravado', async () => {
    await open();

    expect(value('Dev')).toHaveAccessibleName(/Caio F\./);
    expect(queryInput('Dev')).not.toBeInTheDocument();
  });

  it('o clique abre com o foco no campo, o texto selecionado e todos os membros', async () => {
    const app = await open();

    await app.user.click(value('Dev'));

    const field = input('Dev') as HTMLInputElement;
    expect(field).toHaveFocus();
    expect(field).toHaveValue('Caio F.');
    expect(field.selectionEnd).toBe('Caio F.'.length);
    await waitFor(() => expect(options()).toEqual(['Alex Souza', 'Bruno Lima', 'Carla Nunes']));
    expect(screen.queryByRole('button', { name: 'Salvar' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Cancelar' })).not.toBeInTheDocument();
  });

  it('o Enter no valor também abre, e um campo vazio também', async () => {
    const app = await open(BOARD_VEGA);

    value('QA').focus();
    await app.user.keyboard('{Enter}');

    expect(input('QA')).toHaveFocus();
    expect(input('QA')).toHaveValue('');
  });

  it('sem valor, o botão convida a adicionar, sem travessão', async () => {
    const app = await open(BOARD_VEGA);

    const empty = button('Adicionar Dev');

    expect(empty).toHaveTextContent(/^Adicionar Dev$/);
    expect(empty.closest('dd')).not.toHaveTextContent(/—|Não informado/);
    await app.user.click(empty);
    expect(input('Dev')).toHaveFocus();
  });

  it('apagar o valor volta ao convite, com o foco nele', async () => {
    const app = await open();
    await app.user.click(value('Dev'));
    await app.user.clear(input('Dev'));

    await app.user.keyboard('{Enter}');

    await waitFor(() => expect(button('Adicionar Dev')).toHaveFocus());
    expect(app.board.edits[0]!.devName).toBeFalsy();
  });
});

describe('salvar', () => {
  it('o Enter salva, devolve o foco ao valor e anuncia', async () => {
    const app = await open();
    await app.user.click(value('Dev'));

    await app.user.keyboard('Lia Prado{Enter}');

    await waitFor(() => expect(value('Dev')).toHaveFocus());
    expect(app.board.edits).toHaveLength(1);
    expect(app.board.edits[0]!.devName).toBe('Lia Prado');
    expect(value('Dev')).toHaveAccessibleName(/Lia Prado/);
    expect(screen.getByText('Ambiente salvo.')).toBeInTheDocument();
  });

  it('clicar fora salva, sem tirar o foco de onde a pessoa foi', async () => {
    const app = await open();
    await app.user.click(value('Dev'));
    await app.user.keyboard('Lia Prado');

    await app.user.click(within(app.dialog).getByRole('heading', { name: 'Detalhes' }));

    await waitFor(() => expect(queryInput('Dev')).not.toBeInTheDocument());
    expect(app.board.edits[0]!.devName).toBe('Lia Prado');
    expect(value('Dev')).not.toHaveFocus();
  });

  it('espera o botão do mouse soltar, para a tela não andar debaixo do clique', async () => {
    const app = await open();
    await app.user.click(value('Dev'));
    await app.user.keyboard('Lia Prado');
    const heading = within(app.dialog).getByRole('heading', { name: 'Detalhes' });

    await app.user.pointer({ keys: '[MouseLeft>]', target: heading });
    await act(() => delay(30));
    expect(app.board.edits).toHaveLength(0);
    await app.user.pointer({ keys: '[/MouseLeft]', target: heading });

    await waitFor(() => expect(app.board.edits).toHaveLength(1));
  });

  it('escolher um membro com o clique salva na hora', async () => {
    const app = await open();
    await app.user.click(value('Dev'));

    await app.user.click(await screen.findByRole('option', { name: 'Carla Nunes' }));

    await waitFor(() => expect(app.board.edits).toHaveLength(1));
    expect(app.board.edits[0]!.devName).toBe('Carla Nunes');
    await waitFor(() => expect(value('Dev')).toHaveFocus());
  });

  it('escolher com o teclado salva uma vez só', async () => {
    const app = await open(BOARD_VEGA);
    await app.user.click(value('QA'));
    await app.user.keyboard('lima');

    expect(options()).toEqual(['Bruno Lima']);
    await app.user.keyboard('{ArrowDown}');
    expect(input('QA')).toHaveAttribute('aria-activedescendant', screen.getByRole('option').id);
    await app.user.keyboard('{Enter}');

    await waitFor(() => expect(value('QA')).toHaveFocus());
    expect(app.board.edits).toHaveLength(1);
    expect(app.board.edits[0]!.qaName).toBe('Bruno Lima');
  });

  it('sem alteração, sair do campo não envia nada', async () => {
    const app = await open();
    await app.user.click(value('Dev'));

    await app.user.click(within(app.dialog).getByRole('heading', { name: 'Detalhes' }));

    await waitFor(() => expect(queryInput('Dev')).not.toBeInTheDocument());
    expect(app.board.edits).toHaveLength(0);
  });

  it('enquanto envia, diz "Salvando…" e não manda o pedido duas vezes', async () => {
    const app = await open();
    const release = app.board.holdEdit();
    await app.user.click(value('Dev'));

    await app.user.keyboard('Lia{Enter}{Enter}');

    expect(screen.getByText('Salvando…')).toBeInTheDocument();
    expect(screen.getByText('Salvando o ambiente…')).toBeInTheDocument();
    release();
    await waitFor(() => expect(value('Dev')).toBeInTheDocument());
    expect(app.board.edits).toHaveLength(1);
  });

  it('um deploy que chega durante a digitação não vira disputa', async () => {
    const app = await open();
    await app.user.click(value('Dev'));
    await app.user.keyboard('Lia');
    app.board.set([{ ...BOARD_HYDRA, version: 7, lastDeployAt: '2026-11-29T11:00:00.000Z' }]);
    act(() => void window.dispatchEvent(new Event('visibilitychange')));
    await waitFor(() => expect(app.board.slugs.length).toBeGreaterThan(1));
    await act(() => delay(20));

    // O que foi digitado não é sobrescrito pelo board que chegou.
    expect(input('Dev')).toHaveValue('Lia');
    await app.user.keyboard('{Enter}');

    await waitFor(() => expect(value('Dev')).toHaveAccessibleName(/Lia/));
    expect(app.board.edits.map((edit) => edit.version)).toEqual([7]);
  });

  it('já em uso sem Dev, gravar outro campo não pede o Dev', async () => {
    const app = await open({ ...BOARD_HYDRA, dev: null });
    await app.user.click(value('QA'));

    await app.user.keyboard('Lia{Enter}');

    await waitFor(() => expect(app.board.edits).toHaveLength(1));
    expect(screen.queryByText(USE_NEEDS_DEV)).not.toBeInTheDocument();
  });
});

describe('Esc', () => {
  it('fecha a lista, depois desfaz o campo e só então fecha o modal', async () => {
    const app = await open();
    await app.user.click(value('Dev'));
    await app.user.keyboard('a');
    expect(await screen.findAllByRole('option')).not.toHaveLength(0);

    await app.user.keyboard('{Escape}');
    expect(options()).toEqual([]);
    expect(input('Dev')).toHaveFocus();

    await app.user.keyboard('{Escape}');
    expect(queryInput('Dev')).not.toBeInTheDocument();
    await waitFor(() => expect(value('Dev')).toHaveFocus());
    expect(app.board.edits).toHaveLength(0);
    expect(value('Dev')).toHaveAccessibleName(/Caio F\./);

    await app.user.keyboard('{Escape}');
    await waitFor(() => expect(app.path()).toBe('/p/atlas'));
  });
});

describe('falha', () => {
  async function failed() {
    const app = await open();
    app.board.failEdit(FAILURE);
    await app.user.click(value('Dev'));
    await app.user.keyboard('Lia{Enter}');
    await screen.findByText(SAVE_FAILED);
    return app;
  }

  it('mantém o editor com o digitado, marcado como inválido', async () => {
    await failed();

    expect(input('Dev')).toHaveValue('Lia');
    expect(input('Dev')).toHaveAttribute('aria-invalid', 'true');
    expect(button('Tentar de novo')).toBeInTheDocument();
    expect(screen.getByRole('alert')).toHaveTextContent(SAVE_FAILED);
  });

  it('"Tentar de novo" envia outra vez', async () => {
    const app = await failed();
    app.board.failEdit(null);

    await app.user.click(button('Tentar de novo'));

    await waitFor(() => expect(value('Dev')).toHaveFocus());
    expect(app.board.edits).toHaveLength(2);
    expect(value('Dev')).toHaveAccessibleName(/Lia/);
  });

  it('"Descartar" volta ao valor gravado', async () => {
    const app = await failed();

    await app.user.click(button('Descartar'));

    await waitFor(() => expect(value('Dev')).toHaveFocus());
    expect(value('Dev')).toHaveAccessibleName(/Caio F\./);
    expect(app.board.edits).toHaveLength(1);
  });

  it('sair do campo sem mexer nele não reenvia', async () => {
    const app = await failed();

    await app.user.click(within(app.dialog).getByRole('heading', { name: 'Detalhes' }));
    await act(() => delay(20));

    expect(input('Dev')).toHaveValue('Lia');
    expect(app.board.edits).toHaveLength(1);
  });
});

describe('outra pessoa mudou o mesmo campo', () => {
  const rafa = { ...BOARD_HYDRA, version: 2, dev: { name: 'Rafa S.', origin: 'manual' as const } };

  async function taken() {
    const app = await open();
    await app.user.click(value('Dev'));
    await app.user.keyboard('Lia');
    app.board.set([rafa]);
    await app.user.keyboard('{Enter}');
    await screen.findByText(/Outra pessoa mudou este campo\./);
    return app;
  }

  it('avisa com o valor atual, sem sobrescrever', async () => {
    const app = await taken();

    expect(screen.getByText(/Outra pessoa mudou este campo\./)).toHaveTextContent(
      'Outra pessoa mudou este campo. Agora está Rafa S.',
    );
    expect(input('Dev')).toHaveValue('Lia');
    // O único envio foi o recusado pela versão.
    expect(app.board.edits.map((edit) => edit.version)).toEqual([1]);
  });

  it('"Salvar o meu" grava o digitado por cima', async () => {
    const app = await taken();

    await app.user.click(button('Salvar o meu'));

    await waitFor(() => expect(value('Dev')).toHaveAccessibleName(/Lia/));
    expect(app.board.edits.at(-1)).toMatchObject({ version: 2, devName: 'Lia' });
  });

  it('"Manter o atual" descarta o digitado', async () => {
    const app = await taken();

    await app.user.click(button('Manter o atual'));

    await waitFor(() => expect(value('Dev')).toHaveFocus());
    expect(value('Dev')).toHaveAccessibleName(/Rafa S\./);
    expect(app.board.edits).toHaveLength(1);
  });
});

describe('fechar o modal com um campo alterado', () => {
  it('salva antes e fecha', async () => {
    const app = await open();
    await app.user.click(value('Dev'));
    await app.user.keyboard('Lia');

    await app.user.click(button('Fechar'));

    await waitFor(() => expect(app.path()).toBe('/p/atlas'));
    expect(app.board.edits.map((edit) => edit.devName)).toEqual(['Lia']);
  });

  it('com o envio recusado, continua aberto com o erro, no campo', async () => {
    const app = await open();
    app.board.failEdit(FAILURE);
    await app.user.click(value('Dev'));
    await app.user.keyboard('Lia');

    await app.user.click(button('Fechar'));

    await screen.findByText(SAVE_FAILED);
    await waitFor(() => expect(input('Dev')).toHaveFocus());
    expect(app.path()).toBe('/p/atlas/ambientes/hydra');
    // Pedir de novo continua sem fechar.
    await app.user.click(button('Fechar'));
    await act(() => delay(30));
    expect(app.path()).toBe('/p/atlas/ambientes/hydra');
  });

  it('com um valor inválido, também fica aberto', async () => {
    const app = await open();
    await app.user.click(value('Dev'));
    await app.user.clear(input('Dev'));
    await app.user.paste('A'.repeat(81));

    await app.user.click(button('Fechar'));

    await screen.findByText('O nome do Dev pode ter no máximo 80 caracteres.');
    expect(app.path()).toBe('/p/atlas/ambientes/hydra');
    expect(app.board.edits).toHaveLength(0);
  });
});

describe('os botões que conferem a versão salvam o campo antes', () => {
  it('"Usar" salva o Dev digitado e usa com a versão nova, num clique', async () => {
    const app = await open(BOARD_VEGA);
    const uses = actionRoute('use', BOARD_VEGA);
    await app.user.click(value('Dev'));
    await app.user.keyboard('Lia');

    await app.user.click(button('Usar'));

    await waitFor(() => expect(uses).toEqual([{ expectedReservationId: null, version: 2 }]));
    expect(app.board.edits.map((edit) => edit.devName)).toEqual(['Lia']);
    expect(screen.queryByText(USE_NEEDS_DEV)).not.toBeInTheDocument();
  });

  it('se o campo não salva, "Usar" não é pedido', async () => {
    const app = await open(BOARD_VEGA);
    const uses = actionRoute('use', BOARD_VEGA);
    app.board.failEdit(FAILURE);
    await app.user.click(value('Dev'));
    await app.user.keyboard('Lia');

    await app.user.click(button('Usar'));

    await screen.findByText(SAVE_FAILED);
    await act(() => delay(30));
    expect(uses).toEqual([]);
    // O botão volta a valer depois que o campo se resolve.
    app.board.failEdit(null);
    await app.user.click(button('Tentar de novo'));
    await waitFor(() => expect(value('Dev')).toBeInTheDocument());
    await app.user.click(button('Usar'));
    await waitFor(() => expect(uses).toHaveLength(1));
  });

  it('"Restaurar" o Dev também salva o campo aberto antes', async () => {
    const detected = { ...BOARD_HYDRA, devDetected: 'Rafa S.' };
    const app = await open(detected);
    const restores = actionRoute('dev/restore', detected);
    await app.user.click(value('QA'));
    await app.user.keyboard('Lia');

    await app.user.click(button('Restaurar o Dev do ticket'));

    await waitFor(() => expect(restores).toEqual([{ version: 2 }]));
    expect(app.board.edits.map((edit) => edit.qaName)).toEqual(['Lia']);
  });

  it('"Está em uso", no aviso de deploy, também salva antes', async () => {
    // Reservado pela própria pessoa (`u1`), com um deploy depois da reserva.
    const reserved: EnvironmentView = {
      ...BOARD_TEMP,
      reservation: {
        ...BOARD_TEMP.reservation!,
        by: { userId: 'u1', name: 'Alex Souza', avatarUrl: null },
      },
      reservedDeployAt: '2026-11-29T11:00:00.000Z',
    };
    const app = await open(reserved);
    const uses = actionRoute('use', reserved);
    await app.user.click(value('QA'));
    await app.user.keyboard('Lia');

    await app.user.click(button('Está em uso'));

    await waitFor(() => expect(uses).toEqual([{ expectedReservationId: 'r1', version: 2 }]));
    expect(app.board.edits.map((edit) => edit.qaName)).toEqual(['Lia']);
  });

  it('"Liberar" abre o modal depois de salvar, e leva a versão que ficou', async () => {
    const app = await open();
    const releases = actionRoute('release', BOARD_HYDRA);
    const release = app.board.holdEdit();
    await app.user.click(value('Dev'));
    await app.user.keyboard('Lia');

    await app.user.click(button('Liberar'));
    expect(screen.queryByRole('dialog', { name: /^Liberar/ })).not.toBeInTheDocument();
    release();

    const modal = await screen.findByRole('dialog', { name: /^Liberar/ });
    await app.user.click(within(modal).getByRole('button', { name: /Liberar ambiente/ }));
    await waitFor(() => expect(releases).toEqual([expect.objectContaining({ version: 2 })]));
  });

  it('na falha, a lista de sugestões não cobre a mensagem; voltar a digitar a reabre', async () => {
    const app = await open();
    app.board.failEdit({ status: 500, body: { code: 'INTERNAL', message: 'Erro interno.' } });
    await app.user.click(value('Dev'));
    await app.user.keyboard('Bru');
    expect(screen.getByRole('option', { name: 'Bruno Lima' })).toBeInTheDocument();

    await app.user.keyboard('{Enter}');

    await screen.findByRole('alert');
    expect(screen.queryByRole('option')).not.toBeInTheDocument();
    await app.user.keyboard('{Backspace}');
    expect(screen.getByRole('option', { name: 'Bruno Lima' })).toBeInTheDocument();
  });
});
