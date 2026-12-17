// Bloquear e desbloquear pelo app: do modal do ambiente até o board atualizado.
import type { BlockInput, EnvironmentView, UnblockInput } from '@env/shared';
import { act, screen, waitFor, within } from '@testing-library/react';
import { http, HttpResponse } from 'msw';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  BOARD_HOMOLOG,
  BOARD_HYDRA,
  BOARD_TEMP,
  BOARD_VEGA,
  boardBackend,
  GENERATED_AT,
} from '../../../test/board';
import { ATLAS, projectsBackend } from '../../../test/projects';
import { MEMBER, meAnswers, renderApp } from '../../../test/renderApp';
import { server } from '../../../test/server';
import { seedSession } from '../../../test/session';
import { DEFAULT_RULES, settingsBackend } from '../../../test/settings';

const BASE = 'http://localhost:3333/projects/:project/environments/:env';
const BLOCK_ID = BOARD_HOMOLOG.block?.id as string;

// Uma API que aceita bloquear e desbloquear, e anota o que recebeu.
function blockBackend(environments: EnvironmentView[]) {
  const board = boardBackend(environments);
  const calls = { block: [] as BlockInput[], unblock: [] as UnblockInput[] };
  let failure: { status: number; body: object } | null = null;
  server.use(
    http.post(`${BASE}/block`, async ({ request }) => {
      calls.block.push((await request.json()) as BlockInput);
      if (failure) return HttpResponse.json(failure.body, { status: failure.status });
      const saved: EnvironmentView = {
        ...BOARD_VEGA,
        status: 'bloqueado',
        statusSince: GENERATED_AT,
        block: {
          id: BLOCK_ID,
          by: { userId: 'u1', name: 'Alex Souza', avatarUrl: null },
          reason: calls.block.at(-1)?.reason ?? 'other',
          description: calls.block.at(-1)?.description ?? '',
          forecast: calls.block.at(-1)?.forecast ?? null,
          createdAt: GENERATED_AT,
        },
      };
      board.set(environments.map((env) => (env.id === saved.id ? saved : env)));
      return HttpResponse.json(saved, { status: 201 });
    }),
    http.post(`${BASE}/unblock`, async ({ request }) => {
      calls.unblock.push((await request.json()) as UnblockInput);
      if (failure) return HttpResponse.json(failure.body, { status: failure.status });
      const saved: EnvironmentView = { ...BOARD_HOMOLOG, status: 'livre', block: null };
      board.set(environments.map((env) => (env.id === saved.id ? saved : env)));
      return HttpResponse.json(saved);
    }),
  );
  return {
    calls,
    fail(next: typeof failure) {
      failure = next;
    },
  };
}

function openAt(path: string, me: object = MEMBER) {
  seedSession();
  meAnswers(me);
  projectsBackend([ATLAS]);
  settingsBackend({ rules: DEFAULT_RULES });
  return renderApp(path);
}

const modal = (name: string) => screen.findByRole('dialog', { name });

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date(GENERATED_AT));
});
afterEach(() => {
  vi.useRealTimers();
  act(() => void 0);
});

const buttons = () =>
  within(screen.getByRole('dialog', { name: /^Ambiente / }))
    .getAllByRole('button')
    .map((button) => button.textContent?.replace(/^>\s*/, '').trim())
    .filter((name) =>
      ['Reservar', 'Liberar', 'Bloquear', 'Desbloquear', 'Editar'].includes(name ?? ''),
    );

describe('ações do modal do ambiente, por status', () => {
  it.each([
    ['livre', BOARD_VEGA, 'vega', ['Reservar', 'Editar', 'Bloquear']],
    ['reservado', BOARD_TEMP, 'temp', ['Liberar', 'Editar', 'Bloquear']],
    ['em uso', BOARD_HYDRA, 'hydra', ['Liberar', 'Editar', 'Bloquear']],
    ['bloqueado', BOARD_HOMOLOG, 'homolog', ['Desbloquear', 'Editar']],
  ])('%s', async (_status, environment, slug, expected) => {
    blockBackend([environment]);
    openAt(`/p/atlas/ambientes/${slug}`);

    await screen.findByRole('dialog', { name: /^Ambiente / });
    expect(buttons()).toEqual(expected);
  });
});

describe('bloquear', () => {
  it('envia motivo, descrição e previsão, fecha o modal e o card mostra o bloqueio', async () => {
    const api = blockBackend([BOARD_VEGA]);
    const app = openAt('/p/atlas/ambientes/vega');
    await app.user.click(await screen.findByRole('button', { name: 'Bloquear' }));
    const dialog = await modal('Bloquear Vega');
    expect(app.router.state.location.search).toBe('?acao=bloquear');

    await app.user.click(within(dialog).getByRole('combobox', { name: 'Motivo' }));
    await app.user.click(await screen.findByRole('option', { name: 'Deploy quebrado' }));
    await app.user.type(within(dialog).getByLabelText('Descrição'), '  Build vermelho  ');
    await app.user.type(within(dialog).getByLabelText(/Previsão/), '2026-11-29T18:00');
    await app.user.click(within(dialog).getByRole('button', { name: /Bloquear ambiente/ }));

    await waitFor(() => expect(screen.queryByRole('dialog', { name: 'Bloquear Vega' })).toBeNull());
    expect(api.calls.block).toEqual([
      {
        reason: 'broken_deploy',
        description: 'Build vermelho',
        forecast: new Date('2026-11-29T18:00').toISOString(),
      },
    ]);
    expect(app.router.state.location.search).toBe('');
    // O modal agora oferece desbloquear, não bloquear, e o aviso mostra a descrição.
    expect(await screen.findByRole('button', { name: 'Desbloquear' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Bloquear' })).toBeNull();
    expect(screen.getAllByText('Build vermelho').length).toBeGreaterThan(0);
  });

  it('sem previsão, envia null; o motivo padrão é Migração de banco', async () => {
    const api = blockBackend([BOARD_VEGA]);
    const app = openAt('/p/atlas/ambientes/vega?acao=bloquear');
    const dialog = await modal('Bloquear Vega');

    await app.user.type(within(dialog).getByLabelText('Descrição'), 'Migrando');
    await app.user.click(within(dialog).getByRole('button', { name: /Bloquear ambiente/ }));

    await waitFor(() => expect(api.calls.block).toHaveLength(1));
    expect(api.calls.block[0]).toEqual({
      reason: 'db_migration',
      description: 'Migrando',
      forecast: null,
    });
  });

  it('a descrição é obrigatória: erro no campo e nada é enviado', async () => {
    const api = blockBackend([BOARD_VEGA]);
    const app = openAt('/p/atlas/ambientes/vega?acao=bloquear');
    const dialog = await modal('Bloquear Vega');

    await app.user.type(within(dialog).getByLabelText('Descrição'), '   ');
    await app.user.click(within(dialog).getByRole('button', { name: /Bloquear ambiente/ }));

    expect(await within(dialog).findByText('Descreva o bloqueio.')).toBeInTheDocument();
    expect(within(dialog).getByLabelText('Descrição')).toHaveAccessibleDescription(
      /Descreva o bloqueio\./,
    );
    expect(within(dialog).getByLabelText('Descrição')).toHaveFocus();
    expect(api.calls.block).toHaveLength(0);
  });

  it('o modal avisa o que acontece, sem oferecer avisar pessoas', async () => {
    blockBackend([BOARD_HYDRA]);
    openAt('/p/atlas/ambientes/hydra?acao=bloquear');
    const dialog = await modal('Bloquear Hydra');

    expect(
      within(dialog).getByText(/O uso fica por baixo e volta quando você desbloquear/),
    ).toBeInTheDocument();
    expect(within(dialog).queryByRole('switch')).toBeNull();
  });

  it('clique duplo envia uma vez só', async () => {
    const api = blockBackend([BOARD_VEGA]);
    const app = openAt('/p/atlas/ambientes/vega?acao=bloquear');
    const dialog = await modal('Bloquear Vega');
    await app.user.type(within(dialog).getByLabelText('Descrição'), 'Migrando');

    await app.user.dblClick(within(dialog).getByRole('button', { name: /Bloquear ambiente/ }));

    await waitFor(() => expect(api.calls.block).toHaveLength(1));
  });

  it('o ambiente mudou enquanto decidia: fecha o modal e avisa', async () => {
    const api = blockBackend([BOARD_VEGA]);
    api.fail({ status: 409, body: { code: 'STATE_CHANGED', message: 'O ambiente mudou.' } });
    const app = openAt('/p/atlas/ambientes/vega?acao=bloquear');
    const dialog = await modal('Bloquear Vega');
    await app.user.type(within(dialog).getByLabelText('Descrição'), 'Migrando');

    await app.user.click(within(dialog).getByRole('button', { name: /Bloquear ambiente/ }));

    await waitFor(() => expect(screen.queryByRole('dialog', { name: 'Bloquear Vega' })).toBeNull());
    expect(screen.getByText('O ambiente mudou enquanto você decidia.')).toBeInTheDocument();
  });

  it('?acao=bloquear num ambiente já bloqueado não abre o modal e avisa', async () => {
    blockBackend([BOARD_HOMOLOG]);
    openAt('/p/atlas/ambientes/homolog?acao=bloquear');

    await screen.findByRole('dialog', { name: 'Ambiente Homolog' });
    await waitFor(() =>
      expect(screen.getByText('O ambiente mudou enquanto você decidia.')).toBeInTheDocument(),
    );
    expect(screen.queryByRole('dialog', { name: 'Bloquear Homolog' })).toBeNull();
  });
});

describe('desbloquear', () => {
  it('em um clique, sem modal, e o ambiente volta ao status por baixo', async () => {
    const api = blockBackend([BOARD_HOMOLOG]);
    const app = openAt('/p/atlas/ambientes/homolog');

    await app.user.click(await screen.findByRole('button', { name: 'Desbloquear' }));

    await waitFor(() => expect(api.calls.unblock).toEqual([{ expectedBlockId: BLOCK_ID }]));
    expect(await screen.findByRole('button', { name: 'Reservar' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Desbloquear' })).toBeNull();
    expect(screen.queryByRole('dialog', { name: /Desbloquear/ })).toBeNull();
  });

  it('clique duplo envia uma vez só', async () => {
    const api = blockBackend([BOARD_HOMOLOG]);
    const app = openAt('/p/atlas/ambientes/homolog');

    await app.user.dblClick(await screen.findByRole('button', { name: 'Desbloquear' }));

    await waitFor(() => expect(api.calls.unblock).toHaveLength(1));
  });

  it('o bloqueio mudou enquanto decidia: atualiza e avisa', async () => {
    const api = blockBackend([BOARD_HOMOLOG]);
    api.fail({ status: 409, body: { code: 'STATE_CHANGED', message: 'O ambiente mudou.' } });
    const app = openAt('/p/atlas/ambientes/homolog');

    await app.user.click(await screen.findByRole('button', { name: 'Desbloquear' }));

    expect(await screen.findByText('O ambiente mudou enquanto você decidia.')).toBeInTheDocument();
    // Depois do 409 o botão volta a valer, para tentar com o que a tela mostra agora.
    expect(screen.getByRole('button', { name: 'Desbloquear' })).not.toHaveAttribute(
      'aria-disabled',
      'true',
    );
  });
});
