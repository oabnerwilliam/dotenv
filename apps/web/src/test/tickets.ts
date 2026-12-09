// A busca de tickets da conexão de tarefas, como a API a responde nos testes.
import type { ProjectConnectionRef, TrackerTicket } from '@env/shared';
import { http, HttpResponse } from 'msw';
import { server } from './server';
import { CODE_CONNECTION } from './settings';

export const TRACKER_CONNECTION: ProjectConnectionRef = {
  id: 't1',
  name: 'Tarefas da Acme',
  provider: 'plataforma_t',
  providerName: 'Plataforma T',
};

/** As conexões de um projeto com código e tarefas. */
export const WITH_TRACKER = { code: CODE_CONNECTION, tracker: TRACKER_CONNECTION };

export const ticket = (key: string, title: string, status = 'Em teste'): TrackerTicket => ({
  key,
  title,
  status,
  url: `https://tarefas.acme.example/${key}`,
});

export const TICKETS: TrackerTicket[] = [
  ticket('AC-1234', 'Nova tela de checkout'),
  ticket('AC-1236', 'Checkout: cupom de desconto', 'Em andamento'),
];

/**
 * Responde a busca: os tickets cuja chave ou título contém o texto. `failure` faz a API responder
 * com o conflito da plataforma; `available: false`, como uma plataforma sem busca.
 */
export function ticketsBackend(
  tickets: TrackerTicket[] = TICKETS,
  options: { failure?: boolean; available?: boolean } = {},
) {
  const queries: string[] = [];
  server.use(
    http.get('http://localhost:3333/projects/:project/tickets', ({ request }) => {
      const q = new URL(request.url).searchParams.get('q') ?? '';
      queries.push(q);
      if (options.failure) {
        return HttpResponse.json(
          { code: 'CONFLICT', message: 'Não foi possível falar com a plataforma de tarefas.' },
          { status: 409 },
        );
      }
      if (options.available === false) return HttpResponse.json({ available: false, tickets: [] });
      const text = q.toLowerCase();
      return HttpResponse.json({
        available: true,
        tickets: tickets.filter(
          (item) => item.key.toLowerCase().includes(text) || item.title.toLowerCase().includes(text),
        ),
      });
    }),
  );
  return { queries };
}
