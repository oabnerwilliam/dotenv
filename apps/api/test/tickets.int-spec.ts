import { apiErrorSchema, ticketSearchSchema } from '@env/shared';
import { type INestApplication, Logger } from '@nestjs/common';
import { ProviderRegistry } from '../src/adapters/registry';
import { IdentityVerifier } from '../src/auth/identity-verifier';
import { JWKS } from '../src/auth/token-verifier';
import { BASE_URL_RESOLVER } from '../src/connections/connections.service';
import { PrismaService } from '../src/prisma/prisma.service';
import { createApp } from './create-app';
import { apiClient } from './support/api-client';
import { createIdentityStub, createTestAuth } from './support/auth';
import { fakeProviders, fakeTicket, fakeTickets } from './support/fake-providers';
import { resetDb } from './support/reset-db';
import { connectTracker } from './support/tracker';
import { createTwoTeams } from './support/two-teams';

type Teams = Awaited<ReturnType<typeof createTwoTeams>>;

describe('busca de ticket na conexão de tarefas do projeto', () => {
  let auth: Awaited<ReturnType<typeof createTestAuth>>;
  let app: INestApplication;
  let prisma: PrismaService;
  let teams: Teams;

  beforeAll(async () => {
    auth = await createTestAuth(process.env.SUPABASE_URL as string);
    app = await createApp((builder) =>
      builder
        .overrideProvider(JWKS)
        .useValue(auth.jwks)
        .overrideProvider(IdentityVerifier)
        .useValue(createIdentityStub())
        .overrideProvider(ProviderRegistry)
        .useValue(new ProviderRegistry(fakeProviders))
        .overrideProvider(BASE_URL_RESOLVER)
        .useValue(async () => ['203.0.113.10']),
    );
    prisma = app.get(PrismaService);
  });

  beforeEach(async () => {
    await resetDb(prisma);
    teams = await createTwoTeams(prisma);
    fakeTickets.reset();
    fakeTickets.byKey = {
      'TAREFA-1': fakeTicket('TAREFA-1', 'Corrigir o relatório'),
      'TAREFA-2': fakeTicket('TAREFA-2', 'Filtro por data', 'Em andamento'),
    };
  });

  afterAll(async () => {
    if (prisma) await resetDb(prisma);
    await app?.close();
  });

  const send = apiClient(() => ({ app, auth }));
  const search = (q: string, slug = teams.a.project.slug) =>
    `/projects/${slug}/tickets?q=${encodeURIComponent(q)}`;

  it('qualquer membro busca e recebe os tickets no formato do contrato', async () => {
    await connectTracker(send, teams.a.admin, teams.a.project.slug);
    const res = await send(teams.a.member, 'get', search(' relat '));
    expect(res.status).toBe(200);
    expect(ticketSearchSchema.parse(res.body)).toEqual(res.body);
    expect(res.body).toEqual({
      available: true,
      tickets: [
        {
          key: 'TAREFA-1',
          title: 'Corrigir o relatório',
          status: 'Em teste',
        },
      ],
    });
    expect(fakeTickets.searches).toEqual(['relat']);
    expect(JSON.stringify(res.body)).not.toMatch(/valido|cipher/i);
  });

  it('sem conexão de tarefas, a busca não está disponível e não chama nada', async () => {
    const res = await send(teams.a.member, 'get', search('TAREFA'));
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ available: false, tickets: [] });
    expect(fakeTickets.searches).toEqual([]);
  });

  it('textos da plataforma chegam limpos e cortados', async () => {
    fakeTickets.byKey = {
      'TAREFA-3': fakeTicket('TAREFA-3', `Título\ncom quebra ${'x'.repeat(300)}`, 'S\u0000tatus'),
    };
    await connectTracker(send, teams.a.admin, teams.a.project.slug);
    const res = await send(teams.a.member, 'get', search('TAREFA'));
    const [ticket] = res.body.tickets;
    expect(ticket.title).toMatch(/^Título com quebra x+$/);
    expect(Array.from(ticket.title as string)).toHaveLength(200);
    expect(ticket.status).toBe('S tatus');
  });

  it.each([
    ['invalido', /recusou o token/],
    ['limite', /limite de requisições/],
  ])('plataforma que recusa (%s) responde CONFLICT sem citar o token', async (token, message) => {
    await connectTracker(send, teams.a.admin, teams.a.project.slug, token);
    const res = await send(teams.a.member, 'get', search('TAREFA'));
    expect(res.status).toBe(409);
    expect(apiErrorSchema.parse(res.body).message).toMatch(message);
    // O token falso `limite` é uma palavra comum; o que importa é não ecoar o `invalido`.
    if (token === 'invalido') expect(JSON.stringify(res.body)).not.toContain(token);
  });

  it('a falha vai para o log com o motivo, sem o token nem o texto buscado', async () => {
    const warn = jest.spyOn(Logger.prototype, 'warn').mockImplementation(() => undefined);
    try {
      await connectTracker(send, teams.a.admin, teams.a.project.slug, 'invalido');
      await send(teams.a.member, 'get', search('Checkout secreto'));
      const logged = warn.mock.calls.map((call) => String(call[0])).join('\n');
      expect(logged).toMatch(/Falha ao buscar tickets.*invalid_credential/);
      expect(logged).not.toContain('invalido');
      expect(logged).not.toContain('Checkout secreto');
    } finally {
      warn.mockRestore();
    }
  });

  it('plataforma fora do ar responde CONFLICT', async () => {
    await connectTracker(send, teams.a.admin, teams.a.project.slug);
    fakeTickets.down = true;
    const res = await send(teams.a.member, 'get', search('TAREFA'));
    expect(res.status).toBe(409);
    expect(res.body.code).toBe('CONFLICT');
  });

  it.each(['', 'a', 'x'.repeat(101)])('recusa a busca %j', async (q) => {
    await connectTracker(send, teams.a.admin, teams.a.project.slug);
    const res = await send(teams.a.member, 'get', search(q));
    expect(res.status).toBe(400);
    expect(fakeTickets.searches).toEqual([]);
  });

  it('outra equipe não busca no projeto da Acme', async () => {
    await connectTracker(send, teams.a.admin, teams.a.project.slug);
    const res = await send(teams.b.admin, 'get', search('TAREFA'));
    expect(res.status).toBe(404);
    expect(fakeTickets.searches).toEqual([]);
  });
});
