import type { Me } from '@env/shared';
import { Inject, Injectable, Logger } from '@nestjs/common';
import { IdentityVerifier } from '../auth/identity-verifier';
import type { VerifiedToken } from '../auth/token-verifier';
import { lockTeam } from '../common/lock-team';
import { ENV, type Env } from '../config/env';
import { PrismaService } from '../prisma/prisma.service';
import { creationLimitReached, mayCreateTeams } from '../team/team-creation';
import { saveUser } from './save-user';

type MemberMe = Extract<Me, { state: 'member' }>;

const logger = new Logger('MeService');

@Injectable()
export class MeService {
  constructor(
    @Inject(ENV) private readonly env: Env,
    private readonly prisma: PrismaService,
    private readonly identity: IdentityVerifier,
  ) {}

  // Quem é a pessoa para o app. No primeiro acesso de quem foi convidado, o convite vira vínculo
  // (até a 01c da fase 4, que passa o aceite para a própria pessoa); quem é membro e teve a conta
  // recriada no Supabase é religado. Quem fica sem equipe escolhe entre entrar em uma e criar a sua.
  async getMe(auth: VerifiedToken): Promise<Me> {
    const member = await this.findMember(auth.supabaseId);
    if (member) return member;

    // Só para quem ainda não é membro: consulta o Supabase (ADR 0002). Sem e-mail verificado, a
    // pessoa não recebe nenhuma opção (nem criar equipe, nem entrar em uma).
    const email = await this.identity.verifiedEmail(auth.supabaseId);
    if (!email) return { state: 'email_unverified', email: auth.claimedEmail ?? '' };

    // E-mail de um membro: o único caminho é religar. Nos demais casos, vale o convite.
    // Sem filtro por equipe de propósito, como no convite: é o vínculo que diz qual é a equipe.
    const linked = await this.prisma.membership.findFirst({
      where: { user: { email } },
      select: { teamId: true, user: { select: { supabaseId: true } } },
    });
    if (linked) await this.relink(auth, email, linked.teamId, linked.user.supabaseId);
    else await this.acceptInvite(auth, email);
    // Consulta de novo mesmo sem ter gravado nada: outra requisição simultânea pode ter gravado.
    const joined = await this.findMember(auth.supabaseId);
    if (joined) return joined;

    return {
      state: 'no_team',
      email,
      // O e-mail já é de um membro, de outra conta que ainda existe: o `POST /team` recusaria.
      canCreateTeam: !linked && (await this.canCreateTeam(email, auth)),
    };
  }

  // Se a tela pode oferecer "Criar equipe": é a mesma conta que o `POST /team` aceitaria agora.
  // Quem manda de verdade é o `POST /team`; isto só evita abrir um formulário que daria erro.
  private async canCreateTeam(email: string, auth: VerifiedToken): Promise<boolean> {
    if (!mayCreateTeams(this.env, email)) return false;
    return !(await creationLimitReached(this.prisma, this.env, email, auth.supabaseId));
  }

  /** A resposta de quem é membro; `null` para os demais. */
  async findMember(supabaseId: string): Promise<MemberMe | null> {
    const membership = await this.prisma.membership.findFirst({
      where: { user: { supabaseId } },
      include: { user: true, team: true },
    });
    if (!membership) return null;

    const { user, team, role } = membership;
    const project = await this.prisma.project.findFirst({
      where: { teamId: team.id, archivedAt: null },
      orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
      select: { slug: true },
    });

    // Campo a campo: o que o banco guardar a mais não vai junto na resposta.
    return {
      state: 'member',
      user: { id: user.id, name: user.name, email: user.email, avatarUrl: user.avatarUrl },
      team: { id: team.id, name: team.name, slug: team.slug },
      role,
      defaultProjectSlug: project?.slug ?? null,
    };
  }

  // Conta recriada no Supabase (ADR 0004): o membro passa a entrar pela conta nova, com o mesmo
  // vínculo e papel. Não faz nada se a conta antiga ainda existir.
  private async relink(
    auth: VerifiedToken,
    email: string,
    teamId: string,
    oldSupabaseId: string,
  ): Promise<void> {
    // Fora da transação, para a equipe não ficar travada esperando a rede.
    if (await this.identity.accountExists(oldSupabaseId)) return;

    const relinked = await this.prisma.$transaction(async (tx) => {
      // Primeira instrução: a religação entra na mesma fila de quem remove.
      await lockTeam(tx, teamId);

      // Enquanto esperava, a pessoa pode ter sido removida ou outra conta pode ter sido religada:
      // só segue se o vínculo ainda for deste e-mail e da conta antiga que foi conferida.
      const unchanged = await tx.membership.findFirst({
        where: { teamId, user: { email, supabaseId: oldSupabaseId } },
        select: { id: true },
      });
      if (!unchanged) return false;

      await saveUser(tx, auth, email);
      // Um convite pendente do mesmo e-mail já está atendido; o papel do membro não muda.
      await tx.invite.updateMany({
        where: { teamId, email, status: 'pending' },
        data: { status: 'accepted' },
      });
      return true;
    });
    // Rastro da troca de conta, só depois de confirmada. Texto fixo: sem e-mail nem id.
    if (relinked) logger.warn('Conta de um membro religada pelo e-mail verificado.');
  }

  // Transforma o convite pendente mais antigo em vínculo. Não faz nada se não houver convite.
  private async acceptInvite(auth: VerifiedToken, email: string): Promise<void> {
    // Sem filtro por equipe de propósito: é o convite que diz a qual equipe a pessoa pertence.
    const invite = await this.prisma.invite.findFirst({
      where: { email, status: 'pending' },
      orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
    });
    if (!invite) return;

    await this.prisma.$transaction(async (tx) => {
      // Primeira instrução: o aceite entra na mesma fila de quem convida, cancela e remove.
      await lockTeam(tx, invite.teamId);

      // Quem já tem vínculo não ganha outro nem é alterado aqui: a conta de um membro só é trocada
      // por `relink`. Vale para o vínculo criado enquanto esta requisição esperava e para o convite
      // de outra equipe, que continua pendente.
      const existing = await tx.membership.findFirst({
        where: { user: { OR: [{ email }, { supabaseId: auth.supabaseId }] } },
        select: { id: true },
      });
      if (existing) return;

      // A mudança de estado vem antes de qualquer gravação e só acontece se o convite ainda
      // estiver pendente: um convite recém-cancelado para aqui.
      const claimed = await tx.invite.updateMany({
        where: { id: invite.id, teamId: invite.teamId, status: 'pending' },
        data: { status: 'accepted' },
      });
      if (claimed.count === 0) return;

      const user = await saveUser(tx, auth, email);
      await tx.membership.create({
        data: { teamId: invite.teamId, userId: user.id, role: invite.role },
      });
    });
  }
}
