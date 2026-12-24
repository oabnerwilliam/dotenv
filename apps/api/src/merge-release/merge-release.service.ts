import { mergeLibera, type PullRequestState } from '@env/shared';
import { Inject, Injectable, Logger } from '@nestjs/common';
import { ProviderRegistry } from '../adapters/registry';
import type { CodeProvider, ProviderConnection, PullRequestInfo } from '../adapters/types';
import { CLOCK, type Clock } from '../common/clock';
import { lockProject } from '../common/lock-project';
import { ENV, type Env } from '../config/env';
import { ConnectionsService } from '../connections/connections.service';
import { withDeadline } from '../deploy-reader/with-deadline';
import { heldEnvironmentIds } from '../environments/held-environments';
import { forgetFeatureBranches, releasedColumns } from '../environments/release-columns';
import { EventsService } from '../events/events.service';
import { PrismaService } from '../prisma/prisma.service';

const MINUTE_MS = 60_000;
// Quanto a reserva de um projeto dura: se a instância cair no meio da consulta, outra assume depois.
const CLAIM_MS = 5 * MINUTE_MS;
// Prazo de todas as consultas de PR de um projeto.
const READ_TIMEOUT_MS = 90_000;
// Quantos projetos uma rodada do agendador lê.
export const RELEASE_BATCH = 10;
// Quantos PRs são consultados ao mesmo tempo num projeto.
const CONCURRENCY = 3;

const EVENT_NOTE = 'Os PRs de todos os serviços foram mesclados na branch base.';

interface ProjectToRead {
  id: string;
  teamId: string;
  codeConnectionId: string | null;
}

// Liberação automática pelo PR mesclado (fase 2, história 12; spec §8). De tempos em tempos, nos
// projetos que ligaram a regra, olha o PR da branch de cada serviço dos ambientes "em uso" e libera
// o ambiente quando todos foram mesclados na base. Em dúvida (PR aberto, ausente, falha da
// plataforma, serviço sem repositório) não faz nada. Reservado e bloqueado ficam como estão. O log
// traz só ids e o tipo do erro: a mensagem de uma plataforma poderia citar o token.
@Injectable()
export class MergeReleaseService {
  private readonly logger = new Logger(MergeReleaseService.name);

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
    const dueBefore = new Date(now.getTime() - this.env.RELEASE_CHECK_INTERVAL_SECONDS * 1000);
    const due = await this.prisma.project.findMany({
      where: {
        archivedAt: null,
        releaseOnMerge: true,
        codeConnection: { provider: { in: this.providers.readableCodeProviderIds() } },
        environments: { some: { archivedAt: null, usage: 'in_use' } },
        AND: [
          { OR: [{ releaseTriedAt: null }, { releaseTriedAt: { lt: dueBefore } }] },
          { OR: [{ releaseClaimUntil: null }, { releaseClaimUntil: { lt: now } }] },
        ],
      },
      orderBy: { releaseTriedAt: { sort: 'asc', nulls: 'first' } },
      take: RELEASE_BATCH,
      select: { id: true, teamId: true, codeConnectionId: true },
    });
    let read = 0;
    for (const project of due) {
      if (await this.readOne(project)) read += 1;
    }
    return read;
  }

  // Reserva o projeto (uma instância por vez, garantido pelo banco, pela hora do banco) e o lê,
  // como a consulta de tickets faz. `false` se outra instância o reservou antes.
  private async readOne(project: ProjectToRead): Promise<boolean> {
    const now = this.clock.now();
    // Template do `$queryRaw`: os valores vão como parâmetros, nunca colados no SQL.
    const claimed = await this.prisma.$queryRaw<{ claim: Date }[]>`
      UPDATE "projects"
      SET "release_claim_until" = date_trunc('milliseconds', now() + make_interval(secs => ${CLAIM_MS / 1000}))
      WHERE "id" = ${project.id}::uuid
        AND ("release_claim_until" IS NULL OR "release_claim_until" < now())
      RETURNING "release_claim_until" AS "claim"`;
    if (claimed.length === 0) return false;
    const claim = claimed[0]!.claim;

    try {
      await this.check(project, now);
    } catch (caught) {
      this.logger.warn(
        `Falha ao conferir os PRs do projeto ${project.id}: ${(caught as Error).name}.`,
      );
    }
    // Sempre libera a reserva e registra a tentativa, se ela ainda é desta consulta.
    await this.prisma.project.updateMany({
      where: { id: project.id, releaseClaimUntil: claim },
      data: { releaseTriedAt: now, releaseClaimUntil: null },
    });
    return true;
  }

  private async check(project: ProjectToRead, now: Date): Promise<void> {
    const { id: projectId, teamId, codeConnectionId } = project;
    if (!codeConnectionId) return;

    const [environments, services] = await Promise.all([
      this.prisma.environment.findMany({
        where: { projectId, archivedAt: null, usage: 'in_use' },
        select: {
          id: true,
          version: true,
          usageSince: true,
          services: { select: { serviceId: true, branch: true } },
        },
      }),
      this.prisma.service.findMany({
        where: { projectId },
        select: { id: true, repositoryExternalId: true, baseBranch: true },
      }),
    ]);
    const held = await heldEnvironmentIds(
      this.prisma,
      environments.map((environment) => environment.id),
      now,
    );
    const serviceById = new Map(services.map((service) => [service.id, service]));

    // Para cada ambiente livre de reserva e bloqueio: o que conferir (serviços fora da base) ou
    // nada, se algum serviço dele não pode ser conferido.
    const plans = environments.flatMap((environment) => {
      if (held.has(environment.id)) return [];
      const targets: { repository: string; branch: string; base: string }[] = [];
      for (const { serviceId, branch } of environment.services) {
        const service = serviceById.get(serviceId);
        if (!service || !branch || branch === service.baseBranch) continue;
        // Branch fora da base num serviço sem repositório: não há como saber, é dúvida.
        if (!service.repositoryExternalId) return [];
        targets.push({
          repository: service.repositoryExternalId,
          branch,
          base: service.baseBranch,
        });
      }
      return targets.length === 0 ? [] : [{ environment, targets }];
    });
    if (plans.length === 0) return;

    const { adapter, connection } = await this.connections.openCodeProvider(
      teamId,
      codeConnectionId,
    );
    const answers = await this.lookUp(
      adapter,
      connection,
      plans.flatMap((plan) => plan.targets),
    );

    for (const { environment, targets } of plans) {
      const services = targets.map((target) => ({
        baseBranches: [target.base],
        pr: answers.get(keyOf(target)) ?? null,
      }));
      // Uma consulta que falhou (`undefined`) é dúvida, não "sem PR": nunca libera.
      if (targets.some((target) => !answers.has(keyOf(target)))) continue;
      if (!mergeLibera(services, environment.usageSince.toISOString())) continue;
      await this.release(teamId, projectId, environment.id, environment.version, now);
    }
  }

  // Consulta cada par repositório e branch uma vez, poucos por vez e dentro do prazo. O que falhar
  // ou não chegar a tempo fica fora das respostas.
  private async lookUp(
    adapter: CodeProvider,
    connection: ProviderConnection,
    targets: { repository: string; branch: string }[],
  ): Promise<Map<string, PullRequestState | null>> {
    const unique = [...new Map(targets.map((target) => [keyOf(target), target])).entries()];
    const answers = new Map<string, PullRequestState | null>();
    try {
      await withDeadline(async (signal) => {
        for (let from = 0; from < unique.length; from += CONCURRENCY) {
          await Promise.all(
            unique.slice(from, from + CONCURRENCY).map(async ([key, target]) => {
              try {
                const pr = await adapter.getPullRequest(
                  connection,
                  target.repository,
                  target.branch,
                  signal,
                );
                // Só o que a regra usa; o endereço do PR não precisa passar daqui.
                answers.set(key, pr ? stateOf(pr) : null);
              } catch (caught) {
                this.logger.warn(`Falha ao consultar um PR: ${(caught as Error).name}.`);
              }
            }),
          );
        }
      }, this.readTimeoutMs);
    } catch {
      // Prazo estourado: o que já chegou vale, o resto fica na dúvida até a próxima rodada.
    }
    // Uma cópia: respostas que chegarem depois do prazo não entram na decisão.
    return new Map(answers);
  }

  // Faz o mesmo que "Liberar" (`releasedColumns`), com o projeto travado e a versão que foi avaliada:
  // se o ambiente mudou desde então (editado, reservado, bloqueado, já liberado), não faz nada, e a
  // próxima rodada decide de novo.
  private async release(
    teamId: string,
    projectId: string,
    environmentId: string,
    version: number,
    now: Date,
  ): Promise<void> {
    await this.prisma.$transaction(async (tx) => {
      await lockProject(tx, teamId, projectId);
      if ((await heldEnvironmentIds(tx, [environmentId], now)).has(environmentId)) return;
      const { count } = await tx.environment.updateMany({
        where: { id: environmentId, projectId, archivedAt: null, usage: 'in_use', version },
        data: releasedColumns(now),
      });
      if (count === 0) return;
      await forgetFeatureBranches(tx, environmentId);
      await this.events.record(tx, {
        projectId,
        environmentId,
        actorId: null,
        data: { type: 'released', kind: 'usage', note: EVENT_NOTE },
        origin: 'code',
        occurredAt: now,
      });
    });
  }
}

const keyOf = (target: { repository: string; branch: string }) =>
  `${target.repository}\u0000${target.branch}`;

const stateOf = ({ state, baseBranch, mergedAt }: PullRequestInfo): PullRequestState => ({
  state,
  baseBranch,
  mergedAt,
});
