import { http, HttpResponse } from 'msw';
import { setupServer } from 'msw/node';

// Cada teste declara as respostas da API de que precisa, com `server.use(...)`. As exceções são
// as listas que as telas de membro consultam sozinhas, que têm uma resposta padrão: os projetos
// (só o Atlas, trocado por `projectsAnswers`) e os membros (só a própria pessoa, trocado por
// `membersBackend`). O `resetHandlers` volta sempre para estas.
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
);
