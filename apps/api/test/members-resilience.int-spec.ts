import { randomUUID } from 'node:crypto';
import { apiErrorSchema } from '@env/shared';
import type { INestApplication } from '@nestjs/common';
import { Client } from 'pg';
import request from 'supertest';
import { IdentityVerifier } from '../src/auth/identity-verifier';
import { JWKS } from '../src/auth/token-verifier';
import { saveUser } from '../src/me/save-user';
import { PrismaService } from '../src/prisma/prisma.service';
import { createApp } from './create-app';
import { createIdentityStub, createTestAuth } from './support/auth';
import { resetDb } from './support/reset-db';
import { createTwoTeams } from './support/two-teams';

const GUEST = 'ana@acme.example';

// O que acontece quando a trava da equipe demora, quando muitas escritas chegam juntas, e o
// limite da religação de contas (ADR 0003).
describe('membros: limites da trava e da religação de contas', () => {
  const identity = createIdentityStub();
  let auth: Awaited<ReturnType<typeof createTestAuth>>;
  let app: INestApplication;
  let prisma: PrismaService;
  let teams: Awaited<ReturnType<typeof createTwoTeams>>;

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

  const tokenOf = (supabaseId: string) => auth.signToken({ claims: { sub: supabaseId } });

  const invite = async (supabaseId: string, email: string) =>
    request(app.getHttpServer())
      .post('/invites')
      .set('Authorization', `Bearer ${await tokenOf(supabaseId)}`)
      .send({ email, role: 'member' });

  const getMe = async (supabaseId: string) =>
    request(app.getHttpServer())
      .get('/me')
      .set('Authorization', `Bearer ${await tokenOf(supabaseId)}`);

  const acceptInvite = async (supabaseId: string, id: string) =>
    request(app.getHttpServer())
      .post(`/me/invites/${id}/accept`)
      .set('Authorization', `Bearer ${await tokenOf(supabaseId)}`);

  /** Roda `work` com a linha da equipe travada por outra conexão. */
  async function whileTeamLocked<T>(teamId: string, work: () => Promise<T>): Promise<T> {
    const client = new Client({ connectionString: process.env.DATABASE_URL });
    await client.connect();
    try {
      await client.query('BEGIN');
      await client.query('SELECT 1 FROM "teams" WHERE "id" = $1 FOR NO KEY UPDATE', [teamId]);
      return await work();
    } finally {
      await client.query('ROLLBACK');
      await client.end();
    }
  }

  const BUSY = { code: 'CONFLICT', message: 'Outra alteração está em andamento. Tente de novo.' };

  it('trava presa além do prazo: 409 pede para tentar de novo, nada gravado, e a API se recupera', async () => {
    const { a } = teams;

    const response = await whileTeamLocked(a.team.id, () => invite(a.admin.supabaseId, GUEST));

    expect(response.status).toBe(409);
    expect(apiErrorSchema.parse(response.body)).toEqual(BUSY);
    await expect(prisma.invite.count()).resolves.toBe(0);
    expect((await invite(a.admin.supabaseId, GUEST)).status).toBe(201);
  }, 15_000);

  it('aceite que estoura o prazo da trava responde 409 e não consome o convite', async () => {
    const { a } = teams;
    const pending = await prisma.invite.create({
      data: { teamId: a.team.id, email: GUEST, role: 'member', invitedById: a.admin.id },
    });
    const supabaseId = randomUUID();
    identity.emails.set(supabaseId, GUEST);

    const refused = await whileTeamLocked(a.team.id, () => acceptInvite(supabaseId, pending.id));

    expect(refused.status).toBe(409);
    expect(apiErrorSchema.parse(refused.body)).toEqual(BUSY);
    await expect(prisma.invite.findFirstOrThrow()).resolves.toMatchObject({ status: 'pending' });
    await expect(prisma.user.count({ where: { email: GUEST } })).resolves.toBe(0);
    expect((await acceptInvite(supabaseId, pending.id)).body).toMatchObject({ state: 'member' });
  }, 15_000);

  it('religação que estoura o prazo da trava responde 409 e nada é gravado', async () => {
    const { a } = teams;
    await prisma.invite.create({
      data: { teamId: a.team.id, email: a.member.email, role: 'member', invitedById: a.admin.id },
    });
    identity.deleted.add(a.member.supabaseId);
    const supabaseId = randomUUID();
    identity.emails.set(supabaseId, a.member.email);

    const refused = await whileTeamLocked(a.team.id, () => getMe(supabaseId));

    expect(refused.status).toBe(409);
    expect(apiErrorSchema.parse(refused.body)).toEqual(BUSY);
    await expect(prisma.user.findUniqueOrThrow({ where: { id: a.member.id } })).resolves.toEqual(
      a.member,
    );
    await expect(prisma.invite.findFirstOrThrow()).resolves.toMatchObject({ status: 'pending' });
    expect((await getMe(supabaseId)).body).toMatchObject({
      state: 'member',
      user: { id: a.member.id },
    });
  }, 15_000);

  // Mais pedidos que conexões no pool: eles fazem fila, e nenhum falha nem trava os outros.
  it('muitas escritas simultâneas na mesma equipe terminam todas', async () => {
    const { a } = teams;

    const responses = await Promise.all(
      Array.from({ length: 30 }, (_, index) =>
        invite(a.admin.supabaseId, `pessoa${index}@acme.example`),
      ),
    );

    expect(responses.map((response) => response.status)).toEqual(Array(30).fill(201));
  }, 15_000);

  // Sem esta barreira, um e-mail verificado alheio à pessoa tiraria um membro da própria conta.
  it('a religação nunca desliga da conta quem tem vínculo', async () => {
    const { a, b } = teams;
    const other = await prisma.user.create({
      data: { supabaseId: randomUUID(), email: GUEST, name: 'Outra linha' },
    });
    const users = () => prisma.user.findMany({ orderBy: { id: 'asc' } });
    const before = await users();

    for (const member of [a.admin, b.member]) {
      await expect(
        prisma.$transaction((tx) =>
          saveUser(
            tx,
            {
              supabaseId: member.supabaseId,
              name: 'Qualquer',
              avatarUrl: null,
              claimedEmail: null,
            },
            other.email,
          ),
        ),
      ).rejects.toMatchObject({ code: 'P2002' });
    }
    await expect(users()).resolves.toEqual(before);
  });
});
