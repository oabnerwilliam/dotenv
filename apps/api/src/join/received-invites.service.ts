import { type Me, type ReceivedInvite, sanitizeName, NO_NAME } from '@env/shared';
import { Injectable } from '@nestjs/common';
import { z } from 'zod';
import { alreadyInTeam } from '../auth/access-errors';
import { IdentityVerifier } from '../auth/identity-verifier';
import type { VerifiedToken } from '../auth/token-verifier';
import { AccountThrottle } from '../common/account-throttle';
import { AppError } from '../common/app-error';
import { CLOCK, type Clock } from '../common/clock';
import { lockTeam } from '../common/lock-team';
import { Prisma } from '../generated/prisma/client';
import { MeService } from '../me/me.service';
import { saveUser } from '../me/save-user';
import { PrismaService } from '../prisma/prisma.service';
import { assertNoTeam, requireVerifiedEmail } from './applicant';
import { JOIN_BUCKET } from './limits';
import { Inject } from '@nestjs/common';

const INVITE_FIELDS = {
  id: true,
  role: true,
  createdAt: true,
  team: { select: { name: true, slug: true } },
  invitedBy: { select: { name: true, email: true } },
} satisfies Prisma.InviteSelect;

type InviteRow = Prisma.InviteGetPayload<{ select: typeof INVITE_FIELDS }>;

const uuid = z.guid();

// Os convites que a pessoa recebeu, pelo e-mail verificado da conta dela. Aceitar é uma escolha
// dela: o convite nunca vira vínculo sozinho (ADR 0013).
@Injectable()
export class ReceivedInvitesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly identity: IdentityVerifier,
    private readonly throttle: AccountThrottle,
    private readonly me: MeService,
    @Inject(CLOCK) private readonly clock: Clock,
  ) {}

  /** Os convites pendentes do e-mail, do mais antigo para o mais novo. */
  async list(auth: VerifiedToken): Promise<ReceivedInvite[]> {
    const email = await requireVerifiedEmail(this.identity, auth);
    this.throttle.consume(JOIN_BUCKET.name, auth.supabaseId, JOIN_BUCKET.limit);
    await assertNoTeam(this.prisma, email, auth.supabaseId);

    const invites = await this.prisma.invite.findMany({
      where: { email, status: 'pending' },
      orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
      select: INVITE_FIELDS,
    });
    return invites.map(toReceived);
  }

  /** Aceita: a pessoa entra na equipe com o papel do convite. Responde o `/me` de membro. */
  async accept(auth: VerifiedToken, id: string): Promise<Me> {
    const email = await requireVerifiedEmail(this.identity, auth);
    this.throttle.consume(JOIN_BUCKET.name, auth.supabaseId, JOIN_BUCKET.limit);
    // O id vem da URL: o que não é um UUID nem chega ao banco (viraria erro 500).
    if (!uuid.safeParse(id).success) throw inviteNotFound();

    // Só o filtro por e-mail diz que o convite é desta pessoa; o de outro e-mail é 404.
    const found = await this.prisma.invite.findFirst({
      where: { id, email, status: 'pending' },
      select: { teamId: true },
    });
    if (!found) throw inviteNotFound();

    try {
      await this.prisma.$transaction(async (tx) => {
        // Primeira instrução: o aceite entra na mesma fila de quem convida, cancela e remove.
        await lockTeam(tx, found.teamId);
        await assertNoTeam(tx, email, auth.supabaseId);

        // O estado muda antes de qualquer outra gravação e só se o convite ainda estiver
        // pendente: um convite recém-cancelado ou aceito por outra requisição para aqui.
        const [claimed] = await tx.invite.updateManyAndReturn({
          where: { id, teamId: found.teamId, email, status: 'pending' },
          data: { status: 'accepted' },
          select: { role: true },
        });
        if (!claimed) throw inviteNotFound();

        const user = await saveUser(tx, auth, email);
        // Os pedidos antes do vínculo, como na aprovação: as duas pontas pegam as linhas na
        // mesma ordem e um aceite e uma aprovação simultâneos não se travam um ao outro.
        await tx.joinRequest.updateMany({
          where: { userId: user.id, status: 'pending' },
          data: { status: 'canceled', decidedAt: this.clock.now() },
        });
        await tx.membership.create({
          data: { teamId: found.teamId, userId: user.id, role: claimed.role },
        });
      });
    } catch (error) {
      // Quem decide uma corrida é o banco: o vínculo único por pessoa. A que perde recebe P2002
      // com a transação desfeita (o convite dela continua pendente).
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
        throw alreadyInTeam();
      }
      throw error;
    }

    const member = await this.me.findMember(auth.supabaseId);
    if (!member) throw new Error('Convite aceito sem o vínculo da pessoa.');
    return member;
  }

  /** Recusa: o convite deixa de valer, sem criar a pessoa nem o vínculo. */
  async decline(auth: VerifiedToken, id: string): Promise<ReceivedInvite> {
    const email = await requireVerifiedEmail(this.identity, auth);
    this.throttle.consume(JOIN_BUCKET.name, auth.supabaseId, JOIN_BUCKET.limit);
    if (!uuid.safeParse(id).success) throw inviteNotFound();

    const [declined] = await this.prisma.invite.updateManyAndReturn({
      where: { id, email, status: 'pending' },
      data: { status: 'declined' },
      select: INVITE_FIELDS,
    });
    if (!declined) throw inviteNotFound();
    return toReceived(declined);
  }
}

function toReceived({ id, role, createdAt, team, invitedBy }: InviteRow): ReceivedInvite {
  return {
    id,
    team: { name: team.name, slug: team.slug },
    invitedBy: { name: sanitizeName(invitedBy.name) || NO_NAME, email: invitedBy.email },
    role,
    createdAt: createdAt.toISOString(),
  };
}

function inviteNotFound(): AppError {
  return new AppError('NOT_FOUND', 'Convite não encontrado.');
}
