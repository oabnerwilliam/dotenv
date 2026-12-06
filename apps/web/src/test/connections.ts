// Conexões e plataformas fictícias, e uma API de conexões de mentira para os testes de tela.
import type { ConnectionView, ProviderInfo } from '@env/shared';
import { http, HttpResponse } from 'msw';
import { server } from './server';

export const CONNECTIONS_URL = 'http://localhost:3333/connections';
export const PROVIDERS_URL = 'http://localhost:3333/connection-providers';

export const PROVIDERS: ProviderInfo[] = [
  {
    id: 'plataforma_a',
    kind: 'code',
    displayName: 'Plataforma A',
    acceptsBaseUrl: true,
    requiresBaseUrl: false,
    defaultTicketRegex: null,
    tokenHint: null,
    canTest: true,
  },
  {
    id: 'plataforma_b',
    kind: 'tracker',
    displayName: 'Plataforma B',
    acceptsBaseUrl: true,
    requiresBaseUrl: true,
    defaultTicketRegex: String.raw`[A-Z]+-\d+`,
    tokenHint: 'Formato: usuario:token.',
    canTest: false,
  },
  {
    id: 'plataforma_c',
    kind: 'code',
    displayName: 'Plataforma C',
    acceptsBaseUrl: false,
    requiresBaseUrl: false,
    defaultTicketRegex: null,
    tokenHint: null,
    canTest: false,
  },
];

export const CODIGO: ConnectionView = {
  id: 'c1',
  kind: 'code',
  provider: 'plataforma_a',
  providerName: 'Plataforma A',
  name: 'Código da Acme',
  baseUrl: null,
  state: 'ok',
  lastCheckedAt: '2026-12-04T12:00:00.000Z',
};
export const TAREFAS: ConnectionView = {
  id: 'c2',
  kind: 'tracker',
  provider: 'plataforma_b',
  providerName: 'Plataforma B',
  name: 'Tarefas do Atlas',
  baseUrl: 'https://tarefas.acme.example',
  state: 'unchecked',
  lastCheckedAt: null,
};
export const INTERNA: ConnectionView = {
  id: 'c3',
  kind: 'code',
  provider: 'plataforma_a',
  providerName: 'Plataforma A',
  name: 'Código interno',
  baseUrl: 'https://git.acme.example',
  state: 'invalid_credential',
  lastCheckedAt: '2026-12-04T12:00:00.000Z',
};

/** Uma API que guarda a lista e anota o que recebeu para gravar. */
export function connectionsBackend(initial: ConnectionView[] = [CODIGO, INTERNA, TAREFAS]) {
  let data = initial;
  const writes: { method: string; path: string; body: Record<string, unknown> | null }[] = [];
  const reads = { count: 0 };
  // O que "Testar" devolve: um estado, ou uma falha (a plataforma não respondeu).
  const testOutcome: { state: ConnectionView['state']; failure: string | null } = {
    state: 'ok',
    failure: null,
  };

  async function record(request: Request) {
    const text = await request.text();
    const body = text ? (JSON.parse(text) as Record<string, unknown>) : null;
    writes.push({ method: request.method, path: new URL(request.url).pathname, body });
    return body;
  }

  server.use(
    http.get(PROVIDERS_URL, () => HttpResponse.json(PROVIDERS)),
    http.get(CONNECTIONS_URL, () => {
      reads.count += 1;
      return HttpResponse.json(data);
    }),
    http.post(CONNECTIONS_URL, async ({ request }) => {
      const body = (await record(request))!;
      const provider = PROVIDERS.find((p) => p.id === body.provider)!;
      const created: ConnectionView = {
        id: `c${data.length + 10}`,
        kind: body.kind as ConnectionView['kind'],
        provider: provider.id,
        providerName: provider.displayName,
        name: body.name as string,
        baseUrl: (body.baseUrl as string | null) ?? null,
        state: 'unchecked',
        lastCheckedAt: null,
      };
      data = [...data, created];
      return HttpResponse.json(created, { status: 201 });
    }),
    http.patch(`${CONNECTIONS_URL}/:id`, async ({ request, params }) => {
      const body = (await record(request))!;
      const current = data.find((c) => c.id === params.id);
      if (!current) {
        return HttpResponse.json(
          { code: 'NOT_FOUND', message: 'Conexão não encontrada.' },
          { status: 404 },
        );
      }
      const changed: ConnectionView = {
        ...current,
        name: body.name as string,
        baseUrl: (body.baseUrl as string | null) ?? null,
        ...(body.token ? { state: 'unchecked' as const, lastCheckedAt: null } : {}),
      };
      data = data.map((c) => (c.id === changed.id ? changed : c));
      return HttpResponse.json(changed);
    }),
    http.post(`${CONNECTIONS_URL}/:id/test`, async ({ request, params }) => {
      await record(request);
      const current = data.find((c) => c.id === params.id);
      if (!current) {
        return HttpResponse.json(
          { code: 'NOT_FOUND', message: 'Conexão não encontrada.' },
          { status: 404 },
        );
      }
      if (testOutcome.failure) {
        return HttpResponse.json(
          { code: 'CONFLICT', message: testOutcome.failure },
          { status: 409 },
        );
      }
      const tested: ConnectionView = {
        ...current,
        state: testOutcome.state,
        lastCheckedAt: '2026-12-06T15:00:00.000Z',
      };
      data = data.map((c) => (c.id === tested.id ? tested : c));
      return HttpResponse.json(tested);
    }),
    http.delete(`${CONNECTIONS_URL}/:id`, async ({ request, params }) => {
      await record(request);
      const gone = data.find((c) => c.id === params.id);
      if (!gone) {
        return HttpResponse.json(
          { code: 'NOT_FOUND', message: 'Conexão não encontrada.' },
          { status: 404 },
        );
      }
      data = data.filter((c) => c.id !== params.id);
      return HttpResponse.json(gone);
    }),
  );

  return { writes, reads, testOutcome, current: () => data };
}
