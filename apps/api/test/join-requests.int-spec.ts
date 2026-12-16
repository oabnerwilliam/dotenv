import { randomUUID } from 'node:crypto';
import {
  apiErrorSchema,
  joinRequestsSchema,
  meSchema,
  ownJoinRequestSchema,
  teamSearchSchema,
} from '@env/shared';
import { raceUnderTeamLock } from './support/hold-team-lock';
import { type Person, useJoinApi } from './support/join-api';
import { resetDb } from './support/reset-db';
import { createTwoTeams } from './support/two-teams';

const GUEST = 'visita@lyra.example';

describe('busca e pedidos de entrada', () => {
  const { identity, state, person, send } = useJoinApi();

  type Teams = Awaited<ReturnType<typeof createTwoTeams>>;

  /** Um membro ou admin das equipes de teste com o e-mail verificado, como o Supabase diria. */
  function verified(user: Teams['a']['admin']): Person {
    identity.emails.set(user.supabaseId, user.email);
    return user;
  }

  const discoverable = (teamId: string, value = true) =>
    state.prisma.team.update({ where: { id: teamId }, data: { discoverable: value } });

  function requestJoin(who: Person, slug: string) {
    return send(who, 'post', '/join-requests', { slug });
  }

  describe('GET /teams/search', () => {
    it('acha só equipes liberadas, sem diferenciar maiúsculas, pelo pedaço do nome', async () => {
      const { a } = await createTwoTeams(state.prisma);
      await discoverable(a.team.id);
      await state.prisma.team.create({
        data: { name: 'Acme Labs', slug: 'acme-labs', discoverable: true },
      });
      // Oculta: nunca aparece, mesmo com o nome parecido.
      await state.prisma.team.create({ data: { name: 'Acme Oculta', slug: 'acme-oculta' } });

      const response = await send(person(GUEST), 'get', '/teams/search?q=ACM');

      expect(response.status).toBe(200);
      const teams = teamSearchSchema.parse(response.body);
      expect(response.body).toEqual(teams);
      expect(teams).toEqual([
        { name: 'Acme', slug: 'acme' },
        { name: 'Acme Labs', slug: 'acme-labs' },
      ]);
    });

    it('devolve só nome e endereço, nunca o id nem outro dado da equipe', async () => {
      const { a } = await createTwoTeams(state.prisma);
      await discoverable(a.team.id);

      const response = await send(person(GUEST), 'get', '/teams/search?q=acme');

      expect(Object.keys(response.body[0]).sort()).toEqual(['name', 'slug']);
    });

    it('com menos de 3 letras, sem texto ou com texto longo demais, dá 400', async () => {
      const guest = person(GUEST);
      for (const query of ['?q=ac', '?q=%20%20a%20', '', `?q=${'a'.repeat(61)}`]) {
        const response = await send(guest, 'get', `/teams/search${query}`);
        expect(response.status).toBe(400);
        expect(apiErrorSchema.parse(response.body).code).toBe('VALIDATION');
      }
    });

    it('trata % e _ como letras comuns, não como curinga', async () => {
      const { a } = await createTwoTeams(state.prisma);
      await discoverable(a.team.id);
      const guest = person(GUEST);

      for (const q of ['%%%', '___', 'ac_e', 'a%e']) {
        const response = await send(guest, 'get', `/teams/search?q=${encodeURIComponent(q)}`);
        expect(response.status).toBe(200);
        expect(response.body).toEqual([]);
      }
    });

    it('devolve no máximo 10 equipes, por ordem de nome', async () => {
      for (let i = 0; i < 12; i++) {
        await state.prisma.team.create({
          data: {
            name: `Orion ${String(i).padStart(2, '0')}`,
            slug: `orion-${i}`,
            discoverable: true,
          },
        });
      }

      const response = await send(person(GUEST), 'get', '/teams/search?q=orion');

      expect(response.body).toHaveLength(10);
      expect(response.body.map((team: { name: string }) => team.name)).toEqual(
        Array.from({ length: 10 }, (_, i) => `Orion ${String(i).padStart(2, '0')}`),
      );
    });

    it('o e-mail sem verificação recebe 403 e quem já é membro recebe 409', async () => {
      const { a } = await createTwoTeams(state.prisma);
      await discoverable(a.team.id);

      expect((await send(person(null), 'get', '/teams/search?q=acme')).status).toBe(403);
      expect((await send(verified(a.member), 'get', '/teams/search?q=acme')).status).toBe(409);
    });

    it('acima do limite por conta, recusa com 429; outra conta não é afetada', async () => {
      const heavy = person(GUEST);
      let last = 0;
      for (let i = 0; i < 40 && last !== 429; i++) {
        last = (await send(heavy, 'get', '/teams/search?q=acme')).status;
      }
      expect(last).toBe(429);

      const other = await send(person('outra@lyra.example'), 'get', '/teams/search?q=acme');
      expect(other.status).toBe(200);
    });
  });

  describe('POST /join-requests', () => {
    it('cria o pedido pendente e a pessoa, e responde com a equipe e a data', async () => {
      const { a } = await createTwoTeams(state.prisma);
      await discoverable(a.team.id);
      const guest = person(GUEST, 'Visita Lyra');

      const response = await requestJoin(guest, 'acme');

      expect(response.status).toBe(201);
      const own = ownJoinRequestSchema.parse(response.body);
      expect(response.body).toEqual(own);
      expect(own.team).toEqual({ name: 'Acme', slug: 'acme' });
      await expect(
        state.prisma.joinRequest.findUniqueOrThrow({
          where: { id: own.id },
          include: { user: true },
        }),
      ).resolves.toMatchObject({
        status: 'pending',
        teamId: a.team.id,
        user: { email: GUEST, supabaseId: guest.supabaseId, name: 'Visita Lyra' },
      });
      // O /me mostra o pedido, e a pessoa ainda não é membro.
      const me = meSchema.parse((await send(guest, 'get', '/me')).body);
      expect(me).toMatchObject({ state: 'no_team', joinRequest: { id: own.id } });
    });

    it('equipe oculta e equipe que não existe dão o mesmo 404, sem criar a pessoa', async () => {
      await createTwoTeams(state.prisma); // Acme e Vega, ocultas
      const guest = person(GUEST);

      const hidden = await requestJoin(guest, 'acme');
      const missing = await requestJoin(guest, 'nao-existe');

      expect([hidden.status, missing.status]).toEqual([404, 404]);
      expect(hidden.body).toEqual(missing.body);
      await expect(state.prisma.user.count({ where: { email: GUEST } })).resolves.toBe(0);
      await expect(state.prisma.joinRequest.count()).resolves.toBe(0);
    });

    it('corpo sem endereço ou inválido dá 400', async () => {
      const guest = person(GUEST);
      expect((await send(guest, 'post', '/join-requests', {})).status).toBe(400);
      expect((await requestJoin(guest, 'Acme!')).status).toBe(400);
    });

    it('o e-mail sem verificação recebe 403; quem já é membro, 409', async () => {
      const { a, b } = await createTwoTeams(state.prisma);
      await discoverable(b.team.id);

      expect((await requestJoin(person(null), 'vega')).status).toBe(403);
      expect((await requestJoin(verified(a.member), 'vega')).status).toBe(409);
      await expect(state.prisma.joinRequest.count()).resolves.toBe(0);
    });

    it('um pedido pendente por pessoa: o segundo, na mesma equipe ou em outra, dá 409', async () => {
      const { a, b } = await createTwoTeams(state.prisma);
      await discoverable(a.team.id);
      await discoverable(b.team.id);
      const guest = person(GUEST);
      expect((await requestJoin(guest, 'acme')).status).toBe(201);

      expect((await requestJoin(guest, 'acme')).status).toBe(409);
      expect((await requestJoin(guest, 'vega')).status).toBe(409);
      await expect(state.prisma.joinRequest.count({ where: { status: 'pending' } })).resolves.toBe(
        1,
      );
    });

    it('depois de cancelar, pede de novo na hora, para a mesma equipe ou para outra', async () => {
      const { a, b } = await createTwoTeams(state.prisma);
      await discoverable(a.team.id);
      await discoverable(b.team.id);
      const guest = person(GUEST);
      const first = await requestJoin(guest, 'acme');
      expect((await send(guest, 'delete', `/join-requests/${first.body.id}`)).status).toBe(200);

      const second = await requestJoin(guest, 'acme');
      expect(second.status).toBe(201);
      await send(guest, 'delete', `/join-requests/${second.body.id}`);
      expect((await requestJoin(guest, 'vega')).status).toBe(201);
    });

    it('depois de 5 pedidos à mesma equipe em 24 horas, recusa o sexto com 429', async () => {
      const { a } = await createTwoTeams(state.prisma);
      await discoverable(a.team.id);
      const guest = person(GUEST);

      for (let i = 0; i < 5; i++) {
        const created = await requestJoin(guest, 'acme');
        expect(created.status).toBe(201);
        await send(guest, 'delete', `/join-requests/${created.body.id}`);
      }
      const sixth = await requestJoin(guest, 'acme');

      expect(sixth.status).toBe(429);
      expect(apiErrorSchema.parse(sixth.body).code).toBe('RATE_LIMITED');
      await expect(state.prisma.joinRequest.count({ where: { status: 'pending' } })).resolves.toBe(
        0,
      );
    });

    it('os pedidos de mais de 24 horas não entram na conta dos 5', async () => {
      const { a } = await createTwoTeams(state.prisma);
      await discoverable(a.team.id);
      const guest = person(GUEST);
      const user = await state.prisma.user.create({
        data: { supabaseId: guest.supabaseId, email: GUEST, name: 'Visita' },
      });
      const old = new Date(Date.now() - 25 * 3600_000);
      for (let i = 0; i < 5; i++) {
        await state.prisma.joinRequest.create({
          data: {
            teamId: a.team.id,
            userId: user.id,
            status: 'canceled',
            createdAt: old,
            decidedAt: old,
          },
        });
      }

      expect((await requestJoin(guest, 'acme')).status).toBe(201);
    });

    it('apaga os cancelados e recusados de mais de 30 dias e guarda os aprovados e os recentes', async () => {
      const { a } = await createTwoTeams(state.prisma);
      await discoverable(a.team.id);
      const guest = person(GUEST);
      const user = await state.prisma.user.create({
        data: { supabaseId: guest.supabaseId, email: GUEST, name: 'Visita' },
      });
      const longAgo = new Date(Date.now() - 31 * 86_400_000);
      const recent = new Date(Date.now() - 2 * 86_400_000);
      const make = (status: 'canceled' | 'rejected' | 'approved', at: Date) =>
        state.prisma.joinRequest.create({
          data: { teamId: a.team.id, userId: user.id, status, createdAt: at, decidedAt: at },
        });
      const oldCanceled = await make('canceled', longAgo);
      const oldRejected = await make('rejected', longAgo);
      const oldApproved = await make('approved', longAgo);
      const recentCanceled = await make('canceled', recent);

      expect((await requestJoin(guest, 'acme')).status).toBe(201);

      const left = (await state.prisma.joinRequest.findMany({ select: { id: true } })).map(
        (request) => request.id,
      );
      expect(left).not.toContain(oldCanceled.id);
      expect(left).not.toContain(oldRejected.id);
      expect(left).toContain(oldApproved.id);
      expect(left).toContain(recentCanceled.id);
    });

    it('com 50 pedidos pendentes na equipe, o próximo dá 429 e a lista não cresce', async () => {
      const { a } = await createTwoTeams(state.prisma);
      await discoverable(a.team.id);
      const users = await Promise.all(
        Array.from({ length: 50 }, (_, i) =>
          state.prisma.user.create({
            data: { supabaseId: randomUUID(), email: `p${i}@lyra.example`, name: `Pessoa ${i}` },
          }),
        ),
      );
      await state.prisma.joinRequest.createMany({
        data: users.map((user) => ({ teamId: a.team.id, userId: user.id })),
      });

      const response = await requestJoin(person(GUEST), 'acme');

      expect(response.status).toBe(429);
      await expect(state.prisma.joinRequest.count({ where: { status: 'pending' } })).resolves.toBe(
        50,
      );
    });

    it('dois pedidos simultâneos da mesma pessoa criam um só', async () => {
      const { a, b } = await createTwoTeams(state.prisma);
      await discoverable(a.team.id);
      await discoverable(b.team.id);
      const guest = person(GUEST);
      identity.holdUntil(2);

      const responses = await Promise.all([requestJoin(guest, 'acme'), requestJoin(guest, 'vega')]);

      expect(responses.map((r) => r.status).sort()).toEqual([201, 409]);
      await expect(state.prisma.joinRequest.count({ where: { status: 'pending' } })).resolves.toBe(
        1,
      );
    });
  });

  describe('DELETE /join-requests/:id', () => {
    async function pendingRequest() {
      const teams = await createTwoTeams(state.prisma);
      await discoverable(teams.a.team.id);
      const guest = person(GUEST);
      const created = await requestJoin(guest, 'acme');
      return { ...teams, guest, id: created.body.id as string };
    }

    it('cancela o próprio pedido pendente', async () => {
      const { guest, id } = await pendingRequest();

      const response = await send(guest, 'delete', `/join-requests/${id}`);

      expect(response.status).toBe(200);
      await expect(
        state.prisma.joinRequest.findUniqueOrThrow({ where: { id } }),
      ).resolves.toMatchObject({ status: 'canceled' });
      expect((await send(guest, 'get', '/me')).body.joinRequest).toBeNull();
    });

    it('o pedido de outra pessoa, o que não existe e o que não é UUID dão 404', async () => {
      const { id } = await pendingRequest();
      const other = person('outra@lyra.example');

      for (const target of [id, randomUUID(), 'não-é-uuid']) {
        expect((await send(other, 'delete', `/join-requests/${target}`)).status).toBe(404);
      }
      await expect(
        state.prisma.joinRequest.findUniqueOrThrow({ where: { id } }),
      ).resolves.toMatchObject({ status: 'pending' });
    });

    it('um pedido já aprovado dá 409 e não desfaz a entrada', async () => {
      const { a, guest, id } = await pendingRequest();
      await send(a.admin, 'post', `/join-requests/${id}/approve`, { role: 'member' });

      const response = await send(guest, 'delete', `/join-requests/${id}`);

      expect(response.status).toBe(409);
      expect(apiErrorSchema.parse(response.body).code).toBe('STATE_CHANGED');
      await expect(
        state.prisma.membership.count({ where: { user: { email: GUEST } } }),
      ).resolves.toBe(1);
    });
  });

  describe('GET /join-requests (admin)', () => {
    it('lista só os pendentes da própria equipe, do mais antigo ao mais novo, com quem pediu', async () => {
      const { a, b } = await createTwoTeams(state.prisma);
      const mk = (email: string, name: string, avatarUrl: string | null) =>
        state.prisma.user.create({ data: { supabaseId: randomUUID(), email, name, avatarUrl } });
      const late = await mk('tarde@lyra.example', 'Tarde', null);
      const early = await mk('cedo@lyra.example', 'Cedo', 'https://img.lyra.example/c.png');
      const gone = await mk('saiu@lyra.example', 'Saiu', null);
      const other = await mk('vega@lyra.example', 'Da Vega', null);
      await state.prisma.joinRequest.createMany({
        data: [
          { teamId: a.team.id, userId: late.id, createdAt: new Date('2026-12-03T10:00:00Z') },
          { teamId: a.team.id, userId: early.id, createdAt: new Date('2026-12-01T10:00:00Z') },
          { teamId: a.team.id, userId: gone.id, status: 'canceled' },
          { teamId: b.team.id, userId: other.id },
        ],
      });

      const response = await send(a.admin, 'get', '/join-requests');

      expect(response.status).toBe(200);
      const list = joinRequestsSchema.parse(response.body);
      expect(response.body).toEqual(list);
      expect(list.map((request) => request.user)).toEqual([
        { name: 'Cedo', email: 'cedo@lyra.example', avatarUrl: 'https://img.lyra.example/c.png' },
        { name: 'Tarde', email: 'tarde@lyra.example', avatarUrl: null },
      ]);
    });

    it('membro comum e quem não tem equipe não veem a lista', async () => {
      const { a } = await createTwoTeams(state.prisma);

      expect((await send(a.member, 'get', '/join-requests')).status).toBe(403);
      expect((await send(person(GUEST), 'get', '/join-requests')).status).toBe(403);
    });
  });

  describe('aprovar e recusar', () => {
    async function pending() {
      const teams = await createTwoTeams(state.prisma);
      await discoverable(teams.a.team.id);
      const guest = person(GUEST, 'Visita Lyra');
      const created = await requestJoin(guest, 'acme');
      return { ...teams, guest, id: created.body.id as string };
    }

    const approve = (who: Person, id: string, body: object = { role: 'member' }) =>
      send(who, 'post', `/join-requests/${id}/approve`, body);

    it.each(['admin', 'member'] as const)(
      'o admin aprova escolhendo o papel %s: a pessoa vira membro e o pedido guarda quem decidiu',
      async (role) => {
        const { a, guest, id } = await pending();

        const response = await approve(a.admin, id, { role });

        expect(response.status).toBe(201);
        await expect(
          state.prisma.joinRequest.findUniqueOrThrow({ where: { id } }),
        ).resolves.toMatchObject({ status: 'approved', role, decidedById: a.admin.id });
        const me = meSchema.parse((await send(guest, 'get', '/me')).body);
        expect(me).toMatchObject({ state: 'member', role, team: { id: a.team.id } });
        expect((await send(a.admin, 'get', '/join-requests')).body).toEqual([]);
      },
    );

    it('o convite pendente do mesmo e-mail na equipe fica aceito junto', async () => {
      const { a, id } = await pending();
      const invite = await state.prisma.invite.create({
        data: { teamId: a.team.id, email: GUEST, role: 'admin', invitedById: a.admin.id },
      });

      await approve(a.admin, id);

      await expect(
        state.prisma.invite.findUniqueOrThrow({ where: { id: invite.id } }),
      ).resolves.toMatchObject({ status: 'accepted' });
    });

    it('o papel é obrigatório e precisa ser válido', async () => {
      const { a, id } = await pending();

      for (const body of [{}, { role: 'owner' }]) {
        expect((await approve(a.admin, id, body)).status).toBe(400);
      }
      await expect(
        state.prisma.joinRequest.findUniqueOrThrow({ where: { id } }),
      ).resolves.toMatchObject({ status: 'pending' });
    });

    // Isolamento: o admin de uma equipe nunca decide o pedido de outra.
    it('o admin de outra equipe não aprova nem recusa: 404 e nada muda', async () => {
      const { a, b, id } = await pending();

      expect((await approve(b.admin, id, { role: 'admin' })).status).toBe(404);
      expect((await send(b.admin, 'post', `/join-requests/${id}/reject`)).status).toBe(404);
      await expect(
        state.prisma.joinRequest.findUniqueOrThrow({ where: { id } }),
      ).resolves.toMatchObject({ status: 'pending' });
      await expect(state.prisma.membership.count({ where: { teamId: a.team.id } })).resolves.toBe(
        2,
      );
    });

    it('membro comum recebe 403; id que não existe ou não é UUID dá 404', async () => {
      const { a, id } = await pending();

      expect((await approve(a.member, id)).status).toBe(403);
      for (const bad of [randomUUID(), 'não-é-uuid']) {
        expect((await send(a.admin, 'post', `/join-requests/${bad}/reject`)).status).toBe(404);
      }
    });

    it('recusar marca o pedido como recusado, sem criar vínculo, e a pessoa pode pedir de novo', async () => {
      const { a, guest, id } = await pending();

      const response = await send(a.admin, 'post', `/join-requests/${id}/reject`);

      expect(response.status).toBe(201);
      await expect(
        state.prisma.joinRequest.findUniqueOrThrow({ where: { id } }),
      ).resolves.toMatchObject({ status: 'rejected', decidedById: a.admin.id });
      await expect(
        state.prisma.membership.count({ where: { user: { email: GUEST } } }),
      ).resolves.toBe(0);
      expect((await requestJoin(guest, 'acme')).status).toBe(201);
    });

    it('um pedido já decidido dá 409', async () => {
      const { a, id } = await pending();
      await send(a.admin, 'post', `/join-requests/${id}/reject`);

      expect((await approve(a.admin, id)).status).toBe(409);
      const again = await send(a.admin, 'post', `/join-requests/${id}/reject`);
      expect(again.status).toBe(409);
      expect(apiErrorSchema.parse(again.body).code).toBe('STATE_CHANGED');
    });

    it('aprovar quem já tem vínculo dá 409 e deixa o pedido cancelado', async () => {
      const { a, b, id } = await pending();
      const user = await state.prisma.user.findFirstOrThrow({ where: { email: GUEST } });
      // Corrida: a pessoa entrou em outra equipe depois de pedir.
      await state.prisma.membership.create({
        data: { teamId: b.team.id, userId: user.id, role: 'member' },
      });

      const response = await approve(a.admin, id, { role: 'admin' });

      expect(response.status).toBe(409);
      // O código diz ao front que o pedido mudou: a lista é recarregada e o botão fecha.
      expect(response.body).toMatchObject({ code: 'STATE_CHANGED' });
      await expect(
        state.prisma.joinRequest.findUniqueOrThrow({ where: { id } }),
      ).resolves.toMatchObject({ status: 'canceled' });
      await expect(
        state.prisma.membership.findMany({ where: { userId: user.id } }),
      ).resolves.toHaveLength(1);
    });

    it('depois de ocultar a equipe, os pedidos que já estavam pendentes continuam valendo', async () => {
      const { a, id } = await pending();
      await discoverable(a.team.id, false);

      expect((await approve(a.admin, id)).status).toBe(201);
    });

    it('dois admins aprovando o mesmo pedido ao mesmo tempo: um vence, o outro recebe 409', async () => {
      const { a, id } = await pending();
      const second = await state.prisma.user.create({
        data: { supabaseId: randomUUID(), email: 'admin2@acme.example', name: 'Admin 2' },
      });
      await state.prisma.membership.create({
        data: { teamId: a.team.id, userId: second.id, role: 'admin' },
      });

      const responses = await raceUnderTeamLock(a.team.id, [
        () => approve(a.admin, id, { role: 'member' }),
        () => approve(second, id, { role: 'admin' }),
      ]);

      expect(responses.map((r) => r.status).sort()).toEqual([201, 409]);
      await expect(
        state.prisma.membership.count({ where: { user: { email: GUEST } } }),
      ).resolves.toBe(1);
    });

    it('aprovar e cancelar ao mesmo tempo: nunca fica vínculo com pedido cancelado', async () => {
      for (let i = 0; i < 5; i++) {
        await resetDb(state.prisma);
        const { a, guest, id } = await pending();

        const [approved, canceled] = await Promise.all([
          approve(a.admin, id),
          send(guest, 'delete', `/join-requests/${id}`),
        ]);

        const request = await state.prisma.joinRequest.findUniqueOrThrow({ where: { id } });
        const memberships = await state.prisma.membership.count({
          where: { user: { email: GUEST } },
        });
        expect([approved.status, canceled.status]).not.toContain(500);
        expect([request.status, memberships]).toEqual(
          request.status === 'approved' ? ['approved', 1] : ['canceled', 0],
        );
      }
    });

    // A aprovação e o aceite pegam as linhas na mesma ordem (o pedido, depois o vínculo): sem
    // impasse entre os dois, sempre sai um vínculo só e nenhuma resposta 500.
    it('aprovar o pedido e aceitar um convite de outra equipe ao mesmo tempo: um vínculo e nenhum erro 500', async () => {
      for (let i = 0; i < 5; i++) {
        await resetDb(state.prisma);
        const { a, b, guest, id } = await pending();
        const invite = await state.prisma.invite.create({
          data: { teamId: b.team.id, email: GUEST, role: 'member', invitedById: b.admin.id },
        });

        const responses = await Promise.all([
          approve(a.admin, id),
          send(guest, 'post', `/me/invites/${invite.id}/accept`),
        ]);

        expect(responses.map((r) => r.status)).not.toContain(500);
        await expect(
          state.prisma.membership.count({ where: { user: { email: GUEST } } }),
        ).resolves.toBe(1);
      }
    });

    // A criação da equipe também pega o pedido antes do vínculo: aprovar e criar ao mesmo tempo
    // não dá impasse, e a pessoa termina com um vínculo só.
    it('aprovar o pedido e a pessoa criar a própria equipe ao mesmo tempo: um vínculo e nenhum erro 500', async () => {
      state.env.OPEN_TEAMS = true;
      for (let i = 0; i < 5; i++) {
        await resetDb(state.prisma);
        const { a, guest, id } = await pending();

        const responses = await Promise.all([
          approve(a.admin, id),
          send(guest, 'post', '/team', {
            name: 'Lyra',
            slug: 'lyra',
            project: { name: 'Hydra', slug: 'hydra' },
          }),
        ]);

        expect(responses.map((r) => r.status)).not.toContain(500);
        await expect(
          state.prisma.membership.count({ where: { user: { email: GUEST } } }),
        ).resolves.toBe(1);
        const request = await state.prisma.joinRequest.findUniqueOrThrow({ where: { id } });
        expect(['approved', 'canceled']).toContain(request.status);
      }
    });

    // O último membro sai (a equipe fica oculta) enquanto alguém pede para entrar: o pedido nunca
    // sobra pendente numa equipe vazia.
    it('o único membro sair e alguém pedir para entrar ao mesmo tempo: nenhum pedido pendente sobra e nenhum erro 500', async () => {
      for (let i = 0; i < 5; i++) {
        await resetDb(state.prisma);
        const { a } = await createTwoTeams(state.prisma);
        await state.prisma.membership.delete({ where: { userId: a.member.id } });
        await discoverable(a.team.id);
        const guest = person(GUEST);

        const responses = await Promise.all([
          send(a.admin, 'post', '/team/leave'),
          requestJoin(guest, 'acme'),
        ]);

        expect(responses.map((r) => r.status)).not.toContain(500);
        await expect(
          state.prisma.joinRequest.count({ where: { teamId: a.team.id, status: 'pending' } }),
        ).resolves.toBe(0);
        await expect(
          state.prisma.team.findUniqueOrThrow({ where: { id: a.team.id } }),
        ).resolves.toMatchObject({ discoverable: false });
      }
    });
  });

  describe('PATCH /team (aparecer na busca)', () => {
    it('o admin libera e oculta; o /me e a busca acompanham', async () => {
      const { a } = await createTwoTeams(state.prisma);
      const guest = person(GUEST);
      expect((await send(guest, 'get', '/teams/search?q=acme')).body).toEqual([]);

      const on = await send(a.admin, 'patch', '/team', { discoverable: true });
      expect([on.status, on.body]).toEqual([200, { discoverable: true }]);
      expect((await send(guest, 'get', '/teams/search?q=acme')).body).toHaveLength(1);
      await expect(
        state.prisma.team.findUniqueOrThrow({ where: { id: a.team.id } }),
      ).resolves.toMatchObject({ discoverable: true });

      await send(a.admin, 'patch', '/team', { discoverable: false });
      expect((await send(guest, 'get', '/teams/search?q=acme')).body).toEqual([]);
    });

    it('o /me de membro mostra se a equipe aparece na busca', async () => {
      const { a } = await createTwoTeams(state.prisma);
      await discoverable(a.team.id);

      const me = meSchema.parse((await send(a.member, 'get', '/me')).body);

      expect(me).toMatchObject({ state: 'member', team: { discoverable: true } });
    });

    it('membro comum recebe 403 e só a própria equipe é alterada', async () => {
      const { a, b } = await createTwoTeams(state.prisma);

      expect((await send(a.member, 'patch', '/team', { discoverable: true })).status).toBe(403);
      await send(a.admin, 'patch', '/team', { discoverable: true });

      await expect(
        state.prisma.team.findUniqueOrThrow({ where: { id: b.team.id } }),
      ).resolves.toMatchObject({ discoverable: false });
    });

    it('corpo inválido dá 400', async () => {
      const { a } = await createTwoTeams(state.prisma);
      for (const body of [{}, { discoverable: 'sim' }]) {
        expect((await send(a.admin, 'patch', '/team', body)).status).toBe(400);
      }
    });
  });

  describe('outros caminhos para ter equipe', () => {
    it('criar a própria equipe cancela o pedido pendente', async () => {
      const { a } = await createTwoTeams(state.prisma);
      await discoverable(a.team.id);
      state.env.OPEN_TEAMS = true;
      const guest = person(GUEST);
      const created = await requestJoin(guest, 'acme');

      const response = await send(guest, 'post', '/team', {
        name: 'Lyra',
        slug: 'lyra',
        project: { name: 'Hydra', slug: 'hydra' },
      });

      expect(response.status).toBe(201);
      await expect(
        state.prisma.joinRequest.findUniqueOrThrow({ where: { id: created.body.id } }),
      ).resolves.toMatchObject({ status: 'canceled' });
    });

    it('remover alguém cancela os pedidos pendentes dele naquela equipe', async () => {
      const { a } = await createTwoTeams(state.prisma);
      const request = await state.prisma.joinRequest.create({
        data: { teamId: a.team.id, userId: a.member.id },
      });
      const link = await state.prisma.membership.findFirstOrThrow({
        where: { userId: a.member.id },
      });

      const response = await send(a.admin, 'delete', `/members/${link.id}`);

      expect(response.status).toBe(200);
      await expect(
        state.prisma.joinRequest.findUniqueOrThrow({ where: { id: request.id } }),
      ).resolves.toMatchObject({ status: 'canceled' });
    });
  });
});
