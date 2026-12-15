import { randomUUID } from 'node:crypto';
import { apiErrorSchema, meSchema, receivedInvitesSchema, type Role } from '@env/shared';
import { createTwoTeams } from './support/two-teams';
import { useJoinApi } from './support/join-api';
import { raceUnderTeamLock } from './support/hold-team-lock';

const GUEST = 'convidada@lyra.example';

describe('convites recebidos', () => {
  const { identity, state, person, send } = useJoinApi();

  type Teams = Awaited<ReturnType<typeof createTwoTeams>>;

  function invite(team: Teams['a'], role: Role = 'member', email = GUEST) {
    return state.prisma.invite.create({
      data: { teamId: team.team.id, email, role, invitedById: team.admin.id },
    });
  }

  describe('GET /me/invites', () => {
    it('lista os convites pendentes do e-mail, do mais antigo ao mais novo, com quem convidou', async () => {
      const { a, b } = await createTwoTeams(state.prisma);
      const second = await state.prisma.invite.create({
        data: {
          teamId: b.team.id,
          email: GUEST,
          role: 'admin',
          invitedById: b.admin.id,
          createdAt: new Date('2026-12-02T10:00:00Z'),
        },
      });
      const first = await state.prisma.invite.create({
        data: {
          teamId: a.team.id,
          email: GUEST,
          role: 'member',
          invitedById: a.admin.id,
          createdAt: new Date('2026-12-01T10:00:00Z'),
        },
      });

      const response = await send(person(GUEST), 'get', '/me/invites').then((r) => r);

      expect(response.status).toBe(200);
      const invites = receivedInvitesSchema.parse(response.body);
      expect(response.body).toEqual(invites);
      expect(invites).toEqual([
        {
          id: first.id,
          team: { name: a.team.name, slug: a.team.slug },
          invitedBy: { name: a.admin.name, email: a.admin.email },
          role: 'member',
          createdAt: '2026-12-01T10:00:00.000Z',
        },
        {
          id: second.id,
          team: { name: b.team.name, slug: b.team.slug },
          invitedBy: { name: b.admin.name, email: b.admin.email },
          role: 'admin',
          createdAt: '2026-12-02T10:00:00.000Z',
        },
      ]);
    });

    it('não mostra convite de outro e-mail nem convite que já não está pendente', async () => {
      const { a } = await createTwoTeams(state.prisma);
      await invite(a, 'member', 'outra@lyra.example');
      for (const status of ['accepted', 'canceled', 'declined'] as const) {
        await state.prisma.invite.update({
          where: { id: (await invite(a, 'member', `${status}@lyra.example`)).id },
          data: { status },
        });
      }
      await state.prisma.invite.updateMany({
        where: { email: { not: 'outra@lyra.example' } },
        data: { email: GUEST },
      });

      const response = await send(person(GUEST), 'get', '/me/invites');

      expect(response.status).toBe(200);
      expect(response.body).toEqual([]);
    });

    it('o e-mail sem verificação do Google não vê convite nenhum', async () => {
      const { a } = await createTwoTeams(state.prisma);
      await invite(a);

      const response = await send(person(null), 'get', '/me/invites');

      expect(response.status).toBe(403);
      expect(apiErrorSchema.parse(response.body).code).toBe('FORBIDDEN');
    });

    it('quem já é membro recebe 409', async () => {
      const { a } = await createTwoTeams(state.prisma);
      identity.emails.set(a.member.supabaseId, a.member.email);

      const response = await send(a.member, 'get', '/me/invites');

      expect(response.status).toBe(409);
    });

    it('sem token responde 401', async () => {
      const { default: request } = await import('supertest');
      await request(state.app.getHttpServer()).get('/me/invites').expect(401);
    });
  });

  describe('GET /me', () => {
    it('o convite não vira vínculo sozinho: a pessoa só vê quantos tem', async () => {
      const { a, b } = await createTwoTeams(state.prisma);
      await invite(a);
      await invite(b, 'admin');
      const guest = person(GUEST);

      const response = await send(guest, 'get', '/me');

      expect(response.status).toBe(200);
      expect(meSchema.parse(response.body)).toEqual({
        state: 'no_team',
        email: GUEST,
        canCreateTeam: false,
        inviteCount: 2,
        joinRequest: null,
      });
      await expect(
        state.prisma.membership.count({ where: { user: { supabaseId: guest.supabaseId } } }),
      ).resolves.toBe(0);
      await expect(state.prisma.user.count({ where: { email: GUEST } })).resolves.toBe(0);
      await expect(state.prisma.invite.count({ where: { status: 'pending' } })).resolves.toBe(2);
    });
  });

  describe('POST /me/invites/:id/accept', () => {
    it.each(['admin', 'member'] as const)(
      'vira membro da equipe que convidou, como %s, e responde o /me de membro',
      async (role) => {
        const { b } = await createTwoTeams(state.prisma);
        const pending = await invite(b, role);
        const guest = person(GUEST, 'Convidada');

        const response = await send(guest, 'post', `/me/invites/${pending.id}/accept`);

        expect(response.status).toBe(201);
        expect(meSchema.parse(response.body)).toMatchObject({
          state: 'member',
          role,
          team: { id: b.team.id },
          user: { name: 'Convidada', email: GUEST },
        });
        await expect(
          state.prisma.invite.findUniqueOrThrow({ where: { id: pending.id } }),
        ).resolves.toMatchObject({ status: 'accepted' });
        await expect(
          state.prisma.membership.count({ where: { user: { supabaseId: guest.supabaseId } } }),
        ).resolves.toBe(1);
      },
    );

    it('cancela o pedido de entrada pendente da pessoa, em qualquer equipe', async () => {
      const { a, b } = await createTwoTeams(state.prisma);
      const guest = person(GUEST);
      const user = await state.prisma.user.create({
        data: { supabaseId: guest.supabaseId, email: GUEST, name: 'Convidada' },
      });
      const request = await state.prisma.joinRequest.create({
        data: { teamId: a.team.id, userId: user.id },
      });
      const pending = await invite(b);

      await send(guest, 'post', `/me/invites/${pending.id}/accept`).then((r) =>
        expect(r.status).toBe(201),
      );

      await expect(
        state.prisma.joinRequest.findUniqueOrThrow({ where: { id: request.id } }),
      ).resolves.toMatchObject({ status: 'canceled' });
    });

    it('um convite de outro e-mail, cancelado, recusado ou inexistente dá 404 e nada muda', async () => {
      const { a } = await createTwoTeams(state.prisma);
      const other = await invite(a, 'member', 'outra@lyra.example');
      const canceled = await invite(a);
      await state.prisma.invite.update({ where: { id: canceled.id }, data: { status: 'canceled' } });
      const declined = await invite(a, 'member', GUEST);
      await state.prisma.invite.update({ where: { id: declined.id }, data: { status: 'declined' } });
      const guest = person(GUEST);

      for (const id of [other.id, canceled.id, declined.id, randomUUID(), 'não-é-uuid']) {
        const response = await send(guest, 'post', `/me/invites/${id}/accept`);
        expect(response.status).toBe(404);
        expect(apiErrorSchema.parse(response.body).code).toBe('NOT_FOUND');
      }
      await expect(state.prisma.membership.count({ where: { team: { slug: 'acme' } } })).resolves.toBe(2);
      await expect(state.prisma.user.count({ where: { email: GUEST } })).resolves.toBe(0);
      await expect(
        state.prisma.invite.findUniqueOrThrow({ where: { id: other.id } }),
      ).resolves.toMatchObject({ status: 'pending' });
    });

    it('o e-mail sem verificação não aceita nem o convite que existe para o e-mail da conta', async () => {
      const { a } = await createTwoTeams(state.prisma);
      const pending = await invite(a, 'admin', 'sem-verificacao@acme.example');

      const response = await send(person(null), 'post', `/me/invites/${pending.id}/accept`);

      expect(response.status).toBe(403);
      await expect(
        state.prisma.invite.findUniqueOrThrow({ where: { id: pending.id } }),
      ).resolves.toMatchObject({ status: 'pending' });
    });

    // Aceitar um convite não aceita os outros: cada um é uma escolha.
    it('com dois convites pendentes, aceita um e o outro continua pendente e não vale mais', async () => {
      const { a, b } = await createTwoTeams(state.prisma);
      const first = await invite(a);
      const second = await invite(b, 'admin');
      const guest = person(GUEST);

      await send(guest, 'post', `/me/invites/${first.id}/accept`).then((r) =>
        expect(r.status).toBe(201),
      );
      const again = await send(guest, 'post', `/me/invites/${second.id}/accept`);

      expect(again.status).toBe(409);
      await expect(
        state.prisma.invite.findUniqueOrThrow({ where: { id: second.id } }),
      ).resolves.toMatchObject({ status: 'pending' });
      await expect(
        state.prisma.membership.findFirstOrThrow({ where: { user: { email: GUEST } } }),
      ).resolves.toMatchObject({ teamId: a.team.id, role: 'member' });
    });

    it('quem já é membro não troca de equipe por um convite', async () => {
      const { a, b } = await createTwoTeams(state.prisma);
      const other = await invite(b, 'admin', a.member.email);
      identity.emails.set(a.member.supabaseId, a.member.email);

      const response = await send(a.member, 'post', `/me/invites/${other.id}/accept`);

      expect(response.status).toBe(409);
      await expect(
        state.prisma.invite.findUniqueOrThrow({ where: { id: other.id } }),
      ).resolves.toMatchObject({ status: 'pending' });
    });

    // ADR 0003: o e-mail verificado está numa pessoa e a conta do token em outra.
    it('com o e-mail e a conta em pessoas diferentes, vale a pessoa do e-mail', async () => {
      const { a } = await createTwoTeams(state.prisma);
      const guest = person(GUEST);
      const account = await state.prisma.user.create({
        data: { supabaseId: guest.supabaseId, email: 'antigo@lyra.example', name: 'Antiga' },
      });
      const invited = await state.prisma.user.create({
        data: { supabaseId: randomUUID(), email: GUEST, name: 'Convidada' },
      });
      const pending = await invite(a);

      const response = await send(guest, 'post', `/me/invites/${pending.id}/accept`);

      expect(response.status).toBe(201);
      expect(meSchema.parse(response.body)).toMatchObject({
        state: 'member',
        user: { id: invited.id, email: GUEST },
      });
      const detached = await state.prisma.user.findUniqueOrThrow({ where: { id: account.id } });
      expect(detached.supabaseId).not.toBe(guest.supabaseId);
    });

    it('duas aceitações simultâneas do mesmo convite criam um só vínculo', async () => {
      const { a } = await createTwoTeams(state.prisma);
      const pending = await invite(a);
      const guest = person(GUEST);

      const responses = await raceUnderTeamLock(a.team.id, [
        () => send(guest, 'post', `/me/invites/${pending.id}/accept`),
        () => send(guest, 'post', `/me/invites/${pending.id}/accept`),
      ]);

      // A segunda espera a trava, vê o vínculo da primeira e é recusada: a pessoa já tem equipe.
      expect(responses.map((r) => r.status).sort()).toEqual([201, 409]);
      await expect(
        state.prisma.membership.count({ where: { user: { supabaseId: guest.supabaseId } } }),
      ).resolves.toBe(1);
    });

    it('dois convites de equipes diferentes aceitos ao mesmo tempo: só um vínculo', async () => {
      const { a, b } = await createTwoTeams(state.prisma);
      const first = await invite(a);
      const second = await invite(b);
      const guest = person(GUEST);
      identity.holdUntil(2);

      const responses = await Promise.all([
        send(guest, 'post', `/me/invites/${first.id}/accept`),
        send(guest, 'post', `/me/invites/${second.id}/accept`),
      ]);

      expect(responses.map((r) => r.status).sort()).toEqual([201, 409]);
      await expect(state.prisma.membership.count({ where: { user: { email: GUEST } } })).resolves.toBe(1);
      // O convite que perdeu a corrida continua pendente: nada do que foi gravado sobrou.
      await expect(state.prisma.invite.count({ where: { status: 'pending' } })).resolves.toBe(1);
    });

    it('o admin cancela o convite enquanto a pessoa aceita: um dos dois vence, sem meio-termo', async () => {
      const { a } = await createTwoTeams(state.prisma);
      const pending = await invite(a);
      const guest = person(GUEST);

      const [accepted, canceled] = await raceUnderTeamLock(a.team.id, [
        () => send(guest, 'post', `/me/invites/${pending.id}/accept`),
        () => send(a.admin, 'delete', `/invites/${pending.id}`),
      ]);

      const memberships = await state.prisma.membership.count({ where: { user: { email: GUEST } } });
      const status = (await state.prisma.invite.findUniqueOrThrow({ where: { id: pending.id } })).status;
      if (accepted.status === 201) {
        expect([memberships, status]).toEqual([1, 'accepted']);
        expect(canceled.status).toBe(409);
      } else {
        expect([accepted.status, memberships, status]).toEqual([404, 0, 'canceled']);
        expect(canceled.status).toBe(200);
      }
    });

    it('acima do limite por conta, recusa com 429', async () => {
      const guest = person(GUEST);
      let last = 0;
      for (let i = 0; i < 40 && last !== 429; i++) {
        last = (await send(guest, 'get', '/me/invites')).status;
      }
      expect(last).toBe(429);
    });
  });

  describe('POST /me/invites/:id/decline', () => {
    it('marca o convite como recusado e ele some da lista', async () => {
      const { a, b } = await createTwoTeams(state.prisma);
      const first = await invite(a);
      await invite(b);
      const guest = person(GUEST);

      const response = await send(guest, 'post', `/me/invites/${first.id}/decline`);

      expect(response.status).toBe(201);
      await expect(
        state.prisma.invite.findUniqueOrThrow({ where: { id: first.id } }),
      ).resolves.toMatchObject({ status: 'declined' });
      const list = await send(guest, 'get', '/me/invites');
      expect(list.body).toHaveLength(1);
      // Recusar não cria a pessoa nem o vínculo.
      await expect(state.prisma.user.count({ where: { email: GUEST } })).resolves.toBe(0);
    });

    it('convite de outro e-mail ou que não está pendente dá 404', async () => {
      const { a } = await createTwoTeams(state.prisma);
      const other = await invite(a, 'member', 'outra@lyra.example');
      const accepted = await invite(a);
      await state.prisma.invite.update({ where: { id: accepted.id }, data: { status: 'accepted' } });

      for (const id of [other.id, accepted.id, randomUUID(), 'não-é-uuid']) {
        const response = await send(person(GUEST), 'post', `/me/invites/${id}/decline`);
        expect(response.status).toBe(404);
      }
      await expect(
        state.prisma.invite.findUniqueOrThrow({ where: { id: other.id } }),
      ).resolves.toMatchObject({ status: 'pending' });
    });

    it('um convite recusado pode ser convidado de novo', async () => {
      const { a } = await createTwoTeams(state.prisma);
      const first = await invite(a);
      await send(person(GUEST), 'post', `/me/invites/${first.id}/decline`);

      const again = await send(a.admin, 'post', '/invites', { email: GUEST, role: 'member' });

      expect(again.status).toBe(201);
    });
  });
});
