import { healthSchema } from '@env/shared';
import { http, HttpResponse } from 'msw';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { server } from '../../test/server';
import { logoutAnswers, seedSession, storedSession } from '../../test/session';
import { ApiError, apiFetch } from '../api';
import { supabase } from '../supabase';
import { useSigningOut } from '../useSigningOut';

const HEALTH_URL = 'http://localhost:3333/health';
const WRITE_TIMEOUT =
  'A resposta demorou demais. Atualize a tela antes de tentar de novo: a alteração pode ter sido feita.';

function fetchHealth(init?: RequestInit) {
  return apiFetch('/health', healthSchema, init);
}

async function failureOf(promise: Promise<unknown>): Promise<ApiError> {
  const error = await promise.then(
    () => undefined,
    (reason: unknown) => reason,
  );
  expect(error).toBeInstanceOf(ApiError);
  return error as ApiError;
}

describe('apiFetch', () => {
  it('devolve o corpo validado quando a resposta segue o contrato', async () => {
    server.use(http.get(HEALTH_URL, () => HttpResponse.json({ status: 'ok', database: 'up' })));

    await expect(fetchHealth()).resolves.toEqual({ status: 'ok', database: 'up' });
  });

  it('resposta de erro vira ApiError com status e code', async () => {
    server.use(
      http.get(HEALTH_URL, () =>
        HttpResponse.json(
          { code: 'VALIDATION', message: 'Dados inválidos.', fields: { name: 'Obrigatório.' } },
          { status: 400 },
        ),
      ),
    );

    const error = await failureOf(fetchHealth());

    expect(error).toMatchObject({
      status: 400,
      code: 'VALIDATION',
      message: 'Dados inválidos.',
      fields: { name: 'Obrigatório.' },
    });
  });

  it('falha de rede vira ApiError com status 0', async () => {
    server.use(http.get(HEALTH_URL, () => HttpResponse.error()));

    const error = await failureOf(fetchHealth());

    expect(error).toMatchObject({ status: 0, code: 'INTERNAL' });
  });

  it.each([
    ['sucesso que o schema recusa', 200, '{"status":"ok"}'],
    ['sucesso que não é JSON', 200, '<h1>oi</h1>'],
    ['erro sem o formato', 502, '{"error":"x"}'],
    ['erro que não é JSON', 502, 'Bad Gateway'],
  ])('resposta fora do contrato vira ApiError INTERNAL: %s', async (_name, status, body) => {
    server.use(http.get(HEALTH_URL, () => new HttpResponse(body, { status })));

    const error = await failureOf(fetchHealth());

    expect(error).toMatchObject({ status, code: 'INTERNAL' });
  });

  it('consulta cancelada não é tratada como falha de rede', async () => {
    server.use(http.get(HEALTH_URL, () => HttpResponse.json({ status: 'ok', database: 'up' })));
    const controller = new AbortController();
    controller.abort();

    await expect(fetchHealth({ signal: controller.signal })).rejects.toMatchObject({
      name: 'AbortError',
    });
  });
});

describe('apiFetch com a sessão', () => {
  /** Responde `/health` e guarda o `Authorization` que chegou. */
  function captureAuthorization() {
    const received: Array<string | null> = [];
    server.use(
      http.get(HEALTH_URL, ({ request }) => {
        received.push(request.headers.get('Authorization'));
        return HttpResponse.json({ status: 'ok', database: 'up' });
      }),
    );
    return received;
  }

  function refuses(status: number, code: string) {
    server.use(
      http.get(HEALTH_URL, () => HttpResponse.json({ code, message: 'Recusado.' }, { status })),
    );
  }

  it('envia o token da sessão', async () => {
    seedSession({ accessToken: 'token-do-alex' });
    const received = captureAuthorization();

    await fetchHealth({ headers: { Accept: 'application/json' } });

    expect(received).toEqual(['Bearer token-do-alex']);
  });

  it('sem sessão não envia Authorization', async () => {
    const received = captureAuthorization();

    await fetchHealth();

    expect(received).toEqual([null]);
  });

  it('401 encerra a sessão deste navegador', async () => {
    seedSession();
    const logouts = logoutAnswers(204);
    refuses(401, 'UNAUTHENTICATED');

    const error = await failureOf(fetchHealth());

    expect(error).toMatchObject({ status: 401, code: 'UNAUTHENTICATED' });
    expect(storedSession()).toBeNull();
    expect(logouts).toEqual(['local']);
  });

  it('outros erros mantêm a sessão', async () => {
    seedSession();
    refuses(403, 'NOT_INVITED');

    await failureOf(fetchHealth());

    expect(storedSession()).not.toBeNull();
  });
});

describe('apiFetch durante a saída', () => {
  const leave = () => useSigningOut.setState({ leaving: { kind: 'current', accounts: [] } });

  function watchHealth() {
    const asked: Array<string | null> = [];
    server.use(
      http.get(HEALTH_URL, ({ request }) => {
        asked.push(request.headers.get('Authorization'));
        return HttpResponse.json({ status: 'ok', database: 'up' });
      }),
    );
    return asked;
  }

  const stateOf = (promise: Promise<unknown>) =>
    Promise.race([
      promise.then(
        () => 'respondeu',
        () => 'falhou',
      ),
      new Promise((resolve) => setTimeout(() => resolve('esperando'), 100)),
    ]);

  it('sem token, o pedido não sai nem responde', async () => {
    const asked = watchHealth();
    leave();

    await expect(stateOf(fetchHealth())).resolves.toBe('esperando');
    expect(asked).toEqual([]);
  });

  it('cancelado por quem pediu, termina com o motivo do cancelamento', async () => {
    watchHealth();
    leave();
    const controller = new AbortController();
    const request = fetchHealth({ signal: controller.signal });
    const outcome = expect(request).rejects.toMatchObject({ name: 'AbortError' });

    controller.abort();

    await outcome;
    await expect(fetchHealth({ signal: controller.signal })).rejects.toMatchObject({
      name: 'AbortError',
    });
  });

  it('com token, o pedido segue normalmente', async () => {
    seedSession();
    const asked = watchHealth();
    leave();

    await expect(fetchHealth()).resolves.toMatchObject({ status: 'ok' });
    expect(asked).toEqual(['Bearer token-alex']);
  });
});

describe('apiFetch: prazo', () => {
  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  /** Um pedido que a API nunca responde. */
  function silent() {
    server.use(http.all(HEALTH_URL, () => new Promise<never>(() => {})));
    vi.useFakeTimers();
  }

  /** Acompanha o pedido sem deixar a recusa solta, e diz se ela já veio. */
  function watch(promise: Promise<unknown>) {
    const state: { error?: unknown } = {};
    void promise.catch((error: unknown) => {
      state.error = error;
    });
    return state;
  }

  it('uma consulta sem resposta desiste em 30 s, com o texto de sem conexão', async () => {
    silent();
    const request = watch(fetchHealth());

    await vi.advanceTimersByTimeAsync(29_999);
    expect(request.error).toBeUndefined();
    await vi.advanceTimersByTimeAsync(1);

    expect(request.error).toMatchObject({
      status: 0,
      timedOut: true,
      message: 'Não foi possível conectar à API.',
    });
  });

  it.each(['POST', 'PATCH', 'PUT', 'DELETE'])(
    'um envio %s sem resposta avisa que pode ter sido gravado',
    async (method) => {
      silent();
      const request = watch(fetchHealth({ method }));

      await vi.advanceTimersByTimeAsync(30_000);

      expect(request.error).toMatchObject({ status: 0, timedOut: true, message: WRITE_TIMEOUT });
    },
  );

  it('o prazo cobre também a leitura do corpo', async () => {
    server.use(
      http.get(
        HEALTH_URL,
        () =>
          new HttpResponse(new ReadableStream({ start() {} }), {
            headers: { 'Content-Type': 'application/json' },
          }),
      ),
    );
    vi.useFakeTimers();
    const request = watch(fetchHealth());

    await vi.advanceTimersByTimeAsync(30_000);

    expect(request.error).toMatchObject({ status: 0, timedOut: true });
  });

  // Com o token vencido, o `getSession` vai ao Auth renovar antes de o pedido sair.
  it('a renovação da sessão sem resposta também acaba no prazo, e nada é enviado', async () => {
    const sent = vi.fn();
    server.use(http.all(HEALTH_URL, () => void sent()));
    vi.spyOn(supabase.auth, 'getSession').mockReturnValue(new Promise<never>(() => {}));
    vi.useFakeTimers();
    const request = watch(fetchHealth({ method: 'POST' }));

    await vi.advanceTimersByTimeAsync(30_000);

    expect(request.error).toMatchObject({
      status: 0,
      timedOut: true,
      message: 'Não foi possível conectar à API.',
    });
    expect(sent).not.toHaveBeenCalled();
  });

  it('quem chama pode dar um prazo maior', async () => {
    silent();
    const request = watch(apiFetch('/health', healthSchema, { timeoutMs: 100_000 }));

    await vi.advanceTimersByTimeAsync(99_999);
    expect(request.error).toBeUndefined();
    await vi.advanceTimersByTimeAsync(1);

    expect(request.error).toMatchObject({ timedOut: true });
  });

  it('cancelar durante a espera continua sendo cancelamento, não prazo', async () => {
    silent();
    const controller = new AbortController();
    const request = watch(fetchHealth({ signal: controller.signal }));
    await vi.advanceTimersByTimeAsync(10);

    controller.abort();
    await vi.advanceTimersByTimeAsync(0);

    expect(request.error).toMatchObject({ name: 'AbortError' });
  });
});
