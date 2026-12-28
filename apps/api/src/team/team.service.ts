import type { CreateTeamInput, Me, UpdateTeamInput } from '@env/shared';
import { Inject, Injectable } from '@nestjs/common';
import { alreadyInTeam, notInTeam } from '../auth/access-errors';
import { assertStillAdmin } from '../auth/assert-still-admin';
import type { Member as Actor } from '../auth/request';
import { IdentityVerifier } from '../auth/identity-verifier';
import type { VerifiedToken } from '../auth/token-verifier';
import { AppError } from '../common/app-error';
import { CLOCK, type Clock } from '../common/clock';
import { lockTeam } from '../common/lock-team';
import { ENV, type Env } from '../config/env';
import { Prisma } from '../generated/prisma/client';
import { endMembership } from '../members/end-membership';
import { MeService } from '../me/me.service';
import { saveUser } from '../me/save-user';
import { PrismaService } from '../prisma/prisma.service';
import { creationLimitReached, mayCreateTeams } from './team-creation';

@Injectable()
export class TeamService {
  constructor(
    @Inject(ENV) private readonly env: Env,
    private readonly prisma: PrismaService,
    private readonly identity: IdentityVerifier,
    private readonly me: MeService,
    @Inject(CLOCK) private readonly clock: Clock,
  ) {}

  // Cria uma equipe para quem não tem nenhuma: a pessoa vira admin e a equipe ganha o primeiro
  // projeto. Vale para o dono do app e, com `OPEN_TEAMS` ligada, para qualquer pessoa com e-mail
  // verificado; em ambos, até o limite de equipes por conta.
  async create(auth: VerifiedToken, input: CreateTeamInput): Promise<Me> {
    // A autorização vem antes de tudo: quem não pode criar nem descobre se o endereço existe.
    const email = await this.identity.verifiedEmail(auth.supabaseId);
    if (!email || !mayCreateTeams(this.env, email)) {
      throw new AppError('FORBIDDEN', 'Esta conta não pode criar a equipe.');
    }

    try {
      // Tudo ou nada: pessoa, equipe, vínculo de admin e primeiro projeto.
      await this.prisma.$transaction(async (tx) => {
        // Sem filtro por equipe de propósito: a pergunta é se a pessoa tem vínculo em qualquer
        // uma. Uma pessoa participa de uma equipe só. A recusa vem antes de `saveUser`, que já
        // gravaria na linha dela.
        const linked = await tx.membership.findFirst({
          where: { user: { OR: [{ email }, { supabaseId: auth.supabaseId }] } },
          select: { id: true },
        });
        if (linked) throw alreadyInTeam();
        if (await creationLimitReached(tx, this.env, email, auth.supabaseId)) {
          throw limitReached(this.env.TEAM_CREATION_LIMIT);
        }
        await this.assertAddressFree(tx, input.slug);

        const user = await saveUser(tx, auth, email);
        // Quem cria a própria equipe não espera mais por outra. O pedido antes do vínculo, como
        // no aceite de convite e na aprovação (ordem igual nas três pontas, sem impasse).
        await tx.joinRequest.updateMany({
          where: { userId: user.id, status: 'pending' },
          data: { status: 'canceled', decidedAt: this.clock.now() },
        });
        await tx.team.create({
          data: {
            name: input.name,
            slug: input.slug,
            createdById: user.id,
            memberships: { create: { userId: user.id, role: 'admin' } },
            projects: { create: { name: input.project.name, slug: input.project.slug } },
          },
        });
      });
    } catch (error) {
      // As conferências acima são consultas separadas, e cada uma já vê o que outra requisição
      // acabou de gravar. Com duas ao mesmo tempo, a que perde pode ser recusada pelo limite ou
      // pelo endereço que a própria vencedora ocupou, ou passar por tudo e receber P2002 dos
      // índices únicos. A vencedora grava equipe e vínculo juntos: quem viu a equipe já vê o
      // vínculo aqui, e é essa a resposta. O resto segue como erro interno, registrado no log.
      const duplicate =
        error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002';
      if (duplicate || error instanceof AppError) {
        if (await this.isMember(email, auth.supabaseId)) throw alreadyInTeam();
        // Sem vínculo, o P2002 é de outra pessoa que ficou com o endereço.
        if (duplicate && (await this.addressTaken(input.slug))) throw addressTaken();
      }
      throw error;
    }

    const member = await this.me.findMember(auth.supabaseId);
    if (!member) throw new Error('Equipe criada sem o vínculo de quem a criou.');
    return member;
  }

  /** Um admin libera ou oculta a equipe na busca. Os pedidos que já esperam continuam valendo. */
  async update(actor: Actor, input: UpdateTeamInput): Promise<UpdateTeamInput> {
    return this.prisma.$transaction(async (tx) => {
      await lockTeam(tx, actor.teamId);
      await assertStillAdmin(tx, actor);
      const team = await tx.team.update({
        where: { id: actor.teamId },
        data: { discoverable: input.discoverable },
        select: { discoverable: true },
      });
      return { discoverable: team.discoverable };
    });
  }

  /**
   * A pessoa sai da equipe e volta ao estado "sem equipe". O último admin não sai enquanto houver
   * outros membros: quem fica não pode ficar sem ninguém para administrar. Quem é o único membro
   * pode sair, e a equipe fica vazia: oculta da busca, sem convites nem pedidos pendentes, com os
   * dados guardados e o endereço ocupado.
   */
  async leave(actor: Actor, auth: VerifiedToken): Promise<Me> {
    await this.prisma.$transaction(async (tx) => {
      await lockTeam(tx, actor.teamId);

      // Enquanto esperava a trava, a pessoa pode ter sido removida.
      const mine = await tx.membership.findFirst({
        where: { teamId: actor.teamId, userId: actor.userId },
        select: { role: true, user: { select: { email: true } } },
      });
      if (!mine) throw notInTeam();

      const others = await tx.membership.findMany({
        where: { teamId: actor.teamId, userId: { not: actor.userId } },
        select: { role: true },
      });
      if (mine.role === 'admin' && others.length > 0 && !others.some((o) => o.role === 'admin')) {
        // `STATE_CHANGED` (409): o estado da equipe impede; a tela fecha o botão e leva a Membros.
        throw new AppError(
          'STATE_CHANGED',
          'Você é o único admin da equipe. Torne outra pessoa admin antes de sair.',
        );
      }

      const now = this.clock.now();
      // Só o e-mail guardado em `users`: um convite pendente para outro e-mail da mesma pessoa (mudou
      // no Google) fica, mas nunca vira vínculo sozinho, e a pessoa o recusa ou ele é cancelado.
      await endMembership(tx, {
        teamId: actor.teamId,
        userId: actor.userId,
        emails: [mine.user.email],
        now,
      });

      if (others.length === 0) {
        await tx.team.update({ where: { id: actor.teamId }, data: { discoverable: false } });
        await tx.invite.updateMany({
          where: { teamId: actor.teamId, status: 'pending' },
          data: { status: 'canceled' },
        });
        await tx.joinRequest.updateMany({
          where: { teamId: actor.teamId, status: 'pending' },
          data: { status: 'canceled', decidedAt: now },
        });
      }
    });

    return this.me.getMe(auth);
  }

  // O endereço é único no mundo. A conferência dá o erro no campo; a corrida é decidida pelo banco.
  private async assertAddressFree(db: Prisma.TransactionClient, slug: string): Promise<void> {
    const taken = await db.team.findUnique({ where: { slug }, select: { id: true } });
    if (taken) throw addressTaken();
  }

  private async addressTaken(slug: string): Promise<boolean> {
    return (await this.prisma.team.findUnique({ where: { slug }, select: { id: true } })) !== null;
  }

  private async isMember(email: string, supabaseId: string): Promise<boolean> {
    const linked = await this.prisma.membership.findFirst({
      where: { user: { OR: [{ email }, { supabaseId }] } },
      select: { id: true },
    });
    return linked !== null;
  }
}

function addressTaken(): AppError {
  const message = 'Este endereço já está em uso.';
  return new AppError('CONFLICT', message, { slug: message });
}

function limitReached(limit: number): AppError {
  return new AppError('RATE_LIMITED', `Você já criou o máximo de equipes permitido (${limit}).`);
}
