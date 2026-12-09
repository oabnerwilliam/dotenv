import { aplicarResponsavel, type Change } from '@env/shared';
import { Inject, Injectable, Logger } from '@nestjs/common';
import { ProviderRegistry } from '../adapters/registry';
import { ProviderError } from '../adapters/types';
import { CLOCK, type Clock } from '../common/clock';
import { lockProject } from '../common/lock-project';
import { withTimeout } from '../common/with-timeout';
import { ENV, type Env } from '../config/env';
import { ConnectionsService } from '../connections/connections.service';
import { EventsService } from '../events/events.service';
import { PrismaService } from '../prisma/prisma.service';
import { platformText } from './ticket-text';
import { toTrackerTicket } from './tickets.service';

const MINUTE_MS = 60_000;
// Quanto a reserva de um projeto dura: se a instância cair no meio da consulta, outra assume depois.
const CLAIM_MS = 5 * MINUTE_MS;
// Prazo de toda a consulta de um projeto (até 50 ambientes ativos, três chaves por vez).
const READ_TIMEOUT_MS = 90_000;
// Quantos projetos uma rodada do agendador lê.
export const SYNC_BATCH = 10;
// Quantos tickets são lidos ao mesmo tempo num projeto.
const CONCURRENCY = 3;

type Reason = 'invalid_credential' | 'no_access' | 'rate_limited' | 'unavailable';

interface ProjectToRead {
  id: string;
  teamId: string;
  trackerConnectionId: string | null;
}

// O que a plataforma disse de cada chave: o título, o status e o responsável (já limpos) ou nulo se
// o ticket não existe mais. Chave que falhou não entra.
type Answers = Map<
  string,
  { title: string | null; status: string; assignee: string | null } | null
>;

// O Dev tem o mesmo limite da edição (`devName` em `@env/shared`).
const DEV_MAX = 80;

// Relê, de tempos em tempos, os tickets que seguem o gerenciador (origem `tracker`) nos ambientes
// ativos e atualiza título, status e o Dev (o responsável do ticket). Nunca mexe em ticket manual, uso, reserva ou bloqueio. O log
// traz só ids e o tipo do erro: a mensagem de uma plataforma poderia citar o token.
@Injectable()
export class TicketSyncService {
  private readonly logger = new Logger(TicketSyncService.name);

  /** Prazo da leitura de um projeto. Os testes o encurtam. */
  readTimeoutMs = READ_TIMEOUT_MS;

  constructor(
    private readonly prisma: PrismaService,
    private readonly connections: ConnectionsService,
    private readonly providers: ProviderRegistry,
    private readonly events: EventsService,
    @Inject(CLOCK) private readonly clock: Clock,
    @Inject(ENV) private readonly env: Env,
  ) {}

  /** Uma rodada do agendador: lê os projetos que já passaram do intervalo. Devolve quantos leu. */
  async readDue(): Promise<number> {
    const now = this.clock.now();
    const dueBefore = new Date(now.getTime() - this.env.TRACKER_SYNC_INTERVAL_SECONDS * 1000);
    const due = await this.prisma.project.findMany({
      where: {
        archivedAt: null,
        trackerConnection: { provider: { in: this.providers.readableTrackerProviderIds() } },
        environments: { some: LINKED },
        AND: [
          { OR: [{ ticketsTriedAt: null }, { ticketsTriedAt: { lt: dueBefore } }] },
          { OR: [{ ticketsClaimUntil: null }, { ticketsClaimUntil: { lt: now } }] },
        ],
      },
      orderBy: { ticketsTriedAt: { sort: 'asc', nulls: 'first' } },
      take: SYNC_BATCH,
      select: { id: true, teamId: true, trackerConnectionId: true },
    });
    let read = 0;
    for (const project of due) {
      if (await this.readOne(project)) read += 1;
    }
    return read;
  }

  // Reserva o projeto (uma instância por vez, garantido pelo banco, pela hora do banco) e o lê,
  // como a leitura de deploys faz com cada serviço. `false` se outra instância o reservou antes.
  private async readOne(project: ProjectToRead): Promise<boolean> {
    const now = this.clock.now();
    // Template do `$queryRaw`: os valores vão como parâmetros, nunca colados no SQL.
    const claimed = await this.prisma.$queryRaw<{ claim: Date }[]>`
      UPDATE "projects"
      SET "tickets_claim_until" = date_trunc('milliseconds', now() + make_interval(secs => ${CLAIM_MS / 1000}))
      WHERE "id" = ${project.id}::uuid
        AND ("tickets_claim_until" IS NULL OR "tickets_claim_until" < now())
      RETURNING "tickets_claim_until" AS "claim"`;
    if (claimed.length === 0) return false;
    const claim = claimed[0]!.claim;

    let error: Reason | null = null;
    try {
      error = await this.read(project, now);
    } catch (caught) {
      error = reasonOf(caught);
      this.logger.warn(
        `Falha ao consultar os tickets do projeto ${project.id}: ${(caught as Error).name}.`,
      );
    }
    // Sempre libera a reserva e registra a tentativa, se ela ainda é desta consulta.
    await this.prisma.project.updateMany({
      where: { id: project.id, ticketsClaimUntil: claim },
      data: { ticketsTriedAt: now, ticketsError: error, ticketsClaimUntil: null },
    });
    return true;
  }

  // Lê as chaves e grava o que mudou. Devolve o motivo da primeira falha (o que deu certo é
  // gravado mesmo assim) ou nulo.
  private async read(project: ProjectToRead, now: Date): Promise<Reason | null> {
    const { id: projectId, teamId, trackerConnectionId } = project;
    if (!trackerConnectionId) return null;
    const linked = await this.prisma.environment.findMany({
      where: { projectId, ...LINKED },
      select: { ticketKey: true },
    });
    const keys = [...new Set(linked.map((env) => env.ticketKey).filter((key) => key !== null))];
    if (keys.length === 0) return null;

    const { adapter, connection } = await this.connections.openTrackerProvider(
      teamId,
      trackerConnectionId,
    );
    const answers: Answers = new Map();
    let failure: Reason | null = null;
    const readAll = async () => {
      for (let from = 0; from < keys.length; from += CONCURRENCY) {
        const batch = keys.slice(from, from + CONCURRENCY);
        const results = await Promise.allSettled(
          batch.map((key) => adapter.getTicket(connection, key)),
        );
        results.forEach((result, index) => {
          const key = batch[index]!;
          if (result.status === 'rejected') {
            failure ??= reasonOf(result.reason);
            return;
          }
          const ticket = result.value ? toTrackerTicket(result.value) : null;
          answers.set(
            key,
            ticket
              ? {
                  title: ticket.title || null,
                  status: ticket.status,
                  assignee: result.value?.assignee
                    ? platformText(result.value.assignee, DEV_MAX) || null
                    : null,
                }
              : null,
          );
        });
      }
    };
    try {
      await withTimeout(readAll(), this.readTimeoutMs);
    } catch {
      // Prazo estourado: grava o que já chegou, e a próxima rodada tenta o resto.
      failure ??= 'unavailable';
    }
    // Uma cópia: respostas que chegarem depois do prazo não entram no meio da gravação.
    await this.save(projectId, teamId, new Map(answers), now);
    return failure;
  }

  private async save(projectId: string, teamId: string, answers: Answers, now: Date) {
    await this.prisma.$transaction(async (tx) => {
      // Com o projeto travado, nenhuma edição grava entre a leitura abaixo e a gravação: quem
      // trocou o ticket durante a consulta já está gravado e é respeitado.
      await lockProject(tx, teamId, projectId);
      const environments = await tx.environment.findMany({
        where: { projectId, ...LINKED },
        select: {
          id: true,
          ticketKey: true,
          ticketTitle: true,
          ticketStatus: true,
          devName: true,
          devOrigin: true,
          devDetected: true,
          version: true,
        },
      });
      for (const environment of environments) {
        const answer = environment.ticketKey ? answers.get(environment.ticketKey) : undefined;
        // Sem resposta (falhou) ou ticket que sumiu da plataforma: fica como está.
        if (!answer) continue;
        const changes: Change[] = [];
        if (answer.title !== environment.ticketTitle) {
          changes.push({ field: 'ticketTitle', from: environment.ticketTitle, to: answer.title });
        }
        if (answer.status !== environment.ticketStatus) {
          changes.push({ field: 'ticketStatus', from: environment.ticketStatus, to: answer.status });
        }
        // O Dev: o detectado acompanha o responsável; o visível só quando a regra manda.
        const dev = aplicarResponsavel(
          {
            name: environment.devName,
            origin: environment.devOrigin,
            detected: environment.devDetected,
          },
          answer.assignee,
        );
        changes.push(...dev.changes);
        const devDetectedChanged = dev.state.detected !== environment.devDetected;
        if (changes.length === 0 && !devDetectedChanged) continue;

        // A versão sobe: quem está editando com a anterior cai em conflito e recarrega, em vez
        // de apagar o dado novo.
        const { count } = await tx.environment.updateMany({
          where: { id: environment.id, version: environment.version },
          data: {
            ticketTitle: answer.title,
            ticketStatus: answer.status,
            devName: dev.state.name,
            devOrigin: dev.state.origin,
            devDetected: dev.state.detected,
            version: { increment: 1 },
          },
        });
        // A expiração de reservas grava sem a trava do projeto: se ela mudou o ambiente no meio,
        // nada foi gravado aqui, e não há o que registrar.
        // Só o detectado mudou: a tela o mostra, mas não houve edição a registrar.
        if (count === 0 || changes.length === 0) continue;
        await this.events.record(tx, {
          projectId,
          environmentId: environment.id,
          actorId: null,
          data: { type: 'edited', changes },
          occurredAt: now,
          origin: 'tracker',
        });
      }
    });
  }
}

// Ambientes ativos cujo ticket segue o gerenciador.
const LINKED = {
  archivedAt: null,
  ticketOrigin: 'tracker' as const,
  ticketKey: { not: null },
};

function reasonOf(error: unknown): Reason {
  if (!(error instanceof ProviderError) || error.reason === 'ok') return 'unavailable';
  return error.reason;
}
