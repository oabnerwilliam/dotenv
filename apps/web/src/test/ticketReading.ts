// A leitura dos tickets fictícia e uma API de mentira para os testes de tela.
import type { TicketReading } from '@env/shared';
import { http, HttpResponse } from 'msw';
import { server } from './server';

export const TICKET_READING_URL = 'http://localhost:3333/projects/:project/ticket-reading';

export const TICKET_READING_OFF: TicketReading = {
  available: false,
  connectionName: null,
  ticketCount: 0,
  status: 'pending',
  reason: null,
  readAt: null,
};

export const TICKET_READING: TicketReading = {
  available: true,
  connectionName: 'Tarefas da Acme',
  ticketCount: 3,
  status: 'ok',
  reason: null,
  readAt: '2026-12-06T11:55:00.000Z',
};

/** Uma API que guarda o estado da leitura dos tickets e conta o que recebeu. */
export function ticketReadingBackend(initial: TicketReading = TICKET_READING) {
  const data = { reading: initial };
  const calls = { reads: 0, refresh: 0 };
  // O que "Atualizar agora" faz: troca a leitura por esta (ou recusa, se `fail`).
  const refresh: { next: TicketReading | null; fail: boolean } = { next: null, fail: false };

  server.use(
    http.get(TICKET_READING_URL, () => {
      calls.reads += 1;
      return HttpResponse.json(data.reading);
    }),
    http.post(`${TICKET_READING_URL}/refresh`, async () => {
      calls.refresh += 1;
      await new Promise((resolve) => setTimeout(resolve, 20));
      if (refresh.fail) {
        return HttpResponse.json(
          { code: 'CONFLICT', message: 'Não foi possível atualizar agora.' },
          { status: 409 },
        );
      }
      if (refresh.next) data.reading = refresh.next;
      return HttpResponse.json(data.reading);
    }),
  );
  return { calls, data, refresh };
}
