// Eventos fictícios e uma API de histórico de mentira, com a paginação por cursor, para os testes.
import type { EventPage, EventView } from '@env/shared';
import { http, HttpResponse } from 'msw';
import { server } from './server';

export const HISTORY_URL = 'http://localhost:3333/projects/:project/events';

/** Um evento fictício; `occurredAt` e os outros campos vêm de `extra`. */
export function historyEvent(
  id: string,
  occurredAt: string,
  extra: Partial<EventView> = {},
): EventView {
  return {
    id,
    type: 'unblocked',
    data: { type: 'unblocked' },
    origin: 'manual',
    occurredAt,
    actor: { name: 'Sofia Nunes' },
    environment: { slug: 'atlas', name: 'Atlas', status: 'livre', archived: false },
    ...extra,
  };
}

/**
 * Responde como a API: do mais recente para o mais antigo, filtrando por ambiente e tipo e
 * paginando (o cursor é o número de eventos já entregues). Guarda os endereços chamados.
 */
export function historyBackend(all: EventView[], pageSize = 50) {
  const calls: URL[] = [];
  const state: { failure: { status: number; body: object } | null; gate: Promise<void> | null } = {
    failure: null,
    gate: null,
  };

  server.use(
    http.get(HISTORY_URL, async ({ request }) => {
      const url = new URL(request.url);
      calls.push(url);
      await state.gate;
      if (state.failure)
        return HttpResponse.json(state.failure.body, { status: state.failure.status });

      const { searchParams } = url;
      const matching = all
        .filter(
          (event) =>
            !searchParams.get('environment') ||
            event.environment.slug === searchParams.get('environment'),
        )
        .filter((event) => !searchParams.get('type') || event.type === searchParams.get('type'))
        .filter(
          (event) =>
            !searchParams.get('from') || event.occurredAt >= (searchParams.get('from') as string),
        );
      const start = Number(searchParams.get('cursor') ?? 0);
      const items = matching.slice(start, start + pageSize);
      const next = start + pageSize;
      const page: EventPage = { items, nextCursor: next < matching.length ? String(next) : null };
      return HttpResponse.json(page);
    }),
  );

  return {
    calls,
    /** Os parâmetros da última chamada. */
    last: () => calls.at(-1)?.searchParams as URLSearchParams,
    fail: (status = 500, body: object = { code: 'INTERNAL', message: 'Erro interno.' }) =>
      void (state.failure = { status, body }),
    recover: () => void (state.failure = null),
    /** Segura as respostas até `release()`. */
    hold: () => {
      let release = () => {};
      state.gate = new Promise<void>((resolve) => (release = resolve));
      return () => {
        state.gate = null;
        release();
      };
    },
  };
}
