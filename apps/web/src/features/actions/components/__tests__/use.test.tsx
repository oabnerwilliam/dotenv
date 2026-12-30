// "Usar" pelo app: do botão no modal do ambiente até o board atualizado.
import { USE_NEEDS_DEV, type EnvironmentView, type UseInput } from '@env/shared';
import { act, screen, waitFor } from '@testing-library/react';
import { http, HttpResponse } from 'msw';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  BOARD_HOMOLOG,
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

const BASE = 'http://localhost:3333/projects/:project/environments/:env';
// O mesmo `u1` do `MEMBER`, mas sem ser admin: não reservou o `Temp` (foi `u2`).
const PLAIN_MEMBER = { ...MEMBER, role: 'member' } as const;

// Uma API que aceita "Usar" e anota o que recebeu. `fail` faz o próximo pedido falhar.
function useBackend(environments: EnvironmentView[]) {
  const board = boardBackend(environments);
  const calls: UseInput[] = [];
  let failure: { status: number; body: object } | null = null;
  server.use(
    http.post(`${BASE}/use`, async ({ request, params }) => {
      calls.push((await request.json()) as UseInput);
      if (failure) return HttpResponse.json(failure.body, { status: failure.status });
      const before = environments.find((env) => env.slug === params.env) as EnvironmentView;
      const saved: EnvironmentView = {
        ...before,
        status: 'uso',
        statusSince: GENERATED_AT,
        version: before.version + 1,
        reservation: null,
      };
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

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date(GENERATED_AT));
});
afterEach(() => {
  vi.useRealTimers();
  act(() => void 0);
});

const usar = () => screen.findByRole('button', { name: 'Usar' });

describe('quem vê o botão "Usar"', () => {
  it.each([
    ['livre, qualquer membro', BOARD_VEGA, 'vega', PLAIN_MEMBER, true],
    ['reservado por outra pessoa, o admin', BOARD_TEMP, 'temp', MEMBER, true],
    ['reservado por outra pessoa, um membro', BOARD_TEMP, 'temp', PLAIN_MEMBER, false],
    ['em uso', BOARD_HYDRA, 'hydra', MEMBER, false],
    ['bloqueado', BOARD_HOMOLOG, 'homolog', MEMBER, false],
  ])('%s', async (_case, environment, slug, me, visible) => {
    useBackend([environment]);
    openAt(`/p/atlas/ambientes/${slug}`, me);

    await screen.findByRole('dialog', { name: /^Ambiente / });
    await screen.findByRole('button', { name: /^(Bloquear|Desbloquear)$/ });
    expect(screen.queryByRole('button', { name: 'Usar' }) !== null).toBe(visible);
  });
});

describe('usar', () => {
  it('livre: envia a versão que viu, sem reserva, e o ambiente passa a "em uso"', async () => {
    const api = useBackend([{ ...BOARD_VEGA, dev: { name: 'Caio F.', origin: 'manual' } }]);
    const app = openAt('/p/atlas/ambientes/vega');

    await app.user.click(await usar());

    await waitFor(() =>
      expect(api.calls).toEqual([{ expectedReservationId: null, version: BOARD_VEGA.version }]),
    );
    await waitFor(() => expect(screen.queryByRole('button', { name: 'Usar' })).toBeNull());
    expect(screen.queryByRole('dialog', { name: /Usar/ })).toBeNull();
  });

  it('reservado: envia a reserva que viu', async () => {
    const api = useBackend([BOARD_TEMP]);
    const app = openAt('/p/atlas/ambientes/temp');

    await app.user.click(await usar());

    await waitFor(() =>
      expect(api.calls).toEqual([
        { expectedReservationId: BOARD_TEMP.reservation?.id, version: BOARD_TEMP.version },
      ]),
    );
  });

  it('clique duplo envia uma vez só', async () => {
    const api = useBackend([BOARD_TEMP]);
    const app = openAt('/p/atlas/ambientes/temp');

    await app.user.dblClick(await usar());

    await waitFor(() => expect(api.calls).toHaveLength(1));
  });

  it('sem Dev: mostra o erro no modal e o botão volta a valer', async () => {
    const api = useBackend([BOARD_VEGA]);
    api.fail({
      status: 400,
      body: { code: 'VALIDATION', message: USE_NEEDS_DEV, fields: { devName: USE_NEEDS_DEV } },
    });
    const app = openAt('/p/atlas/ambientes/vega');

    await app.user.click(await usar());

    const alert = await screen.findByRole('alert');
    expect(alert).toHaveTextContent(`Não foi possível usar: ${USE_NEEDS_DEV}`);
    expect(screen.getByRole('button', { name: 'Usar' })).not.toHaveAttribute(
      'aria-disabled',
      'true',
    );
  });

  it('o ambiente mudou enquanto decidia: atualiza e avisa', async () => {
    const api = useBackend([BOARD_TEMP]);
    api.fail({ status: 409, body: { code: 'STATE_CHANGED', message: 'O ambiente mudou.' } });
    const app = openAt('/p/atlas/ambientes/temp');

    await app.user.click(await usar());

    expect(await screen.findByText('O ambiente mudou enquanto você decidia.')).toBeInTheDocument();
    // O aviso é o do board; o erro do botão é para o que a pessoa pode corrigir (Dev, rede).
    expect(screen.queryByText(/Não foi possível usar/)).toBeNull();
  });
});
