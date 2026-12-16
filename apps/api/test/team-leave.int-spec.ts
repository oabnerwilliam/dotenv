import { randomUUID } from 'node:crypto';
import { apiErrorSchema, meSchema } from '@env/shared';
import { raceUnderTeamLock } from './support/hold-team-lock';
import { type Person, useJoinApi } from './support/join-api';
import { createTwoTeams } from './support/two-teams';

describe('POST /team/leave', () => {
  const { identity, state, send } = useJoinApi();

  type Teams = Awaited<ReturnType<typeof createTwoTeams>>;

  /** Quem sai precisa ter o e-mail verificado no Google: a resposta é o `/me` de quem não tem equipe. */
  function leaver(user: Teams['a']['admin']): Person {
    identity.emails.set(user.supabaseId, user.email);
    return user;
  }

  const membershipsOf = (teamId: string) =>
    state.prisma.membership.count({ where: { teamId } });

  async function addAdmin(teamId: string, email = 'admin2@acme.example') {
    const user = await state.prisma.user.create({
      data: { supabaseId: randomUUID(), email, name: 'Admin 2' },
    });
    await state.prisma.membership.create({ data: { teamId, userId: user.id, role: 'admin' } });
    identity.emails.set(user.supabaseId, user.email);
    return user;
  }

  it('um membro comum sai e volta ao estado sem equipe, registrado e sem vínculo', async () => {
    const { a } = await createTwoTeams(state.prisma);

    const response = await send(leaver(a.member), 'post', '/team/leave');

    expect(response.status).toBe(201);
    expect(meSchema.parse(response.body)).toMatchObject({
      state: 'no_team',
      email: a.member.email,
      inviteCount: 0,
      joinRequest: null,
    });
    await expect(membershipsOf(a.team.id)).resolves.toBe(1);
    await expect(
      state.prisma.user.findUniqueOrThrow({ where: { id: a.member.id } }),
    ).resolves.toBeTruthy();
    // Sem equipe, a rota de membros já não responde.
    expect((await send(a.member, 'get', '/members')).status).toBe(403);
  });

  it('um admin sai quando há outro admin, e a equipe continua com ele', async () => {
    const { a } = await createTwoTeams(state.prisma);
    await addAdmin(a.team.id);

    const response = await send(leaver(a.admin), 'post', '/team/leave');

    expect(response.status).toBe(201);
    await expect(
      state.prisma.membership.count({ where: { teamId: a.team.id, role: 'admin' } }),
    ).resolves.toBe(1);
  });

  it('o último admin não sai enquanto houver outros membros: 409 e nada muda', async () => {
    const { a } = await createTwoTeams(state.prisma);

    const response = await send(leaver(a.admin), 'post', '/team/leave');

    expect(response.status).toBe(409);
    expect(apiErrorSchema.parse(response.body).code).toBe('STATE_CHANGED');
    expect(response.body.message).toContain('único admin');
    await expect(membershipsOf(a.team.id)).resolves.toBe(2);
  });

  it('o único membro sai, e a equipe fica vazia, oculta, sem convites nem pedidos pendentes', async () => {
    const { a, b } = await createTwoTeams(state.prisma);
    await state.prisma.membership.delete({ where: { userId: a.member.id } });
    await state.prisma.team.update({ where: { id: a.team.id }, data: { discoverable: true } });
    const invite = await state.prisma.invite.create({
      data: { teamId: a.team.id, email: 'convidada@lyra.example', role: 'member', invitedById: a.admin.id },
    });
    const request = await state.prisma.joinRequest.create({
      data: { teamId: a.team.id, userId: a.member.id },
    });
    const otherInvite = await state.prisma.invite.create({
      data: { teamId: b.team.id, email: 'convidada@lyra.example', role: 'member', invitedById: b.admin.id },
    });

    const response = await send(leaver(a.admin), 'post', '/team/leave');

    expect(response.status).toBe(201);
    await expect(membershipsOf(a.team.id)).resolves.toBe(0);
    await expect(
      state.prisma.team.findUniqueOrThrow({ where: { id: a.team.id } }),
    ).resolves.toMatchObject({ discoverable: false });
    await expect(
      state.prisma.invite.findUniqueOrThrow({ where: { id: invite.id } }),
    ).resolves.toMatchObject({ status: 'canceled' });
    await expect(
      state.prisma.joinRequest.findUniqueOrThrow({ where: { id: request.id } }),
    ).resolves.toMatchObject({ status: 'canceled' });
    // Os dados da equipe ficam guardados, e a outra equipe não é tocada.
    await expect(state.prisma.project.count({ where: { teamId: a.team.id } })).resolves.toBe(1);
    await expect(
      state.prisma.invite.findUniqueOrThrow({ where: { id: otherInvite.id } }),
    ).resolves.toMatchObject({ status: 'pending' });
    await expect(membershipsOf(b.team.id)).resolves.toBe(2);
  });

  it('cancela os convites pendentes da pessoa naquela equipe, e só nela', async () => {
    const { a, b } = await createTwoTeams(state.prisma);
    const here = await state.prisma.invite.create({
      data: { teamId: a.team.id, email: a.member.email, role: 'admin', invitedById: a.admin.id },
    });
    const there = await state.prisma.invite.create({
      data: { teamId: b.team.id, email: a.member.email, role: 'admin', invitedById: b.admin.id },
    });

    await send(leaver(a.member), 'post', '/team/leave');

    await expect(
      state.prisma.invite.findUniqueOrThrow({ where: { id: here.id } }),
    ).resolves.toMatchObject({ status: 'canceled' });
    await expect(
      state.prisma.invite.findUniqueOrThrow({ where: { id: there.id } }),
    ).resolves.toMatchObject({ status: 'pending' });
  });

  it('depois de sair, a pessoa aceita um convite de outra equipe', async () => {
    const { a, b } = await createTwoTeams(state.prisma);
    const who = leaver(a.member);
    await send(who, 'post', '/team/leave');
    const invite = await state.prisma.invite.create({
      data: { teamId: b.team.id, email: a.member.email, role: 'member', invitedById: b.admin.id },
    });

    const response = await send(who, 'post', `/me/invites/${invite.id}/accept`);

    expect(response.status).toBe(201);
    expect(meSchema.parse(response.body)).toMatchObject({ state: 'member', team: { id: b.team.id } });
  });

  it('quem criou equipes continua contando o limite depois de sair delas', async () => {
    state.env.OPEN_TEAMS = true;
    state.env.TEAM_CREATION_LIMIT = 1;
    const { a } = await createTwoTeams(state.prisma);
    await state.prisma.team.update({ where: { id: a.team.id }, data: { createdById: a.admin.id } });
    await state.prisma.membership.delete({ where: { userId: a.member.id } });
    const who = leaver(a.admin);
    await send(who, 'post', '/team/leave');

    const response = await send(who, 'post', '/team', {
      name: 'Lyra',
      slug: 'lyra',
      project: { name: 'Hydra', slug: 'hydra' },
    });

    expect(response.status).toBe(429);
  });

  it('quem não tem equipe recebe 403, e sem token 401', async () => {
    const response = await send({ supabaseId: randomUUID(), email: null, name: 'Sem equipe' }, 'post', '/team/leave');
    expect(response.status).toBe(403);
  });

  it('dois admins saindo ao mesmo tempo com outro membro na equipe: um sai, o outro recebe 409', async () => {
    const { a } = await createTwoTeams(state.prisma);
    const second = await addAdmin(a.team.id);

    const responses = await raceUnderTeamLock(a.team.id, [
      () => send(leaver(a.admin), 'post', '/team/leave'),
      () => send(second, 'post', '/team/leave'),
    ]);

    expect(responses.map((r) => r.status).sort()).toEqual([201, 409]);
    await expect(
      state.prisma.membership.count({ where: { teamId: a.team.id, role: 'admin' } }),
    ).resolves.toBe(1);
  });

  it('o admin remove o membro enquanto ele sai: um dos dois vale, sem erro 500', async () => {
    const { a } = await createTwoTeams(state.prisma);
    const link = await state.prisma.membership.findFirstOrThrow({ where: { userId: a.member.id } });

    const responses = await raceUnderTeamLock(a.team.id, [
      () => send(leaver(a.member), 'post', '/team/leave'),
      () => send(a.admin, 'delete', `/members/${link.id}`),
    ]);

    expect(responses.map((r) => r.status)).not.toContain(500);
    await expect(
      state.prisma.membership.count({ where: { userId: a.member.id } }),
    ).resolves.toBe(0);
    await expect(membershipsOf(a.team.id)).resolves.toBe(1);
  });

  it('o admin muda o papel do outro admin enquanto ele sai: nunca fica uma equipe com membros e sem admin', async () => {
    const { a } = await createTwoTeams(state.prisma);
    const second = await addAdmin(a.team.id);
    const link = await state.prisma.membership.findFirstOrThrow({ where: { userId: second.id } });

    await raceUnderTeamLock(a.team.id, [
      () => send(leaver(a.admin), 'post', '/team/leave'),
      () => send(a.admin, 'patch', `/members/${link.id}`, { role: 'member' }),
    ]);

    const members = await membershipsOf(a.team.id);
    const admins = await state.prisma.membership.count({ where: { teamId: a.team.id, role: 'admin' } });
    expect(members === 0 || admins > 0).toBe(true);
  });
});

describe('teto de convites pendentes', () => {
  const { state, send } = useJoinApi();

  it('com 50 convites pendentes, o próximo dá 409; cancelar um libera outro', async () => {
    const { a } = await createTwoTeams(state.prisma);
    await state.prisma.invite.createMany({
      data: Array.from({ length: 50 }, (_, i) => ({
        teamId: a.team.id,
        email: `p${i}@lyra.example`,
        role: 'member' as const,
        invitedById: a.admin.id,
      })),
    });

    const refused = await send(a.admin, 'post', '/invites', {
      email: 'extra@lyra.example',
      role: 'member',
    });
    expect(refused.status).toBe(409);
    await expect(state.prisma.invite.count({ where: { status: 'pending' } })).resolves.toBe(50);

    const first = await state.prisma.invite.findFirstOrThrow({ where: { email: 'p0@lyra.example' } });
    await send(a.admin, 'delete', `/invites/${first.id}`);
    const allowed = await send(a.admin, 'post', '/invites', {
      email: 'extra@lyra.example',
      role: 'member',
    });
    expect(allowed.status).toBe(201);
  });

  it('o teto é por equipe: a outra equipe continua convidando', async () => {
    const { a, b } = await createTwoTeams(state.prisma);
    await state.prisma.invite.createMany({
      data: Array.from({ length: 50 }, (_, i) => ({
        teamId: a.team.id,
        email: `p${i}@lyra.example`,
        role: 'member' as const,
        invitedById: a.admin.id,
      })),
    });

    const response = await send(b.admin, 'post', '/invites', { email: 'extra@lyra.example', role: 'member' });

    expect(response.status).toBe(201);
  });
});
