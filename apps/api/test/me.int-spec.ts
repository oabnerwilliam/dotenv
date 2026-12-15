import { randomUUID } from 'node:crypto';
import { apiErrorSchema, meSchema, type Role } from '@env/shared';
import { type INestApplication, Logger } from '@nestjs/common';
import request from 'supertest';
import { IdentityVerifier } from '../src/auth/identity-verifier';
import { JWKS } from '../src/auth/token-verifier';
import { ENV, type Env } from '../src/config/env';
import { PrismaService } from '../src/prisma/prisma.service';
import { createApp } from './create-app';
import { createIdentityStub, createTestAuth } from './support/auth';
import { raceUnderTeamLock } from './support/hold-team-lock';
import { resetDb } from './support/reset-db';
import { createTwoTeams } from './support/two-teams';

const OWNER = 'dono@acme.example';
const GUEST = 'convidada@acme.example';

describe('GET /me', () => {
  const identity = createIdentityStub();
  let auth: Awaited<ReturnType<typeof createTestAuth>>;
  let app: INestApplication;
  let prisma: PrismaService;
  let env: Env;

  beforeAll(async () => {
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
    // As chaves são lidas a cada requisição: cada teste liga a que precisa.
    env.OPEN_TEAMS = false;
    env.TEAM_CREATION_LIMIT = 3;
    identity.reset();
    identity.verifiedEmail.mockClear();
    identity.accountExists.mockClear();
  });

  afterAll(async () => {
    if (prisma) await resetDb(prisma);
    await app?.close();
  });

  /** Uma pessoa com token; `verified` é o e-mail que o Google confirmou (ou nenhum). */
  function person(verified?: string, claims: Record<string, unknown> = {}) {
    const supabaseId = randomUUID();
    if (verified) identity.emails.set(supabaseId, verified);
    const token = auth.signToken({
      claims: { sub: supabaseId, email: verified ?? 'sem-verificacao@acme.example', ...claims },
    });
    return { supabaseId, token };
  }

  async function getMe(token: Promise<string>) {
    const response = await request(app.getHttpServer())
      .get('/me')
      .set('Authorization', `Bearer ${await token}`)
      .expect(200);
    // O contrato não aceita campos faltando; a comparação pega os que sobrarem.
    const me = meSchema.parse(response.body);
    expect(response.body).toEqual(me);
    return me;
  }

  async function invite(teams: Awaited<ReturnType<typeof createTwoTeams>>['a'], role: Role) {
    return prisma.invite.create({
      data: { teamId: teams.team.id, email: GUEST, role, invitedById: teams.admin.id },
    });
  }

  it('sem token responde 401', async () => {
    const response = await request(app.getHttpServer()).get('/me').expect(401);

    expect(apiErrorSchema.parse(response.body).code).toBe('UNAUTHENTICATED');
  });

  describe('membro', () => {
    it('recebe a própria equipe, papel e o projeto ativo mais antigo dela', async () => {
      const { a, b } = await createTwoTeams(prisma);
      // Na equipe B há um projeto arquivado mais antigo; na A, um mais antigo que todos.
      await prisma.project.create({
        data: {
          teamId: a.team.id,
          name: 'Da outra equipe',
          slug: 'da-outra',
          createdAt: new Date('2020-01-01T00:00:00Z'),
        },
      });
      await prisma.project.create({
        data: {
          teamId: b.team.id,
          name: 'Arquivado',
          slug: 'arquivado',
          createdAt: new Date('2021-01-01T00:00:00Z'),
          archivedAt: new Date(),
        },
      });
      await prisma.project.create({
        data: { teamId: b.team.id, name: 'Mais novo', slug: 'mais-novo' },
      });

      const me = await getMe(
        auth.signToken({ claims: { sub: b.member.supabaseId, email: 'x@acme.example' } }),
      );

      expect(me).toEqual({
        state: 'member',
        user: { id: b.member.id, name: b.member.name, email: b.member.email, avatarUrl: null },
        team: { id: b.team.id, name: b.team.name, slug: b.team.slug },
        role: 'member',
        defaultProjectSlug: b.project.slug,
      });
      // Equipe e papel vêm do banco: o Supabase não é consultado para quem já é membro.
      expect(identity.verifiedEmail).not.toHaveBeenCalled();
    });

    it('sem projeto ativo recebe defaultProjectSlug null', async () => {
      const { a } = await createTwoTeams(prisma);
      await prisma.project.updateMany({
        where: { teamId: a.team.id },
        data: { archivedAt: new Date() },
      });

      const me = await getMe(auth.signToken({ claims: { sub: a.admin.supabaseId } }));

      expect(me).toMatchObject({ state: 'member', role: 'admin', defaultProjectSlug: null });
    });
  });

  describe('aceite de convite', () => {
    it.each(['admin', 'member'] as const)(
      'quem tem convite pendente de %s vira membro da equipe que convidou',
      async (role) => {
        const { b } = await createTwoTeams(prisma);
        const pending = await invite(b, role);
        const { supabaseId, token } = person(GUEST, {
          user_metadata: { full_name: 'Convidada', avatar_url: 'https://img.acme.example/c.png' },
        });

        const me = await getMe(token);

        expect(me).toMatchObject({
          state: 'member',
          role,
          team: { id: b.team.id },
          user: {
            name: 'Convidada',
            email: GUEST,
            avatarUrl: 'https://img.acme.example/c.png',
          },
        });
        await expect(
          prisma.invite.findUniqueOrThrow({ where: { id: pending.id } }),
        ).resolves.toMatchObject({ status: 'accepted' });
        await expect(prisma.membership.count({ where: { user: { supabaseId } } })).resolves.toBe(1);
      },
    );

    it('convite cancelado ou já aceito não vale', async () => {
      const { a } = await createTwoTeams(prisma);
      for (const status of ['canceled', 'accepted'] as const) {
        const created = await invite(a, 'member');
        await prisma.invite.update({ where: { id: created.id }, data: { status } });
      }

      const me = await getMe(person(GUEST).token);

      expect(me).toEqual({ state: 'no_team', email: GUEST, canCreateTeam: false });
      await expect(prisma.user.count({ where: { email: GUEST } })).resolves.toBe(0);
    });

    it('com User já existente, liga o vínculo a ele e atualiza o supabaseId', async () => {
      const { a } = await createTwoTeams(prisma);
      const old = await prisma.user.create({
        data: { supabaseId: randomUUID(), email: GUEST, name: 'Nome antigo' },
      });
      await invite(a, 'member');
      const { supabaseId, token } = person(GUEST);

      const me = await getMe(token);

      expect(me).toMatchObject({ state: 'member', user: { id: old.id } });
      await expect(prisma.user.findUniqueOrThrow({ where: { id: old.id } })).resolves.toMatchObject(
        { supabaseId, name: 'Pessoa de Teste' },
      );
    });

    it('com a mesma conta e outro e-mail, reaproveita o User', async () => {
      const { a } = await createTwoTeams(prisma);
      const { supabaseId, token } = person(GUEST);
      const old = await prisma.user.create({
        data: { supabaseId, email: 'antigo@acme.example', name: 'Pessoa' },
      });
      await invite(a, 'member');

      const me = await getMe(token);

      expect(me).toMatchObject({ state: 'member', user: { id: old.id, email: GUEST } });
    });

    // O vínculo é único por pessoa: um convite de outra equipe não a move.
    it('convite de outra equipe para quem já tem vínculo não troca a equipe', async () => {
      const { a, b } = await createTwoTeams(prisma);
      const other = await prisma.invite.create({
        data: { teamId: b.team.id, email: a.member.email, role: 'admin', invitedById: b.admin.id },
      });
      identity.deleted.add(a.member.supabaseId);

      const me = await getMe(person(a.member.email).token);

      expect(me).toMatchObject({ state: 'member', role: 'member', team: { id: a.team.id } });
      await expect(
        prisma.invite.findUniqueOrThrow({ where: { id: other.id } }),
      ).resolves.toMatchObject({ status: 'pending' });
    });

    it('duas chamadas simultâneas respondem member e criam um só vínculo', async () => {
      const { a } = await createTwoTeams(prisma);
      await invite(a, 'member');
      const { supabaseId, token } = person(GUEST);
      identity.holdUntil(2);

      const answers = await Promise.all([getMe(token), getMe(token)]);

      expect(answers.map((me) => me.state)).toEqual(['member', 'member']);
      await expect(prisma.membership.count({ where: { user: { supabaseId } } })).resolves.toBe(1);
    });
  });

  // A conta foi excluída e criada de novo no Supabase: a pessoa já é membro, mas com o id antigo
  // (ADR 0004).
  describe('conta recriada', () => {
    type Teams = Awaited<ReturnType<typeof createTwoTeams>>;

    /** As linhas como estão no banco, para provar que nada mudou. */
    async function rows() {
      const [users, memberships, invites] = await Promise.all([
        prisma.user.findMany({ orderBy: { id: 'asc' } }),
        prisma.membership.findMany({ orderBy: { id: 'asc' } }),
        prisma.invite.findMany({ orderBy: { id: 'asc' } }),
      ]);
      return { users, memberships, invites };
    }

    const userRow = (id: string) => prisma.user.findUniqueOrThrow({ where: { id } });
    const membershipsOf = (userId: string) => prisma.membership.findMany({ where: { userId } });

    function inviteMember(team: Teams['a']) {
      return prisma.invite.create({
        data: {
          teamId: team.team.id,
          email: team.member.email,
          role: 'admin',
          invitedById: team.admin.id,
        },
      });
    }

    it.each([
      ['membro', 'member', undefined],
      // `createTwoTeams` dá um só admin a cada equipe.
      ['único admin', 'admin', undefined],
      ['dono com OWNER_EMAIL', 'admin', OWNER],
    ] as const)(
      'entra como o mesmo membro, com o mesmo papel (%s)',
      async (_label, role, ownerEmail) => {
        const { a } = await createTwoTeams(prisma);
        const target = a[role];
        const email = ownerEmail ?? target.email;
        await prisma.user.update({ where: { id: target.id }, data: { email } });
        const before = await membershipsOf(target.id);
        identity.deleted.add(target.supabaseId);
        const { supabaseId, token } = person(email, {
          user_metadata: { full_name: 'Conta nova', avatar_url: 'https://img.acme.example/n.png' },
        });

        const me = await getMe(token);

        expect(me).toMatchObject({
          state: 'member',
          role,
          team: { id: a.team.id },
          user: {
            id: target.id,
            email,
            name: 'Conta nova',
            avatarUrl: 'https://img.acme.example/n.png',
          },
        });
        // A conta consultada é a antiga, e não a de quem está entrando.
        expect(identity.accountExists.mock.calls).toEqual([[target.supabaseId]]);
        await expect(userRow(target.id)).resolves.toMatchObject({ supabaseId });
        await expect(membershipsOf(target.id)).resolves.toEqual(before);
        await expect(prisma.user.count()).resolves.toBe(4);
      },
    );

    it('os acessos seguintes funcionam', async () => {
      const { a } = await createTwoTeams(prisma);
      identity.deleted.add(a.member.supabaseId);
      const { token } = person(a.member.email);

      const first = await getMe(token);
      const second = await getMe(token);

      expect(first.state).toBe('member');
      expect(second).toEqual(first);
      expect(identity.accountExists).toHaveBeenCalledTimes(1);
      await request(app.getHttpServer())
        .get('/members')
        .set('Authorization', `Bearer ${await token}`)
        .expect(200);
    });

    it('sem e-mail verificado não religa', async () => {
      const { a } = await createTwoTeams(prisma);
      identity.deleted.add(a.member.supabaseId);
      const { token } = person(undefined, { email: a.member.email });
      const before = await rows();

      await expect(getMe(token)).resolves.toEqual({
        state: 'email_unverified',
        email: a.member.email,
      });

      await expect(rows()).resolves.toEqual(before);
      expect(identity.accountExists).not.toHaveBeenCalled();
    });

    it('com a conta antiga existente não religa', async () => {
      const { a } = await createTwoTeams(prisma);
      const { token } = person(a.member.email);
      const before = await rows();

      // O e-mail já é de um membro: criar equipe daria 409, então a tela não a oferece.
      await expect(getMe(token)).resolves.toEqual({
        state: 'no_team',
        email: a.member.email,
        canCreateTeam: false,
      });

      await expect(rows()).resolves.toEqual(before);
    });

    it('com a conta antiga existente, o convite pendente não religa', async () => {
      const { a } = await createTwoTeams(prisma);
      const pending = await inviteMember(a);
      const { token } = person(a.member.email);
      const before = await rows();

      await expect(getMe(token)).resolves.toMatchObject({ state: 'no_team' });

      // Conta, nome e convite continuam como estavam.
      await expect(rows()).resolves.toEqual(before);
      await expect(userRow(a.member.id)).resolves.toMatchObject({
        supabaseId: a.member.supabaseId,
      });
      await expect(
        prisma.invite.findUniqueOrThrow({ where: { id: pending.id } }),
      ).resolves.toMatchObject({ status: 'pending' });
    });

    it('falha ao consultar a conta antiga responde 500 e nada é gravado', async () => {
      const { a } = await createTwoTeams(prisma);
      await inviteMember(a);
      const { token } = person(a.member.email);
      identity.accountExists.mockRejectedValueOnce(new Error('Auth fora'));
      const before = await rows();

      const response = await request(app.getHttpServer())
        .get('/me')
        .set('Authorization', `Bearer ${await token}`)
        .expect(500);

      expect(apiErrorSchema.parse(response.body).code).toBe('INTERNAL');
      await expect(rows()).resolves.toEqual(before);
    });

    it('membro removido não é religado', async () => {
      const { a } = await createTwoTeams(prisma);
      await prisma.membership.delete({ where: { userId: a.member.id } });
      identity.deleted.add(a.member.supabaseId);

      await expect(getMe(person(a.member.email).token)).resolves.toMatchObject({
        state: 'no_team',
      });

      await expect(userRow(a.member.id)).resolves.toMatchObject({
        supabaseId: a.member.supabaseId,
      });
      await expect(membershipsOf(a.member.id)).resolves.toEqual([]);
    });

    // A consulta ao Supabase acontece fora da trava: o vínculo é conferido de novo dentro dela.
    it('quem é removido durante a consulta da conta antiga não é religado', async () => {
      const { a } = await createTwoTeams(prisma);
      identity.accountExists.mockImplementationOnce(async () => {
        await prisma.membership.delete({ where: { userId: a.member.id } });
        return false;
      });

      await expect(getMe(person(a.member.email).token)).resolves.toMatchObject({
        state: 'no_team',
      });

      await expect(userRow(a.member.id)).resolves.toMatchObject({
        supabaseId: a.member.supabaseId,
      });
    });

    it('o convite pendente do mesmo e-mail fica aceito e o papel não muda', async () => {
      const { a } = await createTwoTeams(prisma);
      const pending = await inviteMember(a);
      identity.deleted.add(a.member.supabaseId);

      const me = await getMe(person(a.member.email).token);

      expect(me).toMatchObject({ state: 'member', role: 'member', user: { id: a.member.id } });
      await expect(membershipsOf(a.member.id)).resolves.toHaveLength(1);
      await expect(
        prisma.invite.findUniqueOrThrow({ where: { id: pending.id } }),
      ).resolves.toMatchObject({ status: 'accepted' });
    });

    // O vínculo é achado pelo e-mail, sem filtro de equipe: o resto precisa ficar na equipe dele.
    it('membro de outra equipe volta para a dele e o convite do mesmo e-mail continua pendente', async () => {
      const { a, b } = await createTwoTeams(prisma);
      const other = await prisma.invite.create({
        data: { teamId: a.team.id, email: b.member.email, role: 'admin', invitedById: a.admin.id },
      });
      identity.deleted.add(b.member.supabaseId);
      const { token } = person(b.member.email);

      const me = await getMe(token);

      expect(me).toMatchObject({ state: 'member', role: 'member', team: { id: b.team.id } });
      await expect(
        prisma.invite.findUniqueOrThrow({ where: { id: other.id } }),
      ).resolves.toMatchObject({ status: 'pending' });
      const members = await request(app.getHttpServer())
        .get('/members')
        .set('Authorization', `Bearer ${await token}`)
        .expect(200);
      // Nada da equipe A: os e-mails dela terminam em `acme.example`.
      expect(JSON.stringify(members.body)).not.toContain('acme.example');
    });

    it('o token da conta substituída perde o acesso e não toma o lugar de volta', async () => {
      const { a } = await createTwoTeams(prisma);
      identity.deleted.add(a.admin.supabaseId);
      const { supabaseId, token } = person(a.admin.email);
      await getMe(token);
      // Conta excluída: o Supabase não devolve e-mail verificado para ela.
      const oldToken = auth.signToken({ claims: { sub: a.admin.supabaseId } });

      await expect(getMe(oldToken)).resolves.toMatchObject({ state: 'email_unverified' });
      await request(app.getHttpServer())
        .get('/members')
        .set('Authorization', `Bearer ${await oldToken}`)
        .expect(403);
      await expect(userRow(a.admin.id)).resolves.toMatchObject({ supabaseId });
    });

    // Rastro da troca de conta de um membro, sem dados da pessoa.
    describe('aviso no log', () => {
      const RELINKED = 'Conta de um membro religada pelo e-mail verificado.';
      let warn: jest.SpyInstance;

      beforeEach(() => {
        warn = jest.spyOn(Logger.prototype, 'warn').mockImplementation(() => undefined);
      });

      afterEach(() => {
        warn.mockRestore();
      });

      it('religar registra um aviso de texto fixo, uma vez', async () => {
        const { a } = await createTwoTeams(prisma);
        identity.deleted.add(a.member.supabaseId);
        const { token } = person(a.member.email);

        await getMe(token);
        await getMe(token);

        // A lista inteira de argumentos: sem e-mail nem id.
        expect(warn.mock.calls).toEqual([[RELINKED]]);
      });

      it('com a conta antiga existente não registra', async () => {
        const { a } = await createTwoTeams(prisma);

        await getMe(person(a.member.email).token);

        expect(warn).not.toHaveBeenCalled();
      });

      it('sem gravação dentro da trava não registra', async () => {
        const { a } = await createTwoTeams(prisma);
        identity.accountExists.mockImplementationOnce(async () => {
          await prisma.membership.delete({ where: { userId: a.member.id } });
          return false;
        });

        await getMe(person(a.member.email).token);

        expect(warn).not.toHaveBeenCalled();
      });

      it('gravação desfeita não registra', async () => {
        const { a } = await createTwoTeams(prisma);
        identity.deleted.add(a.member.supabaseId);
        const { token } = person(a.member.email);
        const transaction = prisma.$transaction.bind(prisma) as (
          work: (tx: unknown) => Promise<unknown>,
        ) => Promise<unknown>;
        // O trabalho roda inteiro e a transação falha no fim, como numa confirmação recusada.
        const failing = jest.spyOn(prisma, '$transaction').mockImplementationOnce(((
          work: (tx: unknown) => Promise<unknown>,
        ) =>
          transaction(async (tx) => {
            await work(tx);
            throw new Error('Confirmação recusada');
          })) as never);

        try {
          await request(app.getHttpServer())
            .get('/me')
            .set('Authorization', `Bearer ${await token}`)
            .expect(500);
        } finally {
          failing.mockRestore();
        }

        expect(warn).not.toHaveBeenCalled();
        await expect(userRow(a.member.id)).resolves.toEqual(a.member);
      });
    });

    it('duas chamadas simultâneas religam uma vez', async () => {
      const { a } = await createTwoTeams(prisma);
      identity.deleted.add(a.member.supabaseId);
      const { supabaseId, token } = person(a.member.email);

      const answers = await raceUnderTeamLock(a.team.id, [() => getMe(token), () => getMe(token)]);

      expect(answers.map((me) => me.state)).toEqual(['member', 'member']);
      await expect(membershipsOf(a.member.id)).resolves.toHaveLength(1);
      await expect(userRow(a.member.id)).resolves.toMatchObject({ supabaseId });
    });

    it('duas contas novas com o mesmo e-mail: só uma é religada', async () => {
      const { a } = await createTwoTeams(prisma);
      identity.deleted.add(a.member.supabaseId);
      const contenders = [person(a.member.email), person(a.member.email)] as const;

      const answers = await raceUnderTeamLock(a.team.id, [
        () => getMe(contenders[0].token),
        () => getMe(contenders[1].token),
      ]);

      expect(answers.map((me) => me.state).sort()).toEqual(['member', 'no_team']);
      const winner = contenders[answers[0].state === 'member' ? 0 : 1];
      await expect(userRow(a.member.id)).resolves.toMatchObject({
        supabaseId: winner.supabaseId,
      });
      await expect(membershipsOf(a.member.id)).resolves.toHaveLength(1);
    });
  });

  // O e-mail verificado está num `User` e a conta do token em outro (ADR 0003).
  describe('e-mail e conta em pessoas diferentes', () => {
    const OLD = 'antigo@acme.example';

    /** Uma pessoa tem a conta de quem entra (e outro e-mail); a outra, o e-mail convidado. */
    async function collide() {
      const { a } = await createTwoTeams(prisma);
      const { supabaseId, token } = person(GUEST);
      const account = await prisma.user.create({
        data: { supabaseId, email: OLD, name: 'Pessoa antiga' },
      });
      const invited = await prisma.user.create({
        data: { supabaseId: randomUUID(), email: GUEST, name: 'Convidada' },
      });
      await invite(a, 'member');
      return { a, supabaseId, token, account, invited };
    }

    it('entra com a pessoa do e-mail', async () => {
      const { supabaseId, token, account, invited } = await collide();

      const me = await getMe(token);

      expect(me).toMatchObject({ state: 'member', user: { id: invited.id, email: GUEST } });
      await expect(
        prisma.user.findUniqueOrThrow({ where: { id: invited.id } }),
      ).resolves.toMatchObject({ supabaseId });
      // A outra continua existindo, com o mesmo e-mail, mas desligada da conta.
      const detached = await prisma.user.findUniqueOrThrow({ where: { id: account.id } });
      expect(detached.email).toBe(OLD);
      expect(detached.supabaseId).not.toBe(supabaseId);
      await expect(
        prisma.membership.count({ where: { userId: { in: [account.id, invited.id] } } }),
      ).resolves.toBe(1);
      await expect(getMe(token)).resolves.toEqual(me);
    });

    it('a pessoa desligada da conta volta a usar o e-mail antigo', async () => {
      const { a, token, account } = await collide();
      await getMe(token);
      await prisma.invite.create({
        data: { teamId: a.team.id, email: OLD, role: 'member', invitedById: a.admin.id },
      });
      const other = person(OLD);

      const me = await getMe(other.token);

      expect(me).toMatchObject({ state: 'member', user: { id: account.id, email: OLD } });
      await expect(
        prisma.user.findUniqueOrThrow({ where: { id: account.id } }),
      ).resolves.toMatchObject({ supabaseId: other.supabaseId });
    });
  });

  // Quem fica sem equipe escolhe entre entrar em uma e criar a sua. `canCreateTeam` diz se a
  // segunda opção está liberada: é a mesma conta que o `POST /team` aceitaria agora.
  describe('sem equipe', () => {
    it('o dono, sem equipe, pode criar mesmo com a chave desligada', async () => {
      await expect(getMe(person(OWNER).token)).resolves.toEqual({
        state: 'no_team',
        email: OWNER,
        canCreateTeam: true,
      });
    });

    // Antes da fase 4, a primeira equipe tirava a opção do dono.
    it('o dono pode criar mesmo que já existam outras equipes', async () => {
      await createTwoTeams(prisma);

      await expect(getMe(person(OWNER).token)).resolves.toEqual({
        state: 'no_team',
        email: OWNER,
        canCreateTeam: true,
      });
    });

    it('outra pessoa, com a chave desligada, não pode criar', async () => {
      await expect(getMe(person(GUEST).token)).resolves.toEqual({
        state: 'no_team',
        email: GUEST,
        canCreateTeam: false,
      });
    });

    it('outra pessoa, com a chave ligada, pode criar', async () => {
      env.OPEN_TEAMS = true;

      await expect(getMe(person(GUEST).token)).resolves.toEqual({
        state: 'no_team',
        email: GUEST,
        canCreateTeam: true,
      });
    });

    it('com o limite de equipes criadas alcançado, não pode criar, nem o dono', async () => {
      env.OPEN_TEAMS = true;
      env.TEAM_CREATION_LIMIT = 2;
      const guest = person(GUEST);
      const owner = person(OWNER);
      for (const [who, email] of [
        [guest, GUEST],
        [owner, OWNER],
      ] as const) {
        const user = await prisma.user.create({
          data: { supabaseId: who.supabaseId, email, name: 'Pessoa' },
        });
        for (const index of [0, 1]) {
          await prisma.team.create({
            data: { name: `Antiga ${index}`, slug: `${email}-${index}`, createdById: user.id },
          });
        }
      }

      await expect(getMe(guest.token)).resolves.toMatchObject({ canCreateTeam: false });
      await expect(getMe(owner.token)).resolves.toMatchObject({ canCreateTeam: false });
    });

    it('com uma equipe a menos que o limite, ainda pode criar', async () => {
      env.OPEN_TEAMS = true;
      env.TEAM_CREATION_LIMIT = 2;
      const { supabaseId, token } = person(GUEST);
      const user = await prisma.user.create({
        data: { supabaseId, email: GUEST, name: 'Visita' },
      });
      await prisma.team.create({ data: { name: 'Antiga', slug: 'antiga', createdById: user.id } });

      await expect(getMe(token)).resolves.toMatchObject({ canCreateTeam: true });
    });

    // Outra conta (ainda de pé) já é membro com este e-mail: o `POST /team` recusaria com 409.
    it('com a chave ligada, o e-mail de um membro não pode criar equipe por outra conta', async () => {
      env.OPEN_TEAMS = true;
      const { a } = await createTwoTeams(prisma);

      await expect(getMe(person(a.member.email).token)).resolves.toEqual({
        state: 'no_team',
        email: a.member.email,
        canCreateTeam: false,
      });
    });

    // Não vira uma pergunta que a tela não saiba responder: a conta só diz o que o servidor faria.
    it('a equipe de outra pessoa não gasta o limite de quem pergunta', async () => {
      env.OPEN_TEAMS = true;
      env.TEAM_CREATION_LIMIT = 1;
      const { a } = await createTwoTeams(prisma);
      await prisma.team.update({ where: { id: a.team.id }, data: { createdById: a.admin.id } });

      await expect(getMe(person(GUEST).token)).resolves.toMatchObject({ canCreateTeam: true });
    });
  });

  // Quem não tem e-mail verificado não recebe nenhuma opção, nem criar equipe.
  describe('e-mail não verificado', () => {
    // O e-mail do token aparece na tela, mas não decide nada.
    it('não aceita o convite feito para o e-mail do token', async () => {
      const { a } = await createTwoTeams(prisma);
      await invite(a, 'admin');
      const { supabaseId, token } = person(undefined, { email: GUEST });

      await expect(getMe(token)).resolves.toEqual({ state: 'email_unverified', email: GUEST });
      await expect(prisma.membership.count({ where: { user: { supabaseId } } })).resolves.toBe(0);
      await expect(prisma.user.count({ where: { email: GUEST } })).resolves.toBe(0);
    });

    it.each([false, true])(
      'não oferece criar equipe a quem só tem o e-mail do dono no token (chave %s)',
      async (open) => {
        env.OPEN_TEAMS = open;

        await expect(getMe(person(undefined, { email: OWNER }).token)).resolves.toEqual({
          state: 'email_unverified',
          email: OWNER,
        });
      },
    );

    it('sem e-mail no token, devolve email vazio', async () => {
      await expect(getMe(person(undefined, { email: undefined }).token)).resolves.toEqual({
        state: 'email_unverified',
        email: '',
      });
    });
  });

  it('Supabase indisponível responde 500, e não "sessão expirada"', async () => {
    identity.verifiedEmail.mockRejectedValueOnce(new Error('Auth fora'));

    const response = await request(app.getHttpServer())
      .get('/me')
      .set('Authorization', `Bearer ${await person(GUEST).token}`)
      .expect(500);

    expect(apiErrorSchema.parse(response.body).code).toBe('INTERNAL');
  });
});
