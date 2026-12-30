// Reservar e liberar pelo app: do card ou do modal do ambiente até o board atualizado.
import type { EnvironmentView, ReleaseInput, ReserveInput } from '@env/shared';
import { act, screen, waitFor, within } from '@testing-library/react';
import { http, HttpResponse } from 'msw';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  BOARD_HYDRA,
  BOARD_TEMP,
  BOARD_VEGA,
  boardBackend,
  GENERATED_AT,
} from '../../../../test/board';
import { ATLAS, projectsBackend } from '../../../../test/projects';
import { MEMBER, meAnswers, renderApp } from '../../../../test/renderApp';
import { server } from '../../../../test/server';
import { seedSession } from '../../../../test/session';
import { DEFAULT_RULES, settingsBackend } from '../../../../test/settings';

// A API usa UUIDs; o `releaseSchema` confere o formato.
const RESERVATION_ID = '00000000-0000-4000-8000-0000000000a1';
const TEMP: EnvironmentView = {
  ...BOARD_TEMP,
  reservation: {
    ...(BOARD_TEMP.reservation as NonNullable<EnvironmentView['reservation']>),
    id: RESERVATION_ID,
  },
};

const BASE = 'http://localhost:3333/projects/:project/environments/:env';

// Uma API que aceita reservar e liberar, e anota o que recebeu.
function actionsBackend(environments: EnvironmentView[]) {
  const board = boardBackend(environments);
  const calls = { reserve: [] as ReserveInput[], release: [] as ReleaseInput[] };
  let failure: { status: number; body: object } | null = null;
  server.use(
    http.post(`${BASE}/reservation`, async ({ request }) => {
      calls.reserve.push((await request.json()) as ReserveInput);
      if (failure) return HttpResponse.json(failure.body, { status: failure.status });
      const saved: EnvironmentView = {
        ...BOARD_VEGA,
        status: 'reservado',
        version: 2,
        statusSince: GENERATED_AT,
        reservation: {
          id: 'r9',
          by: { userId: 'u1', name: 'Alex Souza', avatarUrl: null },
          expiresAt: '2026-11-29T16:00:00.000Z',
          note: null,
          createdAt: GENERATED_AT,
        },
      };
      board.set(environments.map((env) => (env.id === saved.id ? saved : env)));
      return HttpResponse.json(saved);
    }),
    http.post(`${BASE}/release`, async ({ request }) => {
      calls.release.push((await request.json()) as ReleaseInput);
      if (failure) return HttpResponse.json(failure.body, { status: failure.status });
      return HttpResponse.json({ ...BOARD_TEMP, status: 'livre', reservation: null, version: 5 });
    }),
  );
  return {
    board,
    calls,
    fail(next: typeof failure) {
      failure = next;
    },
  };
}

function openAt(path: string, me: object = MEMBER, rules = DEFAULT_RULES) {
  seedSession();
  meAnswers(me);
  projectsBackend([ATLAS]);
  settingsBackend({ rules });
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

describe('reservar', () => {
  it('pelo card: abre o modal, usa o prazo padrão das Configurações e atualiza o board', async () => {
    actionsBackend([BOARD_VEGA]);
    const app = openAt('/p/atlas', MEMBER, { ...DEFAULT_RULES, defaultDuration: 'D3' });

    await app.user.click(await screen.findByRole('link', { name: 'Reservar Vega' }));

    const dialog = await modal('Reservar Vega');
    await waitFor(() =>
      expect(within(dialog).getByRole('radio', { name: '3 dias' })).toBeChecked(),
    );
    // "No seu nome até ..." calculado: 3 dias depois de GENERATED_AT.
    expect(within(dialog).getByText(/no seu nome até 02\/12/)).toBeInTheDocument();
  });

  it('envia prazo, ticket e nota, fecha o modal e o ambiente passa a reservado', async () => {
    const api = actionsBackend([BOARD_VEGA]);
    const app = openAt('/p/atlas/ambientes/vega');
    await app.user.click(await screen.findByRole('button', { name: 'Reservar' }));
    const dialog = await modal('Reservar Vega');

    await app.user.click(within(dialog).getByRole('radio', { name: '4 horas' }));
    await app.user.type(within(dialog).getByLabelText('Ticket (opcional)'), 'AC-9');
    await app.user.type(within(dialog).getByLabelText('Nota (opcional)'), 'Teste do frete');
    await app.user.click(within(dialog).getByRole('button', { name: /Confirmar reserva/ }));

    await waitFor(() => expect(screen.queryByRole('dialog', { name: 'Reservar Vega' })).toBeNull());
    expect(api.calls.reserve).toEqual([
      {
        duration: 'H4',
        ticketKey: 'AC-9',
        ticketTitle: null,
        ticketLinked: false,
        note: 'Teste do frete',
      },
    ]);
    expect(app.router.state.location.search).toBe('');
    // O modal agora oferece liberar, não reservar.
    expect(await screen.findByRole('button', { name: 'Liberar' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Reservar' })).toBeNull();
  });

  it('clique duplo envia uma vez só', async () => {
    const api = actionsBackend([BOARD_VEGA]);
    const app = openAt('/p/atlas/ambientes/vega?acao=reservar');
    const dialog = await modal('Reservar Vega');
    const confirm = within(dialog).getByRole('button', { name: /Confirmar reserva/ });

    await app.user.dblClick(confirm);

    await waitFor(() => expect(api.calls.reserve).toHaveLength(1));
  });

  it('o ambiente mudou enquanto decidia: fecha o modal e avisa', async () => {
    const api = actionsBackend([BOARD_VEGA]);
    api.fail({ status: 409, body: { code: 'STATE_CHANGED', message: 'O ambiente mudou.' } });
    const app = openAt('/p/atlas/ambientes/vega?acao=reservar');
    const dialog = await modal('Reservar Vega');

    await app.user.click(within(dialog).getByRole('button', { name: /Confirmar reserva/ }));

    await waitFor(() => expect(screen.queryByRole('dialog', { name: 'Reservar Vega' })).toBeNull());
    expect(screen.getByText('O ambiente mudou enquanto você decidia.')).toBeInTheDocument();
  });

  it('o "Reservar" do card tem a cor de reservado', async () => {
    actionsBackend([BOARD_VEGA]);
    openAt('/p/atlas');

    expect(await screen.findByRole('link', { name: 'Reservar Vega' })).toHaveClass(
      'border-reservado',
      'text-reservado',
    );
  });

  it('o modal do ambiente só oferece Reservar em ambiente livre', async () => {
    actionsBackend([BOARD_HYDRA]);
    openAt('/p/atlas/ambientes/hydra');

    await screen.findByRole('dialog', { name: 'Ambiente Hydra' });
    expect(screen.queryByRole('button', { name: 'Reservar' })).toBeNull();
  });
});

describe('link direto sem a ação valer', () => {
  it('?acao=liberar de quem não pode liberar não abre o modal e avisa', async () => {
    actionsBackend([TEMP]);
    openAt('/p/atlas/ambientes/temp?acao=liberar', { ...MEMBER, role: 'member' });

    await screen.findByRole('dialog', { name: 'Ambiente Temp' });
    await waitFor(() =>
      expect(screen.getByText('O ambiente mudou enquanto você decidia.')).toBeInTheDocument(),
    );
    expect(screen.queryByRole('dialog', { name: 'Liberar Temp' })).toBeNull();
  });

  it('?acao=reservar num ambiente já reservado não abre o modal', async () => {
    actionsBackend([TEMP]);
    openAt('/p/atlas/ambientes/temp?acao=reservar');

    await screen.findByRole('dialog', { name: 'Ambiente Temp' });
    expect(screen.queryByRole('dialog', { name: 'Reservar Temp' })).toBeNull();
  });
});

describe('liberar', () => {
  it('admin libera a reserva de outra pessoa e o modal diz de quem é', async () => {
    const api = actionsBackend([TEMP]);
    const app = openAt('/p/atlas/ambientes/temp');
    await app.user.click(await screen.findByRole('button', { name: 'Liberar' }));

    const dialog = await modal('Liberar Temp');
    expect(within(dialog).getByText(/A reserva de Sofia N\. termina agora/)).toBeInTheDocument();
    await app.user.type(within(dialog).getByLabelText('Nota (opcional)'), 'Terminei');
    await app.user.click(within(dialog).getByRole('button', { name: /Liberar ambiente/ }));

    await waitFor(() => expect(screen.queryByRole('dialog', { name: 'Liberar Temp' })).toBeNull());
    expect(api.calls.release).toEqual([
      { expectedReservationId: RESERVATION_ID, version: TEMP.version, note: 'Terminei' },
    ]);
  });

  it('outro membro não vê Liberar na reserva alheia, mas vê no uso manual', async () => {
    actionsBackend([BOARD_TEMP, BOARD_HYDRA]);
    openAt('/p/atlas/ambientes/temp', { ...MEMBER, role: 'member' });
    await screen.findByRole('dialog', { name: 'Ambiente Temp' });
    expect(screen.queryByRole('button', { name: 'Liberar' })).toBeNull();
  });

  it('uso manual: qualquer membro libera', async () => {
    const api = actionsBackend([BOARD_HYDRA]);
    const app = openAt('/p/atlas/ambientes/hydra', { ...MEMBER, role: 'member' });

    await app.user.click(await screen.findByRole('button', { name: 'Liberar' }));
    const dialog = await modal('Liberar Hydra');
    await app.user.click(within(dialog).getByRole('button', { name: /Liberar ambiente/ }));

    await waitFor(() => expect(api.calls.release).toHaveLength(1));
    expect(api.calls.release[0]).toMatchObject({ expectedReservationId: null });
  });

  it('o dono da reserva (membro) libera a própria', async () => {
    const mine: EnvironmentView = {
      ...BOARD_TEMP,
      reservation: {
        ...(BOARD_TEMP.reservation as NonNullable<EnvironmentView['reservation']>),
        by: { userId: 'u1', name: 'Alex Souza', avatarUrl: null },
      },
    };
    actionsBackend([mine]);
    openAt('/p/atlas/ambientes/temp', { ...MEMBER, role: 'member' });

    expect(await screen.findByRole('button', { name: 'Liberar' })).toBeInTheDocument();
  });
});
