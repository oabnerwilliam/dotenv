import {
  type InviteInput,
  type Member as MemberResponse,
  type Members,
  type PendingInvite,
  sanitizeName,
  type UpdateMemberInput,
} from '@env/shared';
import { Injectable } from '@nestjs/common';
import { z } from 'zod';
import { adminsOnly, notInTeam } from '../auth/access-errors';
import type { Member as Actor } from '../auth/request';
import { AppError } from '../common/app-error';
import { lockTeam } from '../common/lock-team';
import type { Prisma } from '../generated/prisma/client';
import { PrismaService } from '../prisma/prisma.service';

// Campo a campo: o que as tabelas guardarem a mais (`supabaseId`, foto) não vai na resposta.
const MEMBER_FIELDS = {
  id: true,
  userId: true,
  role: true,
  user: { select: { name: true, email: true } },
} satisfies Prisma.MembershipSelect;

const INVITE_FIELDS = {
  id: true,
  email: true,
  role: true,
  createdAt: true,
} satisfies Prisma.InviteSelect;

type MemberRow = Prisma.MembershipGetPayload<{ select: typeof MEMBER_FIELDS }>;
type InviteRow = Prisma.InviteGetPayload<{ select: typeof INVITE_FIELDS }>;

const ALREADY_MEMBER = 'Essa pessoa já faz parte da equipe.';
const ALREADY_INVITED = 'Já existe um convite pendente para este e-mail.';

const uuid = z.guid();

// Toda consulta daqui filtra pela equipe de quem chama: é a barreira entre as equipes.
@Injectable()
export class MembersService {
  constructor(private readonly prisma: PrismaService) {}

  /** Os membros por nome e os convites pendentes do mais antigo para o mais novo. */
  async list(teamId: string): Promise<Members> {
    const [memberships, invites] = await Promise.all([
      this.prisma.membership.findMany({ where: { teamId }, select: MEMBER_FIELDS }),
      this.prisma.invite.findMany({
        where: { teamId, status: 'pending' },
        orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
        select: INVITE_FIELDS,
      }),
    ]);

    // Ordenado aqui, pelo nome já limpo e no alfabeto do português.
    const members = memberships
      .map(toMember)
      .sort(
        (a, b) => a.name.localeCompare(b.name, 'pt-BR') || a.email.localeCompare(b.email, 'pt-BR'),
      );

    return { members, invites: invites.map(toInvite) };
  }

  async invite(actor: Actor, input: InviteInput): Promise<PendingInvite> {
    const { teamId } = actor;
    const { email, role } = input;

    return this.write(actor, async (tx) => {
      const member = await tx.membership.findFirst({
        where: { teamId, user: { email } },
        select: { id: true },
      });
      if (member) throw emailConflict(ALREADY_MEMBER);

      const pending = await tx.invite.findFirst({
        where: { teamId, email, status: 'pending' },
        select: { id: true },
      });
      if (pending) throw emailConflict(ALREADY_INVITED);

      const created = await tx.invite.create({
        data: { teamId, email, role, invitedById: actor.userId },
        select: INVITE_FIELDS,
      });
      return toInvite(created);
    });
  }

  async cancelInvite(actor: Actor, id: string): Promise<PendingInvite> {
    const { teamId } = actor;
    assertId(id, inviteNotFound);

    return this.write(actor, async (tx) => {
      // O estado entra no filtro da própria gravação: só um convite ainda pendente é cancelado.
      const [canceled] = await tx.invite.updateManyAndReturn({
        where: { id, teamId, status: 'pending' },
        data: { status: 'canceled' },
        select: INVITE_FIELDS,
      });
      if (canceled) return toInvite(canceled);

      const current = await tx.invite.findFirst({
        where: { id, teamId },
        select: { status: true },
      });
      if (current?.status === 'accepted') {
        throw new AppError(
          'STATE_CHANGED',
          'Este convite já foi aceito. A pessoa agora aparece entre os membros.',
        );
      }
      throw inviteNotFound();
    });
  }

  async updateRole(actor: Actor, id: string, input: UpdateMemberInput): Promise<MemberResponse> {
    const { teamId } = actor;
    assertId(id, memberNotFound);

    return this.write(actor, async (tx) => {
      const target = await findMember(tx, teamId, id);
      if (input.role !== 'admin') await assertNotLastAdmin(tx, teamId, target);

      await tx.membership.updateMany({ where: { id, teamId }, data: { role: input.role } });
      return toMember({ ...target, role: input.role });
    });
  }

  /** Remove o vínculo. A pessoa continua registrada e pode ser convidada de novo. */
  async remove(actor: Actor, id: string): Promise<MemberResponse> {
    const { teamId } = actor;
    assertId(id, memberNotFound);

    return this.write(actor, async (tx) => {
      const target = await findMember(tx, teamId, id);
      await assertNotLastAdmin(tx, teamId, target);

      await tx.membership.deleteMany({ where: { id, teamId } });
      // Um convite pendente para o mesmo e-mail traria a pessoa de volta no próximo `/me`.
      await tx.invite.updateMany({
        where: { teamId, email: target.user.email, status: 'pending' },
        data: { status: 'canceled' },
      });
      return toMember(target);
    });
  }

  // Toda escrita é uma transação com a equipe travada: as conferências e a gravação valem juntas,
  // e nenhuma outra escrita de membros ou convites da equipe acontece no meio.
  private write<T>(actor: Actor, work: (tx: Prisma.TransactionClient) => Promise<T>): Promise<T> {
    return this.prisma.$transaction(async (tx) => {
      await lockTeam(tx, actor.teamId);
      await assertStillAdmin(tx, actor);
      return work(tx);
    });
  }
}

// O `TeamGuard` conferiu antes da trava; enquanto esperava, quem age pode ter sido removido ou
// rebaixado.
async function assertStillAdmin(tx: Prisma.TransactionClient, actor: Actor): Promise<void> {
  const current = await tx.membership.findFirst({
    where: { userId: actor.userId, teamId: actor.teamId },
    select: { role: true },
  });
  if (!current) throw notInTeam();
  if (current.role !== 'admin') throw adminsOnly();
}

// O id vem da URL. O que não é um UUID nem chega ao banco (viraria erro 500).
function assertId(id: string, notFound: () => AppError): void {
  if (!uuid.safeParse(id).success) throw notFound();
}

async function findMember(
  tx: Prisma.TransactionClient,
  teamId: string,
  id: string,
): Promise<MemberRow> {
  const member = await tx.membership.findFirst({ where: { id, teamId }, select: MEMBER_FIELDS });
  if (!member) throw memberNotFound();
  return member;
}

/** Chamar antes de remover ou rebaixar `target`: a equipe nunca fica sem admin. */
async function assertNotLastAdmin(
  tx: Prisma.TransactionClient,
  teamId: string,
  target: MemberRow,
): Promise<void> {
  if (target.role !== 'admin') return;
  const admins = await tx.membership.count({ where: { teamId, role: 'admin' } });
  if (admins <= 1) {
    throw new AppError(
      'CONFLICT',
      'A equipe precisa de pelo menos um admin. Torne outra pessoa admin antes.',
    );
  }
}

function toMember({ id, userId, role, user }: MemberRow): MemberResponse {
  const name = sanitizeName(user.name) || 'Sem nome';
  return { id, userId, name, email: user.email, role };
}

function toInvite({ id, email, role, createdAt }: InviteRow): PendingInvite {
  return { id, email, role, createdAt: createdAt.toISOString() };
}

// O erro aparece junto do campo no formulário.
function emailConflict(message: string): AppError {
  return new AppError('CONFLICT', message, { email: message });
}

function memberNotFound(): AppError {
  return new AppError('NOT_FOUND', 'Membro não encontrado.');
}

function inviteNotFound(): AppError {
  return new AppError('NOT_FOUND', 'Convite não encontrado.');
}
