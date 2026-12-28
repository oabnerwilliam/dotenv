import { randomUUID } from 'node:crypto';
import { apiErrorSchema, meSchema } from '@env/shared';
import type { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { IdentityVerifier } from '../src/auth/identity-verifier';
import { JWKS } from '../src/auth/token-verifier';
import { ENV, type Env } from '../src/config/env';
import { PrismaService } from '../src/prisma/prisma.service';
import * as teamCreation from '../src/team/team-creation';
import { TeamService } from '../src/team/team.service';
import { createApp } from './create-app';
import { createIdentityStub, createTestAuth } from './support/auth';
import { resetDb } from './support/reset-db';

const OWNER = 'dono@acme.example';
const GUEST = 'visita@acme.example';
// Sem `fields`: não há campo do formulário que resolva.
const ALREADY_IN_TEAM = { code: 'CONFLICT', message: 'Esta conta já faz parte de uma equipe.' };
const ADDRESS_TAKEN = {
  code: 'CONFLICT',
  message: 'Este endereço já está em uso.',
  fields: { slug: 'Este endereço já está em uso.' },
};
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
  let env: Env;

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
    env = app.get<Env>(ENV);
  });

  beforeEach(async () => {
    await resetDb(prisma);
    identity.reset();
    // As chaves são lidas a cada requisição: cada teste liga a que precisa.
    env.OPEN_TEAMS = false;
    env.TEAM_CREATION_LIMIT = 3;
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

  // Equipes que a pessoa já criou e das quais saiu (ou que ficaram sem ela): contam no limite.
  async function createdBefore(userId: string, howMany: number) {
    for (let index = 0; index < howMany; index += 1) {
      await prisma.team.create({
        data: { name: `Antiga ${index}`, slug: `antiga-${index}`, createdById: userId },
      });
    }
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
    const owner = await prisma.user.findUniqueOrThrow({ where: { supabaseId } });
    await expect(
      prisma.team.findFirstOrThrow({
        include: { memberships: { include: { user: true } }, projects: true },
      }),
    ).resolves.toMatchObject({
      // Nasce oculta da busca e com o criador registrado, para o limite por conta.
      discoverable: false,
      createdById: owner.id,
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

  describe('quem pode criar', () => {
    it('com a chave desligada, outra pessoa recebe 403 e nada é gravado', async () => {
      const response = await postTeam(person(GUEST).token);

      expect(response.status).toBe(403);
      expect(apiErrorSchema.parse(response.body)).toEqual({
        code: 'FORBIDDEN',
        message: 'Esta conta não pode criar a equipe.',
      });
      await expect(counts()).resolves.toEqual(NOTHING);
    });

    it('com a chave desligada, o dono continua criando', async () => {
      expect((await postTeam(person(OWNER).token)).status).toBe(201);
    });

    it('com a chave ligada, qualquer pessoa com e-mail verificado cria a sua equipe e vira admin', async () => {
      env.OPEN_TEAMS = true;
      const { supabaseId, token } = person(GUEST);

      const response = await postTeam(token);

      expect(response.status).toBe(201);
      expect(meSchema.parse(response.body)).toMatchObject({
        state: 'member',
        role: 'admin',
        user: { email: GUEST },
        team: { slug: 'acme' },
      });
      const user = await prisma.user.findUniqueOrThrow({ where: { supabaseId } });
      await expect(prisma.team.findFirstOrThrow()).resolves.toMatchObject({
        discoverable: false,
        createdById: user.id,
      });
    });

    // O token diz ser o dono, mas o Google não confirmou: vale a regra da fase 1, com ou sem a chave.
    it.each([false, true])('e-mail não verificado recebe 403 com a chave %s', async (open) => {
      env.OPEN_TEAMS = open;

      const response = await postTeam(person(undefined).token);

      expect(response.status).toBe(403);
      expect(apiErrorSchema.parse(response.body).code).toBe('FORBIDDEN');
      await expect(counts()).resolves.toEqual(NOTHING);
    });

    // As equipes se somam: a segunda pessoa cria a dela, com o mesmo nome de projeto e de equipe.
    it('com a chave ligada, duas pessoas criam equipes separadas, cada uma com a sua', async () => {
      env.OPEN_TEAMS = true;

      const first = await postTeam(person(GUEST).token);
      const second = await postTeam(person('outra@acme.example').token, {
        name: 'Vega',
        slug: 'vega',
        project: { name: 'Atlas', slug: 'atlas' },
      });

      expect([first.status, second.status]).toEqual([201, 201]);
      await expect(counts()).resolves.toEqual({ teams: 2, users: 2, memberships: 2, projects: 2 });
      const teamIds = (await prisma.team.findMany()).map((team) => team.id);
      const links = await prisma.membership.findMany();
      expect(links.map((link) => link.teamId).sort()).toEqual(teamIds.sort());
    });
  });

  describe('limite de equipes por conta', () => {
    it('com duas equipes já criadas, a terceira passa', async () => {
      env.OPEN_TEAMS = true;
      const { supabaseId, token } = person(GUEST);
      const user = await prisma.user.create({
        data: { supabaseId, email: GUEST, name: 'Visita' },
      });
      await createdBefore(user.id, 2);

      expect((await postTeam(token)).status).toBe(201);
    });

    // A pessoa saiu das equipes que criou (ou elas ficaram sem ninguém), mas o limite é de quantas
    // criou ao todo: sem isso, criar, sair e criar de novo seria um laço sem fim.
    it('com o limite alcançado, recusa com 429 e nada é gravado, mesmo sem vínculo', async () => {
      env.OPEN_TEAMS = true;
      const { supabaseId, token } = person(GUEST);
      const user = await prisma.user.create({
        data: { supabaseId, email: GUEST, name: 'Visita' },
      });
      await createdBefore(user.id, 3);

      const response = await postTeam(token);

      expect(response.status).toBe(429);
      expect(apiErrorSchema.parse(response.body)).toEqual({
        code: 'RATE_LIMITED',
        message: 'Você já criou o máximo de equipes permitido (3).',
      });
      await expect(counts()).resolves.toEqual({ ...NOTHING, teams: 3, users: 1 });
    });

    it('o limite vem da variável', async () => {
      env.OPEN_TEAMS = true;
      env.TEAM_CREATION_LIMIT = 1;
      const { supabaseId, token } = person(GUEST);
      const user = await prisma.user.create({
        data: { supabaseId, email: GUEST, name: 'Visita' },
      });
      await createdBefore(user.id, 1);

      expect((await postTeam(token)).status).toBe(429);
    });

    // O dono dispensa a chave, não o limite.
    it('o dono também respeita o limite', async () => {
      const { supabaseId, token } = person(OWNER);
      const user = await prisma.user.create({
        data: { supabaseId, email: OWNER, name: 'Dono' },
      });
      await createdBefore(user.id, 3);

      expect((await postTeam(token)).status).toBe(429);
    });

    it('a equipe de outra pessoa, e a que já existia sem criador, não contam', async () => {
      env.OPEN_TEAMS = true;
      env.TEAM_CREATION_LIMIT = 1;
      const other = await prisma.user.create({
        data: { supabaseId: randomUUID(), email: 'outra@acme.example', name: 'Outra' },
      });
      await createdBefore(other.id, 1);
      // A equipe de antes da fase 4: sem criador.
      await prisma.team.create({ data: { name: 'Antiga', slug: 'sem-criador' } });

      expect((await postTeam(person(GUEST).token)).status).toBe(201);
    });

    // Duas criações ao mesmo tempo: a unicidade do vínculo no banco deixa passar uma só.
    it('requisições simultâneas criam uma só equipe: um 201 e os outros 409', async () => {
      env.OPEN_TEAMS = true;
      const { supabaseId, token } = person(GUEST);
      const user = await prisma.user.create({
        data: { supabaseId, email: GUEST, name: 'Visita' },
      });
      // Uma abaixo do limite: se a disputa deixasse passar mais de uma, passaria do limite.
      await createdBefore(user.id, 2);
      identity.holdUntil(5);

      const responses = await Promise.all(
        Array.from({ length: 5 }, (_, index) =>
          postTeam(token, { ...BODY, slug: `corrida-${index}` }),
        ),
      );

      expect(responses.map((response) => response.status).sort()).toEqual([
        201, 409, 409, 409, 409,
      ]);
      for (const response of responses.filter(({ status }) => status === 409)) {
        expect(response.body).toEqual(ALREADY_IN_TEAM);
      }
      await expect(prisma.team.count({ where: { createdById: user.id } })).resolves.toBe(3);
      await expect(prisma.membership.count()).resolves.toBe(1);
    });
  });

  it('requisições simultâneas do dono criam uma só equipe: um 201 e os outros 409', async () => {
    const { token } = person(OWNER);
    identity.holdUntil(5);

    const responses = await Promise.all(Array.from({ length: 5 }, () => postTeam(token)));

    expect(responses.map((response) => response.status).sort()).toEqual([201, 409, 409, 409, 409]);
    await expect(counts()).resolves.toEqual(ONE_EACH);
  });

  describe('endereço da equipe', () => {
    it('um endereço que já existe responde 409 no campo e não grava nada', async () => {
      env.OPEN_TEAMS = true;
      await prisma.team.create({ data: { name: 'Outra', slug: 'acme' } });

      const response = await postTeam(person(GUEST).token);

      expect(response.status).toBe(409);
      expect(apiErrorSchema.parse(response.body)).toEqual(ADDRESS_TAKEN);
      await expect(counts()).resolves.toEqual({ ...NOTHING, teams: 1 });
    });

    // Duas pessoas diferentes disputando o mesmo endereço ao mesmo tempo: o índice único do banco
    // deixa passar uma só, e a outra recebe o 409 no campo (e não um erro interno).
    it('duas pessoas criando o mesmo endereço ao mesmo tempo: um 201 e um 409 no campo', async () => {
      env.OPEN_TEAMS = true;
      const first = person(GUEST);
      const second = person('outra@acme.example');
      identity.holdUntil(2);

      const responses = await Promise.all([postTeam(first.token), postTeam(second.token)]);

      expect(responses.map((response) => response.status).sort()).toEqual([201, 409]);
      const refused = responses.find(({ status }) => status === 409);
      expect(apiErrorSchema.parse(refused?.body)).toEqual(ADDRESS_TAKEN);
      await expect(prisma.team.count()).resolves.toBe(1);
    });

    // O que a recusa não pode fazer: contar como equipe criada (gastar o limite).
    it('a recusa por endereço repetido não gasta o limite', async () => {
      env.OPEN_TEAMS = true;
      env.TEAM_CREATION_LIMIT = 1;
      await prisma.team.create({ data: { name: 'Outra', slug: 'acme' } });
      const { token } = person(GUEST);

      expect((await postTeam(token)).status).toBe(409);
      const retry = await postTeam(token, { ...BODY, slug: 'acme-2' });

      expect(retry.status).toBe(201);
    });

    // A conferência de endereço passou, e outra pessoa ficou com ele antes da gravação: o banco
    // decide, e a resposta é a mesma do caso comum.
    it('quem perde o endereço no meio da gravação recebe o mesmo 409 no campo', async () => {
      env.OPEN_TEAMS = true;
      const service = app.get(TeamService) as unknown as {
        assertAddressFree: (db: unknown, slug: string) => Promise<void>;
      };
      const original = service.assertAddressFree.bind(service);
      const check = jest
        .spyOn(service, 'assertAddressFree')
        .mockImplementationOnce(async (db, slug) => {
          await original(db, slug);
          await prisma.team.create({ data: { name: 'Outra', slug: 'acme' } });
        });

      const response = await postTeam(person(GUEST).token);
      check.mockRestore();

      expect(response.status).toBe(409);
      expect(response.body).toEqual(ADDRESS_TAKEN);
      await expect(counts()).resolves.toEqual({ ...NOTHING, teams: 1 });
    });
  });

  // No Postgres, cada consulta da transação já vê o que outra requisição acabou de gravar. A que
  // perde a disputa pelo vínculo não pode ouvir que o endereço está em uso: aqui a vencedora grava
  // logo depois da última conferência, com outro endereço.
  it('quem perde a disputa no meio das conferências ouve que já faz parte de uma equipe', async () => {
    const { supabaseId, token } = person(OWNER);
    const service = app.get(TeamService) as unknown as {
      assertAddressFree: (db: unknown, slug: string) => Promise<void>;
    };
    const original = service.assertAddressFree.bind(service);
    const check = jest
      .spyOn(service, 'assertAddressFree')
      .mockImplementationOnce(async (db, slug) => {
        await original(db, slug);
        await prisma.team.create({
          data: {
            name: 'Vencedora',
            slug: 'vencedora',
            memberships: {
              create: {
                role: 'admin',
                user: { create: { supabaseId, email: OWNER, name: 'Vencedora' } },
              },
            },
          },
        });
      });

    const response = await postTeam(token);
    check.mockRestore();

    expect(response.status).toBe(409);
    expect(response.body).toEqual(ALREADY_IN_TEAM);
    await expect(counts()).resolves.toEqual({ ...ONE_EACH, projects: 0 });
  });

  // A requisição vencedora grava a equipe e o vínculo de uma vez, no meio das conferências da que
  // perde. A conferência seguinte já enxerga essa equipe, mas a resposta continua sendo a do vínculo.
  async function winnerTeam(userId: string, slug: string) {
    await prisma.team.create({
      data: {
        name: 'Vencedora',
        slug,
        createdById: userId,
        memberships: { create: { userId, role: 'admin' } },
      },
    });
  }

  it('quem perde a disputa antes da conferência do limite não ouve que estourou o limite', async () => {
    env.OPEN_TEAMS = true;
    const { supabaseId, token } = person(GUEST);
    const user = await prisma.user.create({ data: { supabaseId, email: GUEST, name: 'Visita' } });
    // Uma abaixo do limite: a equipe da vencedora é a que o completa.
    await createdBefore(user.id, 2);
    const original = teamCreation.creationLimitReached;
    const check = jest
      .spyOn(teamCreation, 'creationLimitReached')
      .mockImplementationOnce(async (...args) => {
        await winnerTeam(user.id, 'vencedora');
        return original(...args);
      });

    const response = await postTeam(token);
    check.mockRestore();

    expect(response.status).toBe(409);
    expect(response.body).toEqual(ALREADY_IN_TEAM);
  });

  it('quem perde a disputa antes da conferência do endereço não ouve que ele está em uso', async () => {
    env.OPEN_TEAMS = true;
    const { supabaseId, token } = person(GUEST);
    const user = await prisma.user.create({ data: { supabaseId, email: GUEST, name: 'Visita' } });
    const service = app.get(TeamService) as unknown as {
      assertAddressFree: (db: unknown, slug: string) => Promise<void>;
    };
    const original = service.assertAddressFree.bind(service);
    const check = jest
      .spyOn(service, 'assertAddressFree')
      .mockImplementationOnce(async (db, slug) => {
        // O mesmo endereço, como no clique repetido em "Criar equipe".
        await winnerTeam(user.id, slug);
        await original(db, slug);
      });

    const response = await postTeam(token);
    check.mockRestore();

    expect(response.status).toBe(409);
    expect(response.body).toEqual(ALREADY_IN_TEAM);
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

  // Uma pessoa participa de uma equipe só. A recusa vem de uma conferência de vínculo, antes de
  // gravar qualquer coisa; o índice único de `memberships.user_id` fica como garantia no banco.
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

  // O mesmo e-mail, em outra conta, de quem já criou a equipe: é a mesma pessoa, que já tem vínculo.
  it('o dono que já criou a equipe e tenta de novo com outra conta recebe 409 sem fields', async () => {
    expect((await postTeam(person(OWNER).token)).status).toBe(201);

    const response = await postTeam(person(OWNER).token, {
      name: 'Vega',
      slug: 'vega',
      project: { name: 'Lyra', slug: 'lyra' },
    });

    expect(response.status).toBe(409);
    expect(apiErrorSchema.parse(response.body)).toEqual(ALREADY_IN_TEAM);
    await expect(counts()).resolves.toEqual(ONE_EACH);
  });

  // E-mail e conta em linhas diferentes, com uma delas membro de outra equipe. A recusa vem antes
  // de `saveUser`, que gravaria nas duas linhas: nenhuma pode mudar.
  it.each(['do e-mail', 'da conta'] as const)(
    'com e-mail e conta separados e o vínculo na linha %s, não muda nada',
    async (linked) => {
      const { supabaseId, token } = person(OWNER);
      const team = await prisma.team.create({ data: { name: 'Vega', slug: 'vega' } });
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

  // Controle dos testes acima: com outra equipe existente e sem vínculo anterior, a criação passa.
  // A recusa lá vem do vínculo, não de a equipe já existir.
  it('com outra equipe existente, o dono sem vínculo cria a sua', async () => {
    await prisma.team.create({ data: { name: 'Vega', slug: 'vega' } });

    expect((await postTeam(person(OWNER).token)).status).toBe(201);
    await expect(counts()).resolves.toEqual({ ...ONE_EACH, teams: 2 });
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

  // Campos a mais são descartados: ninguém escolhe `discoverable`, `createdById` ou `teamId` pelo
  // corpo.
  it('ignora campos que não fazem parte do contrato', async () => {
    const stranger = await prisma.user.create({
      data: { supabaseId: randomUUID(), email: 'outra@acme.example', name: 'Outra' },
    });
    const { supabaseId, token } = person(OWNER);

    const response = await postTeam(token, {
      ...BODY,
      discoverable: true,
      createdById: stranger.id,
      project: { ...BODY.project, ticketRegex: '.*' },
    });

    expect(response.status).toBe(201);
    const creator = await prisma.user.findUniqueOrThrow({ where: { supabaseId } });
    await expect(prisma.team.findFirstOrThrow()).resolves.toMatchObject({
      discoverable: false,
      createdById: creator.id,
    });
    await expect(prisma.project.findFirstOrThrow()).resolves.toMatchObject({
      ticketRegex: '[A-Z]+-\\d+',
    });
  });

  it('sem token responde 401', async () => {
    await request(app.getHttpServer()).post('/team').send(BODY).expect(401);
  });
});
