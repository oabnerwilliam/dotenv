// O envio de um campo: o corpo que sai, a disputa e o 409. A API é a de mentira de `test/board.ts`.
import { boardSchema, USE_NEEDS_DEV, type Board, type EnvironmentView } from '@env/shared';
import { QueryClientProvider } from '@tanstack/react-query';
import { act, renderHook, waitFor } from '@testing-library/react';
import { delay, http, HttpResponse } from 'msw';
import type { ReactNode } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  BOARD_HYDRA,
  BOARD_VEGA,
  boardBackend,
  DETAILS_URL,
  SERVICE_BATCH,
} from '../../../../test/board';
import { server } from '../../../../test/server';
import { seedSession } from '../../../../test/session';
import { apiFetch, WRITE_TIMEOUT_MESSAGE } from '../../../../lib/api';
import { AuthProvider, useSession } from '../../../../lib/auth';
import { createQueryClient } from '../../../../lib/queryClient';
import { queryKeys } from '../../../../lib/queryKeys';
import type { SaveField } from '../../utils/types';
import { useFieldSave } from '../useFieldSave';

vi.mock('../../../projects/hooks/useProject', () => ({ useProject: () => ({ slug: 'atlas' }) }));

afterEach(() => vi.useRealTimers());

const DEV = { kind: 'dev' } as const;
const boardKey = queryKeys.board('user-alex', 'atlas');

async function setup(environment: EnvironmentView = BOARD_HYDRA) {
  const backend = boardBackend([environment]);
  seedSession();
  const client = createQueryClient();
  const put = (environments: EnvironmentView[]) =>
    client.setQueryData<Board>(boardKey, { environments, generatedAt: new Date().toISOString() });
  put([environment]);
  const onReload = vi.fn(async () => {
    const fresh = await apiFetch('/projects/atlas/board', boardSchema);
    client.setQueryData(boardKey, fresh);
    return fresh.environments.find((item) => item.id === environment.id);
  });
  const wrapper = ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={client}>
      <AuthProvider>{children}</AuthProvider>
    </QueryClientProvider>
  );
  const { result } = renderHook(
    () => ({ save: useFieldSave(environment, onReload), session: useSession() }),
    { wrapper },
  );
  // A chave do board leva a pessoa: sem a sessão carregada, o cache é outro.
  await waitFor(() => expect(result.current.session.status).toBe('signed_in'));
  const cached = () => client.getQueryData<Board>(boardKey)!.environments[0]!;
  const save: SaveField = (field, seen, next) => result.current.save(field, seen, next);
  return { backend, put, onReload, cached, save };
}

describe('o corpo enviado', () => {
  it('é o ambiente inteiro, com a version atual e um só campo trocado', async () => {
    const { backend, save, cached } = await setup();

    const outcome = await act(() => save(DEV, 'Caio F.', 'Alex'));

    expect(outcome).toEqual({ status: 'saved' });
    expect(backend.edits).toHaveLength(1);
    expect(backend.edits[0]).toMatchObject({
      version: 1,
      usage: 'in_use',
      devName: 'Alex',
      qaName: 'Marina T.',
      ticket: { key: 'AC-88', title: 'Pagamento recorrente', status: 'Em teste', linked: false },
    });
    expect(cached().dev?.name).toBe('Alex');
  });

  it('não envia a data de um serviço que outra pessoa deixou sem branch', async () => {
    const { backend, save, put } = await setup();
    const changed = {
      ...BOARD_HYDRA,
      version: 4,
      services: BOARD_HYDRA.services.map((service) =>
        service.serviceId === SERVICE_BATCH
          ? { ...service, branch: null, deployedAt: null }
          : service,
      ),
    };
    backend.set([changed]);
    put([changed]);
    const date = { kind: 'deployedAt', serviceId: SERVICE_BATCH } as const;

    // É o "Salvar o meu" da disputa: o visto é o valor novo, vazio.
    const outcome = await act(() => save(date, null, '2026-11-29T10:00:00.000Z'));

    expect(outcome).toEqual({
      status: 'failed',
      message: 'Este serviço está sem branch. Informe a branch antes da data.',
    });
    expect(backend.edits).toHaveLength(0);
  });

  it('não desfaz outro campo mudado por fora', async () => {
    const { backend, save, put } = await setup();
    const changed = { ...BOARD_HYDRA, version: 4, qa: { name: 'Lia', origin: 'manual' as const } };
    backend.set([changed]);
    put([changed]);

    await act(() => save(DEV, 'Caio F.', 'Alex'));

    expect(backend.edits[0]).toMatchObject({ version: 4, devName: 'Alex', qaName: 'Lia' });
  });

  it('não envia quando o valor não mudou', async () => {
    const { backend, save } = await setup();

    const outcome = await act(() => save(DEV, 'Caio F.', ' Caio F. '));

    expect(outcome).toEqual({ status: 'saved' });
    expect(backend.edits).toHaveLength(0);
  });
});

describe('a disputa', () => {
  const rafa = { ...BOARD_HYDRA, version: 2, dev: { name: 'Rafa S.', origin: 'manual' as const } };

  it('não envia quando o mesmo campo mudou por fora, e devolve o valor atual', async () => {
    const { backend, save, put } = await setup();
    backend.set([rafa]);
    put([rafa]);

    const outcome = await act(() => save(DEV, 'Caio F.', 'Alex'));

    expect(outcome).toEqual({ status: 'taken', current: 'Rafa S.' });
    expect(backend.edits).toHaveLength(0);
  });

  it('com o board atrasado, o 409 recarrega e reenvia uma vez', async () => {
    const { backend, save, onReload } = await setup();
    backend.set([{ ...BOARD_HYDRA, version: 2 }]);

    const outcome = await act(() => save(DEV, 'Caio F.', 'Alex'));

    expect(outcome).toEqual({ status: 'saved' });
    expect(onReload).toHaveBeenCalledTimes(1);
    expect(backend.edits.map((edit) => edit.version)).toEqual([1, 2]);
  });

  it('o 409 que revela o campo mudado vira disputa', async () => {
    const { backend, save } = await setup();
    backend.set([rafa]);

    const outcome = await act(() => save(DEV, 'Caio F.', 'Alex'));

    expect(outcome).toEqual({ status: 'taken', current: 'Rafa S.' });
    expect(backend.edits).toHaveLength(1);
  });

  it('um segundo 409 não vira laço', async () => {
    const { backend, save } = await setup();
    backend.failEdit({
      status: 409,
      body: { code: 'VERSION_CONFLICT', message: 'Outra pessoa alterou este ambiente.' },
    });

    const outcome = await act(() => save(DEV, 'Caio F.', 'Alex'));

    expect(outcome).toEqual({ status: 'failed', message: 'Outra pessoa alterou este ambiente.' });
    expect(backend.edits).toHaveLength(2);
  });
});

it('dois envios seguidos saem em fila, e o segundo leva o primeiro', async () => {
  const { backend, save } = await setup();
  const release = backend.holdEdit();

  let first!: Promise<unknown>;
  let second!: Promise<unknown>;
  act(() => {
    first = save(DEV, 'Caio F.', 'Alex');
    second = save({ kind: 'qa' }, 'Marina T.', 'Lia');
  });
  await waitFor(() => expect(backend.edits).toHaveLength(1));
  await delay(20);
  expect(backend.edits).toHaveLength(1);
  release();

  await act(async () => {
    expect(await first).toEqual({ status: 'saved' });
    expect(await second).toEqual({ status: 'saved' });
  });
  expect(backend.edits[1]).toMatchObject({ version: 2, devName: 'Alex', qaName: 'Lia' });
});

describe('a falha', () => {
  const save500 = { status: 500, body: { code: 'INTERNAL', message: 'Erro interno.' } };

  it('erro do servidor pede para tentar de novo', async () => {
    const { backend, save } = await setup();
    backend.failEdit(save500);

    expect(await act(() => save(DEV, 'Caio F.', 'Alex'))).toEqual({
      status: 'failed',
      message: 'Não foi possível salvar. Confira sua conexão e tente de novo.',
    });
  });

  it('erro de campo da API mostra o texto do campo', async () => {
    const { backend, save } = await setup();
    backend.failEdit({
      status: 400,
      body: { code: 'VALIDATION', message: 'Dados inválidos.', fields: { devName: 'Nome ruim.' } },
    });

    expect(await act(() => save(DEV, 'Caio F.', 'Alex'))).toEqual({
      status: 'failed',
      message: 'Nome ruim.',
    });
  });

  it('prazo estourado avisa que pode ter sido salvo', async () => {
    const { save } = await setup();
    server.use(http.patch(DETAILS_URL, () => new Promise<never>(() => {})));
    vi.useFakeTimers({ shouldAdvanceTime: true });

    let pending!: Promise<unknown>;
    act(() => {
      pending = save(DEV, 'Caio F.', 'Alex');
    });
    await act(() => vi.advanceTimersByTimeAsync(31_000));

    expect(await pending).toEqual({ status: 'failed', message: WRITE_TIMEOUT_MESSAGE });
  });

  it('valor inválido não chega à API', async () => {
    const { backend, save } = await setup();

    const outcome = await act(() => save(DEV, 'Caio F.', 'A'.repeat(81)));

    expect(outcome).toEqual({
      status: 'failed',
      message: 'O nome do Dev pode ter no máximo 80 caracteres.',
    });
    expect(backend.edits).toHaveLength(0);
  });

  it('de livre para em uso sem Dev não chega à API', async () => {
    const { backend, save } = await setup(BOARD_VEGA);

    const outcome = await act(() => save({ kind: 'usage' }, 'free', 'in_use'));

    expect(outcome).toEqual({ status: 'failed', message: USE_NEEDS_DEV });
    expect(backend.edits).toHaveLength(0);
  });

  it('ambiente que sumiu vira falha', async () => {
    const { backend, save } = await setup();
    backend.set([]);

    const outcome = await act(() => save(DEV, 'Caio F.', 'Alex'));

    expect(outcome).toEqual({ status: 'failed', message: 'Ambiente não encontrado.' });
  });
});

it('a resposta de um campo sem mudança visível também vale', async () => {
  const { save } = await setup();
  server.use(http.patch(DETAILS_URL, () => HttpResponse.json(BOARD_HYDRA)));

  expect(await act(() => save(DEV, 'Caio F.', 'Alex'))).toEqual({ status: 'saved' });
});
