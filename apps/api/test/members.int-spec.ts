import { randomUUID } from 'node:crypto';
import { apiErrorSchema, meSchema, membersSchema, type Role } from '@env/shared';
import type { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { IdentityVerifier } from '../src/auth/identity-verifier';
import { JWKS } from '../src/auth/token-verifier';
import { PrismaService } from '../src/prisma/prisma.service';
import { createApp } from './create-app';
import { createIdentityStub, createTestAuth } from './support/auth';
import { raceUnderTeamLock } from './support/hold-team-lock';
import { resetDb } from './support/reset-db';
import { createTwoTeams } from './support/two-teams';

const GUEST = 'ana@acme.example';
const NEW_EMAIL = 'ana.nova@acme.example';

const ALREADY_MEMBER = 'Essa pessoa já faz parte da equipe.';
const ALREADY_INVITED = 'Já existe um convite pendente para este e-mail.';
const LAST_ADMIN = {
  code: 'CONFLICT',
  message: 'A equipe precisa de pelo menos um admin. Torne outra pessoa admin antes.',
};
const MEMBER_NOT_FOUND = { code: 'NOT_FOUND', message: 'Membro não encontrado.' };
const INVITE_NOT_FOUND = { code: 'NOT_FOUND', message: 'Convite não encontrado.' };

type Teams = Awaited<ReturnType<typeof createTwoTeams>>;
/** Quem faz a requisição: basta a conta no Supabase. */
type Person = { supabaseId: string };

describe('membros e convites', () => {
  const identity = createIdentityStub();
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
        .useValue(identity),
    );
    prisma = app.get(PrismaService);
  });

  beforeEach(async () => {
    await resetDb(prisma);
    identity.reset();
    teams = await createTwoTeams(prisma);
  });

  afterAll(async () => {
    if (prisma) await resetDb(prisma);
    await app?.close();
  });

  /** Uma requisição já com o token da pessoa. */
  async function send(
    person: Person,
    method: 'get' | 'post' | 'patch' | 'delete',
    path: string,
    body?: object,
  ) {
    const token = await auth.signToken({ claims: { sub: person.supabaseId } });
    const agent = request(app.getHttpServer());
    const pending = agent[method](path).set('Authorization', `Bearer ${token}`);
    return body ? pending.send(body) : pending;
  }

  const list = (person: Person) => send(person, 'get', '/members');
  const invite = (person: Person, body: object) => send(person, 'post', '/invites', body);
  const cancel = (person: Person, id: string) => send(person, 'delete', `/invites/${id}`);
  const changeRole = (person: Person, id: string, role: Role) =>
    send(person, 'patch', `/members/${id}`, { role });
  const remove = (person: Person, id: string) => send(person, 'delete', `/members/${id}`);
  const getMe = (person: Person) => send(person, 'get', '/me');
  const accept = (person: Person, id: string) => send(person, 'post', `/me/invites/${id}/accept`);

  /** Alguém que ainda vai entrar, com o e-mail que o Google confirmou. */
  function newcomer(verified: string): Person {
    const supabaseId = randomUUID();
    identity.emails.set(supabaseId, verified);
    return { supabaseId };
  }

  const membershipOf = (userId: string) =>
    prisma.membership.findUniqueOrThrow({ where: { userId } });

  function addInvite(team: Teams['a'], email: string, extra: object = {}) {
    return prisma.invite.create({
      data: {
        teamId: team.team.id,
        email,
        role: 'member',
        invitedById: team.admin.id,
        ...extra,
      },
    });
  }

  /** As linhas como estão no banco, para provar que nada mudou. */
  async function rows() {
    const [users, memberships, invites] = await Promise.all([
      prisma.user.findMany({ orderBy: { id: 'asc' } }),
      prisma.membership.findMany({ orderBy: { id: 'asc' } }),
      prisma.invite.findMany({ orderBy: { id: 'asc' } }),
    ]);
    return { users, memberships, invites };
  }

  describe('GET /members', () => {
    it.each(['admin', 'member'] as const)(
      'devolve a %s os membros e convites pendentes só da própria equipe',
      async (role) => {
        const { a, b } = teams;
        await prisma.user.update({
          where: { id: a.member.id },
          data: { avatarUrl: 'https://img.acme.example/m.png' },
        });
        // Nomes: "Átrio" vem junto de "A", na ordem do português. Empate desfeito pelo e-mail.
        for (const [name, email] of [
          ['Vega', 'v@acme.example'],
          ['Átrio', 'z@acme.example'],
          ['Átrio', 'b@acme.example'],
        ] as const) {
          const user = await prisma.user.create({
            data: { supabaseId: randomUUID(), email, name },
          });
          await prisma.membership.create({
            data: { teamId: a.team.id, userId: user.id, role: 'member' },
          });
        }
        const newer = await addInvite(a, 'novo@acme.example', { role: 'admin' });
        const older = await addInvite(a, 'velho@acme.example', {
          createdAt: new Date('2025-01-01T00:00:00Z'),
        });
        await addInvite(a, 'cancelado@acme.example', { status: 'canceled' });
        await addInvite(a, 'aceito@acme.example', { status: 'accepted' });
        await addInvite(b, 'alheio@vega.example');

        const response = await list(a[role]);

        expect(response.status).toBe(200);
        // O schema descarta campos a mais (`supabaseId`, `avatarUrl`): a comparação pega os
        // que sobrarem.
        const body = membersSchema.parse(response.body);
        expect(response.body).toEqual(body);
        expect(body.members.map((member) => member.email)).toEqual([
          a.admin.email,
          'b@acme.example',
          'z@acme.example',
          a.member.email,
          'v@acme.example',
        ]);
        expect(body.members[0]).toEqual({
          id: (await membershipOf(a.admin.id)).id,
          userId: a.admin.id,
          name: a.admin.name,
          email: a.admin.email,
          role: 'admin',
        });
        expect(body.invites).toEqual([
          {
            id: older.id,
            email: 'velho@acme.example',
            role: 'member',
            createdAt: '2025-01-01T00:00:00.000Z',
          },
          {
            id: newer.id,
            email: 'novo@acme.example',
            role: 'admin',
            createdAt: newer.createdAt.toISOString(),
          },
        ]);
      },
    );

    // Linhas gravadas antes da limpeza do nome. Escapes: os caracteres são invisíveis.
    it('limpa nomes já gravados', async () => {
      const { a } = teams;
      await prisma.user.update({
        where: { id: a.admin.id },
        data: { name: '\u202EAna\nSouza' },
      });
      await prisma.user.update({ where: { id: a.member.id }, data: { name: '\u200B' } });

      const body = membersSchema.parse((await list(a.member)).body);

      expect(body.members.map((member) => member.name)).toEqual(['Ana Souza', 'Sem nome']);
    });
  });

  describe('POST /invites', () => {
    it('admin convida e o e-mail é salvo normalizado', async () => {
      const { a, b } = teams;

      const response = await invite(a.admin, {
        email: '  Ana@Acme.Example ',
        role: 'admin',
        teamId: b.team.id,
        status: 'accepted',
      });

      expect(response.status).toBe(201);
      const created = await prisma.invite.findFirstOrThrow();
      expect(response.body).toEqual({
        id: created.id,
        email: GUEST,
        role: 'admin',
        createdAt: created.createdAt.toISOString(),
      });
      expect(created).toMatchObject({
        teamId: a.team.id,
        email: GUEST,
        status: 'pending',
        invitedById: a.admin.id,
      });
    });

    it('o convidado com maiúsculas e espaços aceita o convite e entra', async () => {
      const { a } = teams;
      const created = await invite(a.admin, { email: ' ANA@acme.example ', role: 'admin' });
      expect(created.status).toBe(201);
      const guest = newcomer(GUEST);

      const me = meSchema.parse((await accept(guest, created.body.id)).body);

      expect(me).toMatchObject({ state: 'member', role: 'admin', team: { id: a.team.id } });
      const body = membersSchema.parse((await list(a.admin)).body);
      expect(body.invites).toEqual([]);
      expect(body.members.map((member) => member.email)).toContain(GUEST);
    });

    it.each([
      ['membro', 'MEMBER@acme.example', ALREADY_MEMBER],
      ['convite pendente', ' Pendente@ACME.example ', ALREADY_INVITED],
    ])('convidar %s responde 409 com fields.email', async (_label, email, message) => {
      const { a } = teams;
      await addInvite(a, 'pendente@acme.example');
      const before = await rows();

      const response = await invite(a.admin, { email, role: 'member' });

      expect(response.status).toBe(409);
      expect(apiErrorSchema.parse(response.body)).toEqual({
        code: 'CONFLICT',
        message,
        fields: { email: message },
      });
      await expect(rows()).resolves.toEqual(before);
    });

    it('reconvidar depois de cancelar funciona', async () => {
      const { a } = teams;
      const first = await invite(a.admin, { email: GUEST, role: 'member' });
      expect((await cancel(a.admin, first.body.id)).status).toBe(200);

      const again = await invite(a.admin, { email: GUEST, role: 'admin' });

      expect(again.status).toBe(201);
      expect(again.body.id).not.toBe(first.body.id);
    });

    it('corpo inválido responde 400 com o erro de cada campo', async () => {
      const response = await invite(teams.a.admin, { email: 'ana', role: 'dona' });

      expect(response.status).toBe(400);
      expect(apiErrorSchema.parse(response.body)).toMatchObject({
        code: 'VALIDATION',
        fields: { email: 'Informe um e-mail válido.', role: 'Escolha o papel.' },
      });
      await expect(prisma.invite.count()).resolves.toBe(0);
    });

    // O e-mail só é membro ou convidado na equipe B: para a A, é um e-mail qualquer.
    it('convidar um e-mail que só existe na outra equipe não revela nada dela', async () => {
      const { a, b } = teams;
      await addInvite(b, GUEST);

      for (const email of [GUEST, b.member.email]) {
        const response = await invite(a.admin, { email, role: 'member' });

        expect(response.status).toBe(201);
      }
    });
  });

  describe('DELETE /invites/:id', () => {
    it('admin cancela o convite, que sai dos pendentes e não vale no login', async () => {
      const { a } = teams;
      const pending = await addInvite(a, GUEST);

      const response = await cancel(a.admin, pending.id);

      expect(response.status).toBe(200);
      expect(response.body).toEqual({
        id: pending.id,
        email: GUEST,
        role: 'member',
        createdAt: pending.createdAt.toISOString(),
      });
      expect((await list(a.admin)).body.invites).toEqual([]);
      expect((await getMe(newcomer(GUEST))).body).toEqual({
        state: 'no_team',
        email: GUEST,
        canCreateTeam: false,
        inviteCount: 0,
        joinRequest: null,
      });
      expect((await accept(newcomer(GUEST), pending.id)).status).toBe(404);
    });

    it('cancelar convite aceito responde 409 STATE_CHANGED', async () => {
      const { a } = teams;
      const accepted = await addInvite(a, GUEST, { status: 'accepted' });

      const response = await cancel(a.admin, accepted.id);

      expect(response.status).toBe(409);
      expect(apiErrorSchema.parse(response.body)).toEqual({
        code: 'STATE_CHANGED',
        message: 'Este convite já foi aceito. A pessoa agora aparece entre os membros.',
      });
      await expect(prisma.invite.findFirstOrThrow()).resolves.toMatchObject({
        status: 'accepted',
      });
    });

    it('cancelar convite já cancelado responde 404', async () => {
      const { a } = teams;
      const canceled = await addInvite(a, GUEST, { status: 'canceled' });

      const response = await cancel(a.admin, canceled.id);

      expect(response.status).toBe(404);
      expect(apiErrorSchema.parse(response.body)).toEqual(INVITE_NOT_FOUND);
    });
  });

  describe('PATCH /members/:id', () => {
    it('admin muda o papel e vale na requisição seguinte', async () => {
      const { a } = teams;
      const { id } = await membershipOf(a.member.id);
      expect((await invite(a.member, { email: GUEST, role: 'member' })).status).toBe(403);

      const response = await changeRole(a.admin, id, 'admin');

      expect(response.status).toBe(200);
      expect(response.body).toEqual({
        id,
        userId: a.member.id,
        name: a.member.name,
        email: a.member.email,
        role: 'admin',
      });
      expect((await invite(a.member, { email: GUEST, role: 'member' })).status).toBe(201);

      expect((await changeRole(a.admin, id, 'member')).body).toMatchObject({ role: 'member' });
      expect((await cancel(a.member, randomUUID())).status).toBe(403);
    });

    it('papel inválido responde 400 com fields.role', async () => {
      const { a } = teams;
      const { id } = await membershipOf(a.member.id);

      const response = await send(a.admin, 'patch', `/members/${id}`, { role: 'dona' });

      expect(response.status).toBe(400);
      expect(apiErrorSchema.parse(response.body).fields).toEqual({ role: 'Escolha o papel.' });
    });
  });

  describe('DELETE /members/:id', () => {
    it('membro removido perde o acesso na requisição seguinte', async () => {
      const { a } = teams;
      identity.emails.set(a.member.supabaseId, a.member.email);
      const { id } = await membershipOf(a.member.id);

      const response = await remove(a.admin, id);

      expect(response.status).toBe(200);
      expect(response.body).toEqual({
        id,
        userId: a.member.id,
        name: a.member.name,
        email: a.member.email,
        role: 'member',
      });
      const refused = await list(a.member);
      expect(refused.status).toBe(403);
      expect(apiErrorSchema.parse(refused.body).code).toBe('NOT_INVITED');
      expect((await getMe(a.member)).body).toEqual({
        state: 'no_team',
        email: a.member.email,
        canCreateTeam: false,
        inviteCount: 0,
        joinRequest: null,
      });
      // A pessoa continua registrada: só o vínculo com a equipe acaba.
      await expect(prisma.user.count({ where: { id: a.member.id } })).resolves.toBe(1);
    });

    it('remover cancela o convite pendente do mesmo e-mail, só na própria equipe', async () => {
      const { a, b } = teams;
      identity.emails.set(a.member.supabaseId, a.member.email);
      const own = await addInvite(a, a.member.email);
      const unrelated = await addInvite(a, GUEST);
      const other = await addInvite(b, a.member.email);

      expect((await remove(a.admin, (await membershipOf(a.member.id)).id)).status).toBe(200);

      const status = async (id: string) =>
        (await prisma.invite.findUniqueOrThrow({ where: { id } })).status;
      await expect(status(own.id)).resolves.toBe('canceled');
      await expect(status(unrelated.id)).resolves.toBe('pending');
      await expect(status(other.id)).resolves.toBe('pending');
    });

    it('remover cancela também o convite do e-mail novo que a pessoa tem no Google', async () => {
      const { a } = teams;
      // O cadastro guarda o e-mail antigo; no Supabase a pessoa já trocou para outro.
      identity.emails.set(a.member.supabaseId, NEW_EMAIL);
      const old = await addInvite(a, a.member.email);
      const renamed = await addInvite(a, NEW_EMAIL);
      const unrelated = await addInvite(a, GUEST);
      expect((await remove(a.admin, (await membershipOf(a.member.id)).id)).status).toBe(200);

      const status = async (id: string) =>
        (await prisma.invite.findUniqueOrThrow({ where: { id } })).status;
      await expect(status(old.id)).resolves.toBe('canceled');
      await expect(status(renamed.id)).resolves.toBe('canceled');
      await expect(status(unrelated.id)).resolves.toBe('pending');
      // Sem convite para voltar: no próximo acesso a pessoa continua fora.
      expect((await getMe(a.member)).body).toEqual({
        state: 'no_team',
        email: NEW_EMAIL,
        canCreateTeam: false,
        // O convite de outro e-mail da mesma equipe (`unrelated`) não é desta pessoa.
        inviteCount: 0,
        joinRequest: null,
      });
    });

    it('o convite do e-mail novo em outra equipe continua pendente', async () => {
      const { a, b } = teams;
      identity.emails.set(a.member.supabaseId, NEW_EMAIL);
      const other = await addInvite(b, NEW_EMAIL);

      expect((await remove(a.admin, (await membershipOf(a.member.id)).id)).status).toBe(200);

      await expect(
        prisma.invite.findUniqueOrThrow({ where: { id: other.id } }),
      ).resolves.toMatchObject({ status: 'pending' });
    });

    it('conta apagada no Supabase: remove e cancela só o convite do e-mail guardado', async () => {
      const { a } = teams;
      // Sem e-mail no Supabase (`verifiedEmail` devolve null).
      const own = await addInvite(a, a.member.email);
      const unrelated = await addInvite(a, NEW_EMAIL);

      expect((await remove(a.admin, (await membershipOf(a.member.id)).id)).status).toBe(200);

      const status = async (id: string) =>
        (await prisma.invite.findUniqueOrThrow({ where: { id } })).status;
      await expect(status(own.id)).resolves.toBe('canceled');
      await expect(status(unrelated.id)).resolves.toBe('pending');
    });

    it('remover um id que não é da equipe responde 404 sem consultar o Supabase', async () => {
      const { a, b } = teams;
      identity.verifiedEmail.mockClear();

      const response = await remove(a.admin, (await membershipOf(b.member.id)).id);

      expect(response.status).toBe(404);
      expect(identity.verifiedEmail).not.toHaveBeenCalled();
    });

    it('sem resposta do Supabase, a remoção é recusada e nada muda', async () => {
      const { a } = teams;
      const pending = await addInvite(a, NEW_EMAIL);
      const { id } = await membershipOf(a.member.id);
      identity.verifiedEmail.mockRejectedValueOnce(new Error('Supabase fora do ar'));

      const response = await remove(a.admin, id);

      expect(response.status).toBe(500);
      expect(apiErrorSchema.parse(response.body).code).toBe('INTERNAL');
      await expect(prisma.membership.count({ where: { id } })).resolves.toBe(1);
      await expect(
        prisma.invite.findUniqueOrThrow({ where: { id: pending.id } }),
      ).resolves.toMatchObject({ status: 'pending' });
    });

    it('convidar de novo quem foi removido devolve o acesso e reaproveita o User', async () => {
      const { a } = teams;
      identity.emails.set(a.member.supabaseId, a.member.email);
      await remove(a.admin, (await membershipOf(a.member.id)).id);
      const users = await prisma.user.count();

      const again = await invite(a.admin, { email: a.member.email, role: 'member' });
      expect(again.status).toBe(201);
      const me = meSchema.parse((await accept(a.member, again.body.id)).body);

      expect(me).toMatchObject({ state: 'member', user: { id: a.member.id } });
      await expect(prisma.user.count()).resolves.toBe(users);
    });

    it('admin remove a si mesmo quando há outro admin', async () => {
      const { a } = teams;
      await prisma.membership.update({ where: { userId: a.member.id }, data: { role: 'admin' } });

      const response = await remove(a.admin, (await membershipOf(a.admin.id)).id);

      expect(response.status).toBe(200);
      expect((await list(a.admin)).status).toBe(403);
    });
  });

  describe('último admin', () => {
    // O admin da equipe B não conta para a A.
    it.each(['remover', 'rebaixar'] as const)('%s o último admin responde 409', async (action) => {
      const { a } = teams;
      const { id } = await membershipOf(a.admin.id);
      await addInvite(a, a.admin.email);
      const before = await rows();

      const response = await (action === 'remover'
        ? remove(a.admin, id)
        : changeRole(a.admin, id, 'member'));

      expect(response.status).toBe(409);
      expect(apiErrorSchema.parse(response.body)).toEqual(LAST_ADMIN);
      await expect(rows()).resolves.toEqual(before);
    });

    it('manter o último admin como admin responde 200', async () => {
      const { a } = teams;

      const response = await changeRole(a.admin, (await membershipOf(a.admin.id)).id, 'admin');

      expect(response.status).toBe(200);
      expect(response.body).toMatchObject({ role: 'admin' });
    });
  });

  // Em cada caso as duas requisições passam pelos guards e ficam paradas na trava da equipe;
  // soltas juntas, disputam de verdade no banco. Quem chega primeiro não é definido.
  describe('concorrência', () => {
    /** A equipe A com dois admins, e o vínculo de cada um. */
    async function twoAdmins() {
      const { a } = teams;
      await prisma.membership.update({ where: { userId: a.member.id }, data: { role: 'admin' } });
      return {
        first: { person: a.admin, id: (await membershipOf(a.admin.id)).id },
        second: { person: a.member, id: (await membershipOf(a.member.id)).id },
      };
    }

    const adminsOfA = () =>
      prisma.membership.count({ where: { teamId: teams.a.team.id, role: 'admin' } });

    const statuses = (responses: { status: number }[]) =>
      responses.map((response) => response.status).sort();

    it.each([
      ['duas remoções cruzadas', (actor: Person, id: string) => remove(actor, id), 'NOT_INVITED'],
      [
        'dois rebaixamentos cruzados',
        (actor: Person, id: string) => changeRole(actor, id, 'member'),
        'FORBIDDEN',
      ],
    ])('%s entre dois admins deixam um', async (_label, act, code) => {
      const { first, second } = await twoAdmins();

      const responses = await raceUnderTeamLock(teams.a.team.id, [
        () => act(first.person, second.id),
        () => act(second.person, first.id),
      ]);

      expect(statuses(responses)).toEqual([200, 403]);
      // Quem perdeu a disputa já não tinha o vínculo ou o papel quando chegou a sua vez.
      const refused = responses.find((response) => response.status === 403);
      expect(apiErrorSchema.parse(refused?.body).code).toBe(code);
      await expect(adminsOfA()).resolves.toBe(1);
    });

    it.each([
      ['removendo', (actor: Person, id: string) => remove(actor, id)],
      ['rebaixando', (actor: Person, id: string) => changeRole(actor, id, 'member')],
    ])('dois admins %s a si mesmos deixam um', async (_label, act) => {
      const { first, second } = await twoAdmins();

      const responses = await raceUnderTeamLock(teams.a.team.id, [
        () => act(first.person, first.id),
        () => act(second.person, second.id),
      ]);

      expect(statuses(responses)).toEqual([200, 409]);
      const refused = responses.find((response) => response.status === 409);
      expect(apiErrorSchema.parse(refused?.body)).toEqual(LAST_ADMIN);
      await expect(adminsOfA()).resolves.toBe(1);
    });

    it('dois convites simultâneos para o mesmo e-mail criam um só', async () => {
      const { a } = teams;
      const send = () => invite(a.admin, { email: GUEST, role: 'member' });

      const responses = await raceUnderTeamLock(a.team.id, [send, send]);

      expect(statuses(responses)).toEqual([201, 409]);
      const refused = responses.find((response) => response.status === 409);
      expect(apiErrorSchema.parse(refused?.body).fields).toEqual({ email: ALREADY_INVITED });
      await expect(prisma.invite.count({ where: { status: 'pending' } })).resolves.toBe(1);
    });

    it('aceite e cancelamento simultâneos terminam coerentes', async () => {
      const { a } = teams;
      const pending = await addInvite(a, GUEST);
      const guest = newcomer(GUEST);

      const [canceled, me] = await raceUnderTeamLock(a.team.id, [
        () => cancel(a.admin, pending.id),
        () => accept(guest, pending.id),
      ]);

      const joined = await prisma.membership.count({
        where: { user: { supabaseId: guest.supabaseId } },
      });
      const { status } = await prisma.invite.findUniqueOrThrow({ where: { id: pending.id } });
      if (canceled.status === 200) {
        // O cancelamento chegou primeiro: ninguém entrou.
        expect(me.status).toBe(404);
        expect(joined).toBe(0);
        expect(status).toBe('canceled');
      } else {
        // O aceite chegou primeiro: o cancelamento avisa que já era tarde.
        expect(canceled.status).toBe(409);
        expect(apiErrorSchema.parse(canceled.body).code).toBe('STATE_CHANGED');
        expect(me.status).toBe(201);
        expect(me.body.state).toBe('member');
        expect(joined).toBe(1);
        expect(status).toBe('accepted');
      }
    });

    it('aceite e novo convite simultâneos não deixam pendente para quem virou membro', async () => {
      const { a } = teams;
      const pending = await addInvite(a, GUEST);
      const guest = newcomer(GUEST);

      const [me, invited] = await raceUnderTeamLock(a.team.id, [
        () => accept(guest, pending.id),
        () => invite(a.admin, { email: GUEST, role: 'member' }),
      ]);

      expect(me.body.state).toBe('member');
      expect(invited.status).toBe(409);
      await expect(prisma.invite.count({ where: { status: 'pending' } })).resolves.toBe(0);
    });

    it('remoção e religação simultâneas não deixam o vínculo', async () => {
      const { a } = teams;
      const { id } = await membershipOf(a.member.id);
      identity.deleted.add(a.member.supabaseId);
      const recreated = newcomer(a.member.email);

      const [removed, me] = await raceUnderTeamLock(a.team.id, [
        () => remove(a.admin, id),
        () => getMe(recreated),
      ]);

      expect(removed.status).toBe(200);
      expect(me.status).toBe(200);
      // Em qualquer ordem a remoção vale: quem religou antes é removido em seguida.
      await expect(prisma.membership.count({ where: { userId: a.member.id } })).resolves.toBe(0);
    });
  });

  describe('autorização', () => {
    it('membro comum recebe 403 FORBIDDEN nas quatro rotas de escrita', async () => {
      const { a } = teams;
      const pending = await addInvite(a, GUEST);
      const target = await membershipOf(a.admin.id);
      const before = await rows();

      const responses = [
        await invite(a.member, { email: 'novo@acme.example', role: 'admin' }),
        await cancel(a.member, pending.id),
        await changeRole(a.member, (await membershipOf(a.member.id)).id, 'admin'),
        await remove(a.member, target.id),
      ];

      for (const response of responses) {
        expect(response.status).toBe(403);
        expect(apiErrorSchema.parse(response.body).code).toBe('FORBIDDEN');
      }
      await expect(rows()).resolves.toEqual(before);
    });

    it('sem token as cinco rotas respondem 401', async () => {
      const server = app.getHttpServer();
      const id = randomUUID();

      await request(server).get('/members').expect(401);
      await request(server).post('/invites').send({}).expect(401);
      await request(server).delete(`/invites/${id}`).expect(401);
      await request(server).patch(`/members/${id}`).send({}).expect(401);
      await request(server).delete(`/members/${id}`).expect(401);
    });

    it('quem não faz parte de uma equipe recebe 403 NOT_INVITED', async () => {
      const response = await list(newcomer(GUEST));

      expect(response.status).toBe(403);
      expect(apiErrorSchema.parse(response.body).code).toBe('NOT_INVITED');
    });

    it.each([
      ['de outra equipe', 'other'],
      ['inexistente', randomUUID()],
      ['que não é UUID', 'abc'],
      ['com caractere nulo', '%00'],
    ])('id %s responde 404', async (_label, value) => {
      const { a, b } = teams;
      const theirInvite = await addInvite(b, GUEST);
      const theirMember = await membershipOf(b.member.id);
      const theirAccepted = await addInvite(b, 'aceito@vega.example', { status: 'accepted' });
      const other = value === 'other';
      const memberId = other ? theirMember.id : value;
      const inviteIds = other ? [theirInvite.id, theirAccepted.id] : [value];
      const before = await rows();

      for (const inviteId of inviteIds) {
        const response = await cancel(a.admin, inviteId);
        expect(response.status).toBe(404);
        expect(apiErrorSchema.parse(response.body)).toEqual(INVITE_NOT_FOUND);
      }
      for (const response of [
        await changeRole(a.admin, memberId, 'admin'),
        await remove(a.admin, memberId),
      ]) {
        expect(response.status).toBe(404);
        expect(apiErrorSchema.parse(response.body)).toEqual(MEMBER_NOT_FOUND);
      }
      await expect(rows()).resolves.toEqual(before);
    });
  });
});
