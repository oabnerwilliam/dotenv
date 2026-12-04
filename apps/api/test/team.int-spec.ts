import { randomUUID } from 'node:crypto';
import { apiErrorSchema, meSchema } from '@env/shared';
import type { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { IdentityVerifier } from '../src/auth/identity-verifier';
import { JWKS } from '../src/auth/token-verifier';
import { PrismaService } from '../src/prisma/prisma.service';
import { TeamService } from '../src/team/team.service';
import { createApp } from './create-app';
import { createIdentityStub, createTestAuth } from './support/auth';
import { resetDb } from './support/reset-db';

const OWNER = 'dono@acme.example';
// Sem `fields`: não há campo do formulário que resolva.
const ALREADY_IN_TEAM = { code: 'CONFLICT', message: 'Esta conta já faz parte de uma equipe.' };
const BODY = {
  name: '  Acme  ',
  slug: 'acme',
  project: { name: 'Atlas', slug: 'atlas' },
};

describe('POST /team', () => {
  const identity = createIdentityStub();
  const previousOwner = process.env.OWNER_EMAIL;
  let auth: Awaited<ReturnType<typeof createTestAuth>>;
  let app: INestApplication;
  let prisma: PrismaService;

  beforeAll(async () => {
    // Com maiúsculas e espaços: a comparação precisa ser entre e-mails normalizados.
    process.env.OWNER_EMAIL = '  Dono@Acme.Example ';
    auth = await createTestAuth(process.env.SUPABASE_URL as string);
    app = await createApp((builder) =>
      builder
        .overrideProvider(JWKS)
        .useValue(auth.jwks)
        .overrideProvider(IdentityVerifier)
        .useValue(identity),
    );
    prisma = app.get(PrismaService);
  });

  beforeEach(async () => {
    await resetDb(prisma);
    identity.reset();
  });

  afterAll(async () => {
    process.env.OWNER_EMAIL = previousOwner;
    if (prisma) await resetDb(prisma);
    await app?.close();
  });

  function person(verified?: string) {
    const supabaseId = randomUUID();
    if (verified) identity.emails.set(supabaseId, verified);
    const token = auth.signToken({ claims: { sub: supabaseId, email: verified ?? OWNER } });
    return { supabaseId, token };
  }

  async function postTeam(token: Promise<string>, body: object = BODY) {
    return request(app.getHttpServer())
      .post('/team')
      .set('Authorization', `Bearer ${await token}`)
      .send(body);
  }

  async function counts() {
    const [teams, users, memberships, projects] = await Promise.all([
      prisma.team.count(),
      prisma.user.count(),
      prisma.membership.count(),
      prisma.project.count(),
    ]);
    return { teams, users, memberships, projects };
  }

  const NOTHING = { teams: 0, users: 0, memberships: 0, projects: 0 };
  const ONE_EACH = { teams: 1, users: 1, memberships: 1, projects: 1 };

  it('o dono cria a equipe, vira admin e ganha o primeiro projeto', async () => {
    const { supabaseId, token } = person(OWNER);

    const response = await postTeam(token);

    expect(response.status).toBe(201);
    const me = meSchema.parse(response.body);
    expect(me).toMatchObject({
      state: 'member',
      role: 'admin',
      user: { email: OWNER, name: 'Pessoa de Teste' },
      team: { name: 'Acme', slug: 'acme' },
      defaultProjectSlug: 'atlas',
    });
    await expect(counts()).resolves.toEqual(ONE_EACH);
    await expect(
      prisma.team.findFirstOrThrow({
        include: { memberships: { include: { user: true } }, projects: true },
      }),
    ).resolves.toMatchObject({
      singleton: true,
      memberships: [{ role: 'admin', user: { supabaseId, email: OWNER } }],
      projects: [
        {
          name: 'Atlas',
          slug: 'atlas',
          ticketRegex: '[A-Z]+-\\d+',
          defaultDuration: 'D1',
          validateConsistency: true,
          archivedAt: null,
        },
      ],
    });

    const again = await request(app.getHttpServer())
      .get('/me')
      .set('Authorization', `Bearer ${await token}`)
      .expect(200);
    expect(again.body).toEqual(response.body);
  });

  it('requisições simultâneas criam uma só equipe: um 201 e os outros 409', async () => {
    const { token } = person(OWNER);
    identity.holdUntil(5);

    const responses = await Promise.all(Array.from({ length: 5 }, () => postTeam(token)));

    expect(responses.map((response) => response.status).sort()).toEqual([201, 409, 409, 409, 409]);
    await expect(counts()).resolves.toEqual(ONE_EACH);
  });

  // A garantia da requisição acima é do banco, não da conferência feita no código.
  it('o banco recusa uma segunda equipe principal', async () => {
    await prisma.team.create({ data: { name: 'Acme', slug: 'acme' } });

    await expect(
      prisma.team.create({ data: { name: 'Vega', slug: 'vega' } }),
    ).rejects.toMatchObject({ code: 'P2002' });
  });

  // No Postgres, cada consulta da transação já vê o que outra requisição acabou de gravar. A que
  // perde a disputa não pode ouvir que "já faz parte de uma equipe": aqui a vencedora grava logo
  // depois da conferência da equipe principal.
  it('quem perde a disputa no meio das conferências ouve que a equipe já foi criada', async () => {
    const { supabaseId, token } = person(OWNER);
    const service = app.get(TeamService) as unknown as {
      mainTeamExists: (db: unknown) => Promise<boolean>;
    };
    const original = service.mainTeamExists.bind(service);
    const check = jest.spyOn(service, 'mainTeamExists').mockImplementationOnce(async (db) => {
      const exists = await original(db);
      await prisma.team.create({
        data: {
          name: 'Acme',
          slug: 'acme',
          memberships: {
            create: {
              role: 'admin',
              user: { create: { supabaseId, email: OWNER, name: 'Vencedora' } },
            },
          },
        },
      });
      return exists;
    });

    const response = await postTeam(token);
    check.mockRestore();

    expect(response.status).toBe(409);
    expect(response.body).toEqual({ code: 'CONFLICT', message: 'A equipe já foi criada.' });
    await expect(counts()).resolves.toEqual({ ...ONE_EACH, projects: 0 });
  });

  it('com a equipe já criada responde 409 sem fields', async () => {
    const { token } = person(OWNER);
    expect((await postTeam(token)).status).toBe(201);

    const response = await postTeam(person(OWNER).token, {
      name: 'Vega',
      slug: 'vega',
      project: { name: 'Lyra', slug: 'lyra' },
    });

    expect(response.status).toBe(409);
    expect(apiErrorSchema.parse(response.body)).toEqual({
      code: 'CONFLICT',
      message: 'A equipe já foi criada.',
    });
    await expect(counts()).resolves.toEqual(ONE_EACH);
  });

  // O slug repetido (só possível com uma equipe de teste) faz o banco recusar no meio da
  // transação, depois de gravar a pessoa: nada pode sobrar. Como a equipe principal não existe,
  // a resposta não pode dizer que ela já foi criada.
  it('unicidade sem equipe principal não vira "já foi criada"', async () => {
    await prisma.team.create({ data: { name: 'Outra', slug: 'acme', singleton: false } });

    const response = await postTeam(person(OWNER).token);

    expect(response.status).toBe(500);
    expect(apiErrorSchema.parse(response.body).code).toBe('INTERNAL');
    await expect(counts()).resolves.toEqual({ ...NOTHING, teams: 1 });
  });

  // O e-mail verificado está num `User` e a conta do token em outro (ADR 0003).
  it('o dono com e-mail e conta em linhas diferentes cria a equipe', async () => {
    const { supabaseId, token } = person(OWNER);
    await prisma.user.create({
      data: { supabaseId, email: 'antigo@acme.example', name: 'Antigo' },
    });
    const owner = await prisma.user.create({
      data: { supabaseId: randomUUID(), email: OWNER, name: 'Dono' },
    });

    const response = await postTeam(token);

    expect(response.status).toBe(201);
    expect(meSchema.parse(response.body)).toMatchObject({
      state: 'member',
      user: { id: owner.id, email: OWNER },
    });
    await expect(counts()).resolves.toEqual({ ...ONE_EACH, users: 2 });
  });

  it('reaproveita o User do dono que já existia', async () => {
    const old = await prisma.user.create({
      data: { supabaseId: randomUUID(), email: OWNER, name: 'Antigo' },
    });
    const { supabaseId, token } = person(OWNER);

    const response = await postTeam(token);

    expect(response.status).toBe(201);
    await expect(prisma.user.findMany()).resolves.toMatchObject([{ id: old.id, supabaseId }]);
  });

  // Para quando houver várias equipes. Hoje a conferência da equipe principal barra antes; aqui a
  // equipe existente não é a principal, e quem recusa é a conferência de vínculo, antes de gravar
  // qualquer coisa. O índice único de `memberships.user_id` fica como garantia no banco.
  it.each([
    ['pelo e-mail, com outra conta', { email: OWNER, sameAccount: false }],
    ['pela conta, com outro e-mail', { email: 'antigo@acme.example', sameAccount: true }],
  ])(
    'quem já é membro de outra equipe, achado %s, não muda nada',
    async (_label, { email, sameAccount }) => {
      const { supabaseId, token } = person(OWNER);
      // Slugs diferentes dos de `BODY`: a recusa não pode vir deles.
      await prisma.team.create({
        data: {
          name: 'Vega',
          slug: 'vega',
          singleton: false,
          projects: { create: { name: 'Lyra', slug: 'lyra' } },
          memberships: {
            create: {
              role: 'member',
              user: {
                create: {
                  supabaseId: sameAccount ? supabaseId : randomUUID(),
                  email,
                  name: 'Antes',
                },
              },
            },
          },
        },
      });
      const snapshot = () =>
        Promise.all([
          prisma.team.findMany(),
          prisma.user.findMany(),
          prisma.membership.findMany(),
          prisma.project.findMany(),
        ]);
      const before = await snapshot();

      const response = await postTeam(token);

      expect(response.status).toBe(409);
      expect(response.body).toEqual(ALREADY_IN_TEAM);
      await expect(snapshot()).resolves.toEqual(before);
    },
  );

  // E-mail e conta em linhas diferentes, com uma delas membro de outra equipe. A recusa vem antes
  // de `saveUser`, que gravaria nas duas linhas: nenhuma pode mudar.
  it.each(['do e-mail', 'da conta'] as const)(
    'com e-mail e conta separados e o vínculo na linha %s, não muda nada',
    async (linked) => {
      const { supabaseId, token } = person(OWNER);
      const team = await prisma.team.create({
        data: { name: 'Vega', slug: 'vega', singleton: false },
      });
      const byEmail = await prisma.user.create({
        data: { supabaseId: randomUUID(), email: OWNER, name: 'Pelo e-mail' },
      });
      const byAccount = await prisma.user.create({
        data: { supabaseId, email: 'antigo@acme.example', name: 'Pela conta' },
      });
      await prisma.membership.create({
        data: {
          teamId: team.id,
          userId: linked === 'do e-mail' ? byEmail.id : byAccount.id,
          role: 'member',
        },
      });
      const snapshot = () =>
        Promise.all([
          prisma.user.findMany({ orderBy: { id: 'asc' } }),
          prisma.membership.findMany(),
        ]);
      const before = await snapshot();

      const response = await postTeam(token);

      expect(response.status).toBe(409);
      expect(response.body).toEqual(ALREADY_IN_TEAM);
      await expect(snapshot()).resolves.toEqual(before);
      await expect(counts()).resolves.toEqual({ teams: 1, users: 2, memberships: 1, projects: 0 });
    },
  );

  it('depois do 409, a conta continua na própria equipe', async () => {
    const { supabaseId, token } = person(OWNER);
    const team = await prisma.team.create({
      data: {
        name: 'Vega',
        slug: 'vega',
        singleton: false,
        memberships: {
          create: {
            role: 'member',
            user: { create: { supabaseId, email: 'antigo@acme.example', name: 'Antes' } },
          },
        },
      },
    });

    expect((await postTeam(token)).status).toBe(409);

    const me = await request(app.getHttpServer())
      .get('/me')
      .set('Authorization', `Bearer ${await token}`)
      .expect(200);
    expect(meSchema.parse(me.body)).toMatchObject({
      state: 'member',
      role: 'member',
      team: { id: team.id, slug: 'vega' },
    });
  });

  // Controle dos testes acima: com uma equipe não principal e sem vínculo anterior, a criação
  // passa. A recusa lá vem do vínculo, não da equipe que já existe.
  it('com uma equipe que não é a principal, o dono sem vínculo cria a equipe', async () => {
    await prisma.team.create({ data: { name: 'Vega', slug: 'vega', singleton: false } });

    expect((await postTeam(person(OWNER).token)).status).toBe(201);
    await expect(counts()).resolves.toEqual({ ...ONE_EACH, teams: 2 });
  });

  it.each([
    ['outra pessoa', 'outra@acme.example'],
    // O token diz ser o dono, mas o Google não confirmou.
    ['e-mail não verificado', undefined],
  ])('recusa %s com 403', async (_label, verified) => {
    const response = await postTeam(person(verified).token);

    expect(response.status).toBe(403);
    expect(apiErrorSchema.parse(response.body)).toEqual({
      code: 'FORBIDDEN',
      message: 'Esta conta não pode criar a equipe.',
    });
    await expect(counts()).resolves.toEqual(NOTHING);
  });

  it('quem não é o dono recebe 403 mesmo com a equipe criada', async () => {
    await prisma.team.create({ data: { name: 'Acme', slug: 'acme' } });

    expect((await postTeam(person('outra@acme.example').token)).status).toBe(403);
  });

  it('corpo inválido responde 400 com o erro de cada campo', async () => {
    const response = await postTeam(person(OWNER).token, {
      name: '   ',
      slug: 'Com Espaço',
      project: { name: 'a'.repeat(61), slug: '-x' },
    });

    expect(response.status).toBe(400);
    const error = apiErrorSchema.parse(response.body);
    expect(error.code).toBe('VALIDATION');
    expect(Object.keys(error.fields ?? {}).sort()).toEqual([
      'name',
      'project.name',
      'project.slug',
      'slug',
    ]);
    await expect(counts()).resolves.toEqual(NOTHING);
  });

  // Campos a mais são descartados: ninguém escolhe `singleton` ou `teamId` pelo corpo.
  it('ignora campos que não fazem parte do contrato', async () => {
    const response = await postTeam(person(OWNER).token, {
      ...BODY,
      singleton: false,
      project: { ...BODY.project, ticketRegex: '.*' },
    });

    expect(response.status).toBe(201);
    await expect(prisma.team.findFirstOrThrow()).resolves.toMatchObject({ singleton: true });
    await expect(prisma.project.findFirstOrThrow()).resolves.toMatchObject({
      ticketRegex: '[A-Z]+-\\d+',
    });
  });

  it('sem token responde 401', async () => {
    await request(app.getHttpServer()).post('/team').send(BODY).expect(401);
  });
});
