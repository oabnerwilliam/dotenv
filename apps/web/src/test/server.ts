import { http, HttpResponse } from 'msw';
import { setupServer } from 'msw/node';

const PROJECT_URL = 'http://localhost:3333/projects/:project';

// Cada teste declara as respostas da API de que precisa, com `server.use(...)`. As exceções são
// as consultas que as telas de membro fazem sozinhas, que têm uma resposta padrão: os projetos
// (só o Atlas, trocado por `projectsAnswers`), os membros (só a própria pessoa, trocado por
// `membersBackend`), os pedidos de entrada (nenhum, trocados por `membersBackend`), o board (sem ambientes, trocado por `boardBackend`) e as configurações do
// projeto (sem cadastros e com as regras de um projeto novo, trocadas por `settingsBackend`) e o
// aviso do pipeline. O
// `resetHandlers` volta sempre para estas.
export const server = setupServer(
  http.get('http://localhost:3333/projects', () =>
    HttpResponse.json([{ id: 'p1', name: 'Atlas', slug: 'atlas' }]),
  ),
  http.get('http://localhost:3333/members', () =>
    HttpResponse.json({
      members: [
        { id: 'm1', userId: 'u1', name: 'Alex Souza', email: 'alex@acme.example', role: 'admin' },
      ],
      invites: [],
    }),
  ),
  // Os pedidos de entrada, que o menu de quem é admin consulta sozinho (sem pedidos).
  http.get('http://localhost:3333/join-requests', () => HttpResponse.json([])),
  http.get(`${PROJECT_URL}/services`, () => HttpResponse.json([])),
  http.get(`${PROJECT_URL}/board`, () =>
    HttpResponse.json({ environments: [], generatedAt: '2026-11-29T12:00:00.000Z' }),
  ),
  http.get(`${PROJECT_URL}/environments`, () => HttpResponse.json([])),
  http.get(`${PROJECT_URL}/rules`, () =>
    HttpResponse.json({
      ticketRegex: '[A-Z]+-\\d+',
      defaultDuration: 'D1',
      validateConsistency: true,
      releaseOnStatus: false,
      releaseStatuses: [],
      releaseOnMerge: false,
      trackerProjectKey: '',
      autoMarkInUse: true,
      autoFillTicket: true,
      autoFollowAssignee: true,
      version: 0,
      suggestedTicketRegex: null,
    }),
  ),
  http.get(`${PROJECT_URL}/connections`, () => HttpResponse.json({ code: null, tracker: null })),
  // Sem token e sem avisos, trocado por `noticeBackend`.
  http.get(`${PROJECT_URL}/pipeline-notice`, () =>
    HttpResponse.json({
      token: { exists: false, prefix: null, createdAt: null, lastUsedAt: null },
      endpoint: 'https://api.acme.example/ingest/deploys',
      snippets: [],
    }),
  ),
  http.get(`${PROJECT_URL}/deploy-observations`, () =>
    HttpResponse.json({ items: [], page: 1, pageSize: 5, total: 0, pages: 1 }),
  ),
);
