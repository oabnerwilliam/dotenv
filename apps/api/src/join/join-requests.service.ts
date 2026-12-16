import {
  type JoinRequest,
  NO_NAME,
  type OwnJoinRequest,
  PENDING_LIMIT,
  REQUESTS_PER_DAY,
  sanitizeName,
  type ApproveJoinRequestInput,
  type CreateJoinRequestInput,
} from '@env/shared';
import { Inject, Injectable } from '@nestjs/common';
import { z } from 'zod';
import { alreadyInTeam } from '../auth/access-errors';
import { assertStillAdmin } from '../auth/assert-still-admin';
import { IdentityVerifier } from '../auth/identity-verifier';
import type { Member as Actor } from '../auth/request';
import type { VerifiedToken } from '../auth/token-verifier';
import { AccountThrottle } from '../common/account-throttle';
import { AppError } from '../common/app-error';
import { CLOCK, type Clock } from '../common/clock';
import { lockTeam } from '../common/lock-team';
import { Prisma } from '../generated/prisma/client';
import { saveUser } from '../me/save-user';
import { PrismaService } from '../prisma/prisma.service';
import { assertNoTeam, requireVerifiedEmail } from './applicant';
import { JOIN_BUCKET } from './limits';

const DAY_MS = 24 * 60 * 60 * 1000;
// Pedidos cancelados e recusados ficam este tempo e depois são apagados.
const KEEP_DECIDED_MS = 30 * DAY_MS;

// O pedido como quem pediu o vê.
const OWN_FIELDS = {
  id: true,
  createdAt: true,
  team: { select: { name: true, slug: true } },
} satisfies Prisma.JoinRequestSelect;

// O pedido como o admin o vê.
const ADMIN_FIELDS = {
  id: true,
  createdAt: true,
  user: { select: { name: true, email: true, avatarUrl: true } },
} satisfies Prisma.JoinRequestSelect;

type OwnRow = Prisma.JoinRequestGetPayload<{ select: typeof OWN_FIELDS }>;
type AdminRow = Prisma.JoinRequestGetPayload<{ select: typeof ADMIN_FIELDS }>;

const uuid = z.guid();

// Pedidos de entrada (fase 4, história 01c). Do lado de quem pede, toda rota exige o e-mail
// verificado e não conta a equipe de quem chama (ela ainda não existe). Do lado do admin, toda
// consulta filtra pela equipe dele: o pedido de outra equipe é "não encontrado".
//
// Ordem das gravações que criam vínculo (aceitar convite, aprovar, criar equipe): primeiro a
// linha do pedido, depois o vínculo. Sem essa ordem igual nas duas pontas, uma aprovação e um
// aceite simultâneos da mesma pessoa poderiam esperar um pelo outro.
@Injectable()
export class JoinRequestsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly identity: IdentityVerifier,
    private readonly throttle: AccountThrottle,
    @Inject(CLOCK) private readonly clock: Clock,
  ) {}

  /** A pessoa pede para entrar em uma equipe liberada na busca, pelo endereço. */
  async create(auth: VerifiedToken, input: CreateJoinRequestInput): Promise<OwnJoinRequest> {
    const email = await requireVerifiedEmail(this.identity, auth);
    this.throttle.consume(JOIN_BUCKET.name, auth.supabaseId, JOIN_BUCKET.limit);

    // Equipe oculta e equipe que não existe têm a mesma resposta: o pedido não revela quem existe.
    const found = await this.prisma.team.findFirst({
      where: { slug: input.slug, discoverable: true },
      select: { id: true },
    });
    if (!found) throw teamNotFound();

    try {
      return await this.prisma.$transaction(async (tx) => {
        // Primeira instrução: o pedido entra na mesma fila de quem decide, convida e remove.
        await lockTeam(tx, found.id);

        // A equipe pode ter sido ocultada enquanto este pedido esperava a trava.
        const team = await tx.team.findFirst({
          where: { id: found.id, discoverable: true },
          select: { id: true },
        });
        if (!team) throw teamNotFound();
        await assertNoTeam(tx, email, auth.supabaseId);

        // A pessoa passa a existir aqui, no primeiro passo: o admin precisa ver quem pediu.
        const user = await saveUser(tx, auth, email);
        const now = this.clock.now().getTime();

        // Não acumula: cancelados e recusados antigos saem. Os aprovados ficam como registro.
        await tx.joinRequest.deleteMany({
          where: {
            status: { in: ['canceled', 'rejected'] },
            decidedAt: { lt: new Date(now - KEEP_DECIDED_MS) },
          },
        });

        const pending = await tx.joinRequest.findFirst({
          where: { userId: user.id, status: 'pending' },
          select: { id: true },
        });
        if (pending) throw alreadyPending();

        const today = await tx.joinRequest.count({
          where: {
            userId: user.id,
            teamId: team.id,
            createdAt: { gte: new Date(now - DAY_MS) },
          },
        });
        if (today >= REQUESTS_PER_DAY) {
          throw new AppError(
            'RATE_LIMITED',
            'Você já pediu várias vezes para entrar nesta equipe hoje. Tente de novo amanhã.',
          );
        }

        const waiting = await tx.joinRequest.count({
          where: { teamId: team.id, status: 'pending' },
        });
        if (waiting >= PENDING_LIMIT) {
          throw new AppError(
            'RATE_LIMITED',
            'Esta equipe já tem pedidos demais esperando resposta. Tente de novo mais tarde.',
          );
        }

        const created = await tx.joinRequest.create({
          data: { teamId: team.id, userId: user.id },
          select: OWN_FIELDS,
        });
        return toOwn(created);
      });
    } catch (error) {
      // Duas requisições da mesma pessoa passam pelas conferências ao mesmo tempo; quem decide é
      // o banco, pelos índices únicos (um pedido pendente por pessoa, uma linha por pessoa).
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
        const linked = await this.prisma.membership.findFirst({
          where: { user: { OR: [{ email }, { supabaseId: auth.supabaseId }] } },
          select: { id: true },
        });
        throw linked ? alreadyInTeam() : alreadyPending();
      }
      throw error;
    }
  }

  /** A pessoa cancela o próprio pedido pendente. */
  async cancel(auth: VerifiedToken, id: string): Promise<OwnJoinRequest> {
    const email = await requireVerifiedEmail(this.identity, auth);
    this.throttle.consume(JOIN_BUCKET.name, auth.supabaseId, JOIN_BUCKET.limit);
    if (!uuid.safeParse(id).success) throw requestNotFound();

    // O dono do pedido entra no filtro da gravação: o pedido de outra pessoa nunca é tocado.
    const owner = { OR: [{ email }, { supabaseId: auth.supabaseId }] };
    const [canceled] = await this.prisma.joinRequest.updateManyAndReturn({
      where: { id, status: 'pending', user: owner },
      data: { status: 'canceled', decidedAt: this.clock.now() },
      select: OWN_FIELDS,
    });
    if (canceled) return toOwn(canceled);

    const current = await this.prisma.joinRequest.findFirst({
      where: { id, user: owner },
      select: { status: true },
    });
    if (current?.status === 'approved') {
      throw new AppError(
        'STATE_CHANGED',
        'Este pedido já foi aprovado. A equipe já aparece para você.',
      );
    }
    throw requestNotFound();
  }

  /** Os pedidos pendentes da equipe, do mais antigo para o mais novo. */
  async list(teamId: string): Promise<JoinRequest[]> {
    const rows = await this.prisma.joinRequest.findMany({
      where: { teamId, status: 'pending' },
      orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
      select: ADMIN_FIELDS,
    });
    return rows.map(toAdmin);
  }

  /** O admin aprova e escolhe o papel: a pessoa vira membro da equipe. */
  async approve(actor: Actor, id: string, input: ApproveJoinRequestInput): Promise<JoinRequest> {
    if (!uuid.safeParse(id).success) throw requestNotFound();
    const { teamId } = actor;

    try {
      const approved = await this.prisma.$transaction(async (tx) => {
        await lockTeam(tx, teamId);
        await assertStillAdmin(tx, actor);

        const request = await tx.joinRequest.findFirst({
          where: { id, teamId },
          select: { status: true, userId: true, user: { select: { email: true } } },
        });
        if (!request) throw requestNotFound();
        if (request.status !== 'pending') throw alreadyDecided(request.status);

        // Quem já tem vínculo (entrou por outro caminho depois de pedir) não ganha outro. O
        // pedido não vale mais; a resposta é dada depois da transação, para o cancelamento valer.
        const linked = await tx.membership.findFirst({
          where: { userId: request.userId },
          select: { id: true },
        });
        if (linked) {
          await this.cancelPending(tx, id);
          return null;
        }

        // O pedido antes do vínculo (ver o comentário da classe). O estado muda só se ainda
        // estiver pendente: um pedido cancelado pela pessoa nesse meio-tempo para aqui.
        const [claimed] = await tx.joinRequest.updateManyAndReturn({
          where: { id, teamId, status: 'pending' },
          data: {
            status: 'approved',
            decidedById: actor.userId,
            role: input.role,
            decidedAt: this.clock.now(),
          },
          select: ADMIN_FIELDS,
        });
        if (!claimed) throw alreadyDecided('canceled');

        await tx.membership.create({
          data: { teamId, userId: request.userId, role: input.role },
        });
        // Um convite pendente do mesmo e-mail já está atendido.
        await tx.invite.updateMany({
          where: { teamId, email: request.user.email, status: 'pending' },
          data: { status: 'accepted' },
        });
        return toAdmin(claimed);
      });

      if (!approved) throw applicantJoinedElsewhere();
      return approved;
    } catch (error) {
      // O vínculo único por pessoa decidiu uma corrida contra um aceite de convite: a transação
      // foi desfeita e o pedido, que não vale mais, é cancelado.
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
        await this.cancelPending(this.prisma, id);
        throw applicantJoinedElsewhere();
      }
      throw error;
    }
  }

  /** O admin recusa o pedido. */
  async reject(actor: Actor, id: string): Promise<JoinRequest> {
    if (!uuid.safeParse(id).success) throw requestNotFound();
    const { teamId } = actor;

    return this.prisma.$transaction(async (tx) => {
      await lockTeam(tx, teamId);
      await assertStillAdmin(tx, actor);

      const [rejected] = await tx.joinRequest.updateManyAndReturn({
        where: { id, teamId, status: 'pending' },
        data: { status: 'rejected', decidedById: actor.userId, decidedAt: this.clock.now() },
        select: ADMIN_FIELDS,
      });
      if (rejected) return toAdmin(rejected);

      const current = await tx.joinRequest.findFirst({
        where: { id, teamId },
        select: { status: true },
      });
      if (current) throw alreadyDecided(current.status);
      throw requestNotFound();
    });
  }

  private cancelPending(db: Prisma.TransactionClient | PrismaService, id: string) {
    return db.joinRequest.updateMany({
      where: { id, status: 'pending' },
      data: { status: 'canceled', decidedAt: this.clock.now() },
    });
  }
}

function toOwn({ id, createdAt, team }: OwnRow): OwnJoinRequest {
  return { id, team: { name: team.name, slug: team.slug }, createdAt: createdAt.toISOString() };
}

function toAdmin({ id, createdAt, user }: AdminRow): JoinRequest {
  return {
    id,
    user: {
      name: sanitizeName(user.name) || NO_NAME,
      email: user.email,
      avatarUrl: user.avatarUrl,
    },
    createdAt: createdAt.toISOString(),
  };
}

function teamNotFound(): AppError {
  return new AppError('NOT_FOUND', 'Equipe não encontrada.');
}

function requestNotFound(): AppError {
  return new AppError('NOT_FOUND', 'Pedido não encontrado.');
}

function alreadyPending(): AppError {
  return new AppError(
    'CONFLICT',
    'Você já tem um pedido esperando resposta. Cancele-o para pedir a outra equipe.',
  );
}

/** A pessoa que pediu entrou em outra equipe antes da decisão: o pedido foi cancelado. */
function applicantJoinedElsewhere(): AppError {
  return new AppError(
    'STATE_CHANGED',
    'Esta pessoa já entrou em outra equipe. O pedido foi cancelado.',
  );
}

function alreadyDecided(status: string): AppError {
  const message =
    status === 'canceled'
      ? 'Este pedido não está mais esperando: a pessoa o cancelou ou entrou em outra equipe.'
      : 'Este pedido já foi decidido por outro admin.';
  return new AppError('STATE_CHANGED', message);
}
