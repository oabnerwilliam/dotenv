import {
  aplicarObservacao,
  type Change,
  createTicketExtractor,
  deployMarcaEmUso,
  deployPreencheTicket,
  type DeployState,
  ticketParaPreencher,
  ticketsDasBranches,
} from '@env/shared';
import { Injectable } from '@nestjs/common';
import { ProviderRegistry } from '../adapters/registry';
import { deployStateColumns, toDeployState, visibleChanged } from '../environments/deploy-state';
import { ExpirationService } from '../environments/expiration.service';
import { heldEnvironmentIds } from '../environments/held-environments';
import { EventsService } from '../events/events.service';
import type { Prisma } from '../generated/prisma/client';

/** O que a aplicação precisa de uma observação gravada (`select` do `createManyAndReturn`). */
export const OBSERVATION_FIELDS = {
  id: true,
  environmentId: true,
  serviceId: true,
  branch: true,
  commit: true,
  deployedAt: true,
  source: true,
} as const satisfies Prisma.DeployObservationSelect;

/** Uma observação recém-gravada, como as duas entradas a devolvem. */
export interface SavedObservation {
  id: string;
  environmentId: string | null;
  serviceId: string | null;
  branch: string;
  commit: string | null;
  deployedAt: Date;
  source: 'manual' | 'code' | 'tracker' | 'pipeline';
}

/** O deploy de um ambiente que pode marcá-lo "em uso", com a base do serviço em que aconteceu. */
interface EffectiveDeploy {
  observation: SavedObservation & { environmentId: string; source: 'pipeline' | 'code' };
  baseBranch: string;
}

// Aplica as observações de deploy aos serviços dos ambientes (fase 2, história 10). Chamar na
// transação que gravou as observações, com o projeto travado (`lockProject`): as duas entradas e a
// edição manual passam uma de cada vez, e o que se leu aqui continua valendo na gravação.
//
// Só aplica a observação ligada a um ambiente ativo e a um serviço do projeto. A regra (o que é
// mais novo, o que é manual) é a de `aplicarObservacao`. Quando o visível muda, a `version` do
// ambiente cresce (quem estava editando recebe o aviso de conflito) e cada observação que mudou
// branch ou data vira um evento sem autor, com a origem da fonte.
//
// Status automático (história 12 e chore 12): um deploy novo de branch **fora da base** do serviço
// (o último de cada serviço na rodada), num ambiente **livre**, o passa a "em uso", com a origem da
// fonte; deploy na base, ou em ambiente reservado, bloqueado ou já em uso, só atualiza branches e
// datas (regra em `deployMarcaEmUso`). A mudança de uso entra no evento do deploy, e a `version`
// sobe uma vez.
//
// Depois, o ambiente sem ticket cujo visível mudou (branch ou data: um redeploy da mesma branch só
// muda a data) recebe o ticket das branches, se elas apontam para um só (história 19, regra em
// `ticketParaPreencher`). A mudança entra no evento do último deploy que mudou o visível dele.
// Ambiente reservado, mesmo com bloqueio por cima, não recebe ticket pela branch (história 25), nem
// o ambiente livre: ninguém o está usando (história 26, `deployPreencheTicket`).
//
// O admin pode desligar o status automático e o ticket pela branch (história 26). As opções são lidas
// uma vez, com o projeto travado: salvar as regras no meio de uma rodada vale para a próxima.
@Injectable()
export class ObservationApplier {
  constructor(
    private readonly events: EventsService,
    private readonly providers: ProviderRegistry,
    private readonly expiration: ExpirationService,
  ) {}

  /**
   * Devolve os ambientes que ganharam um ticket ligado ao gerenciador: quem chama busca o título e
   * o status deles depois do commit (`TicketSyncService.readFilled`).
   */
  async apply(
    tx: Prisma.TransactionClient,
    projectId: string,
    observations: SavedObservation[],
    now: Date,
  ): Promise<string[]> {
    const usable = observations
      .filter(
        (
          observation,
        ): observation is SavedObservation & {
          environmentId: string;
          serviceId: string;
          source: 'pipeline' | 'code';
        } =>
          !!observation.environmentId &&
          !!observation.serviceId &&
          (observation.source === 'pipeline' || observation.source === 'code'),
      )
      // Na ordem em que aconteceram: a mais nova fica por último e vence.
      .sort((a, b) => a.deployedAt.getTime() - b.deployedAt.getTime());
    if (usable.length === 0) return [];

    const environmentIds = [...new Set(usable.map((observation) => observation.environmentId))];
    const serviceIds = [...new Set(usable.map((observation) => observation.serviceId))];
    const [project, environments, services, rows] = await Promise.all([
      tx.project.findUniqueOrThrow({
        where: { id: projectId },
        select: {
          autoMarkInUse: true,
          autoFillTicket: true,
          ticketRegex: true,
          trackerConnection: { select: { provider: true } },
        },
      }),
      tx.environment.findMany({
        where: { id: { in: environmentIds }, projectId, archivedAt: null },
        select: { id: true },
      }),
      tx.service.findMany({
        where: { id: { in: serviceIds }, projectId },
        select: { id: true, name: true, baseBranch: true },
      }),
      tx.environmentService.findMany({
        where: { environmentId: { in: environmentIds }, serviceId: { in: serviceIds } },
      }),
    ]);
    const active = new Set(environments.map((environment) => environment.id));
    const serviceOf = new Map(services.map((service) => [service.id, service]));
    const pairKey = (environmentId: string, serviceId: string) => `${environmentId}:${serviceId}`;
    const original = new Map(
      rows.map((row) => [pairKey(row.environmentId, row.serviceId), toDeployState(row)]),
    );
    const current = new Map(original);

    // Os eventos ficam para o fim: o do ticket entra no último evento do ambiente.
    const pending: { observation: (typeof usable)[number]; changes: Change[] }[] = [];
    // O último deploy de cada serviço que de fato valeu (mudou o visível ou o detectado). Um deploy
    // da base depois de um de feature, no mesmo serviço, tira o serviço da feature: o ambiente
    // voltou ao neutro e a rodada não o marca.
    const latest = new Map<string, { observation: (typeof usable)[number]; baseBranch: string }>();
    // A última branch fora da base que um deploy colocou em cada serviço, para a liberação pelo PR
    // (ADR 0017). Fica mesmo que um deploy da base venha depois, na mesma rodada.
    const features = new Map<string, string>();
    for (const observation of usable) {
      const { environmentId, serviceId } = observation;
      const service = serviceOf.get(serviceId);
      if (!active.has(environmentId) || !service) continue;
      const key = pairKey(environmentId, serviceId);
      const { state, changes } = aplicarObservacao(
        toDeployStateOf(current.get(key)),
        {
          branch: observation.branch,
          deployedAt: observation.deployedAt.toISOString(),
          commit: observation.commit,
          source: observation.source,
        },
        service.name,
      );
      // Só a troca da fonte do detectado (o aviso do mesmo deploy que a leitura já contou) não é um
      // deploy que valeu: não pode marcar o ambiente "em uso" nem reabrir um que ficou livre.
      if (state !== current.get(key) && !onlySourceSwapped(current.get(key), state)) {
        latest.set(key, { observation, baseBranch: service.baseBranch });
        if (observation.branch !== service.baseBranch) features.set(key, observation.branch);
      }
      current.set(key, state);
      if (changes.length > 0) pending.push({ observation, changes });
    }

    // De cada ambiente, o mais novo desses últimos deploys que é de branch fora da base: só ele pode
    // marcar o ambiente "em uso", e a origem e a data gravadas são as dele.
    const effective = new Map<string, EffectiveDeploy>();
    for (const { observation, baseBranch } of latest.values()) {
      if (observation.branch === baseBranch) continue;
      const known = effective.get(observation.environmentId);
      if (!known || observation.deployedAt >= known.observation.deployedAt) {
        effective.set(observation.environmentId, { observation, baseBranch });
      }
    }

    // A reserva que já venceu é encerrada antes de marcar o uso: senão o deploy marcaria "em uso"
    // e a leitura seguinte apagaria ticket, Dev, QA e o uso. E antes de gravar os serviços: cada um
    // guarda só o último deploy, e um de depois do prazo apagaria o que foi feito durante a reserva
    // (história 25). Os da rodada anteriores ao prazo vão junto, em `usable`.
    await this.expiration.expireDueIn(tx, { projectId }, usable);

    const bumped = new Set<string>();
    for (const [key, state] of current) {
      const before = toDeployStateOf(original.get(key));
      if (state === original.get(key)) continue;
      const [environmentId, serviceId] = key.split(':') as [string, string];
      const feature = features.get(key);
      const columns = {
        ...deployStateColumns(state),
        ...(feature ? { featureBranch: feature } : {}),
      };
      await tx.environmentService.upsert({
        where: { environmentId_serviceId: { environmentId, serviceId } },
        create: { environmentId, serviceId, ...columns },
        update: columns,
      });
      if (visibleChanged(before, state)) bumped.add(environmentId);
    }
    if (bumped.size > 0) {
      await tx.environment.updateMany({
        where: { id: { in: [...bumped] }, projectId },
        data: { version: { increment: 1 } },
      });
    }

    if (project.autoMarkInUse) {
      await this.markInUse(tx, projectId, effective, pending, bumped, now);
    }
    await this.forgetOnFree(tx, projectId, latest, now);
    const filled = project.autoFillTicket
      ? await this.fillTickets(tx, projectId, project, pending, bumped, now)
      : [];

    for (const { observation, changes } of pending) {
      await this.events.record(tx, {
        projectId,
        environmentId: observation.environmentId,
        actorId: null,
        data: { type: 'edited', changes },
        origin: observation.source,
        occurredAt: now,
        // A mesma observação nunca vira dois eventos.
        dedupeKey: `observation:${observation.id}`,
      });
    }
    return filled;
  }

  // A base deployada num ambiente que continua livre é o ambiente no neutro: a branch lembrada
  // daquele serviço é de um uso que já acabou (ADR 0017). Reservado e bloqueado a mantêm.
  private async forgetOnFree(
    tx: Prisma.TransactionClient,
    projectId: string,
    latest: ReadonlyMap<
      string,
      {
        observation: { environmentId: string; serviceId: string; branch: string };
        baseBranch: string;
      }
    >,
    now: Date,
  ): Promise<void> {
    const onBase = [...latest.values()]
      .filter(({ observation, baseBranch }) => observation.branch === baseBranch)
      .map(({ observation }) => observation);
    if (onBase.length === 0) return;
    const environmentIds = [...new Set(onBase.map((observation) => observation.environmentId))];
    const [free, held] = await Promise.all([
      tx.environment.findMany({
        where: { id: { in: environmentIds }, projectId, usage: 'free' },
        select: { id: true },
      }),
      heldEnvironmentIds(tx, environmentIds, now),
    ]);
    const neutral = new Set(free.map(({ id }) => id).filter((id) => !held.has(id)));
    const pairs = onBase
      .filter((observation) => neutral.has(observation.environmentId))
      .map(({ environmentId, serviceId }) => ({ environmentId, serviceId }));
    if (pairs.length === 0) return;
    await tx.environmentService.updateMany({
      where: { OR: pairs },
      data: { featureBranch: null },
    });
  }

  // Status automático (história 12). Só olha os ambientes onde um deploy valeu agora e que estão
  // livres de verdade: o status exibido leva em conta reserva e bloqueio abertos.
  private async markInUse(
    tx: Prisma.TransactionClient,
    projectId: string,
    effective: ReadonlyMap<string, EffectiveDeploy>,
    pending: { observation: SavedObservation & { environmentId: string }; changes: Change[] }[],
    bumped: Set<string>,
    now: Date,
  ): Promise<void> {
    if (effective.size === 0) return;
    const environmentIds = [...effective.keys()];
    const [environments, held] = await Promise.all([
      tx.environment.findMany({
        where: { id: { in: environmentIds }, projectId, archivedAt: null, usage: 'free' },
        select: { id: true, usage: true, usageSince: true },
      }),
      heldEnvironmentIds(tx, environmentIds, now),
    ]);
    for (const environment of environments) {
      const { observation, baseBranch } = effective.get(environment.id)!;
      // Reservado ou bloqueado (o que vence entre os dois não importa aqui): não é "livre".
      const status = held.has(environment.id) ? 'reservado' : 'livre';
      const deployedAt = observation.deployedAt.toISOString();
      if (
        !deployMarcaEmUso(
          { usage: environment.usage, status, usageSince: environment.usageSince.toISOString() },
          {
            deployedAt,
            branch: observation.branch,
            baseBranches: [baseBranch],
          },
        )
      ) {
        continue;
      }
      // A condição repete "livre": a gravação nunca passa por cima de uma edição que chegou antes.
      const { count } = await tx.environment.updateMany({
        where: { id: environment.id, projectId, usage: 'free' },
        data: {
          usage: 'in_use',
          usageSince: observation.deployedAt,
          usageOrigin: observation.source,
          ...(bumped.has(environment.id) ? {} : { version: { increment: 1 } }),
        },
      });
      if (count === 0) continue;
      bumped.add(environment.id);
      const change: Change = { field: 'usage', from: 'free', to: 'in_use' };
      const entry = pending.find((item) => item.observation.id === observation.id);
      if (entry) entry.changes.push(change);
      // Só o detectado mudou (branch digitada à mão): o uso ganha o evento sozinho.
      else pending.push({ observation, changes: [change] });
    }
  }

  // Ticket pela branch deployada (história 19): só nos ambientes cujo visível (branch ou data)
  // mudou agora, e só se estiverem sem ticket. Um deploy que só mudou o detectado (serviço manual)
  // não conta: nada visível mudou. As branches já gravadas acima são lidas de novo, na transação.
  // Com uma conexão de tarefas que a API sabe ler, o ticket segue o gerenciador (`tracker`): os ids
  // desses ambientes voltam, para a busca imediata do título e do status, e a consulta periódica
  // (história 11) fica pedida como rede de segurança.
  private async fillTickets(
    tx: Prisma.TransactionClient,
    projectId: string,
    project: { ticketRegex: string; trackerConnection: { provider: string } | null },
    pending: { observation: SavedObservation & { environmentId: string }; changes: Change[] }[],
    bumped: ReadonlySet<string>,
    now: Date,
  ): Promise<string[]> {
    // Candidatos: os eventos que mudaram o visível. A mudança de uso (`usage`) sozinha não conta.
    const changedVisible = pending.filter((entry) =>
      entry.changes.some((change) => change.field === 'branch' || change.field === 'deployedAt'),
    );
    if (changedVisible.length === 0) return [];

    const environmentIds = [
      ...new Set(changedVisible.map((entry) => entry.observation.environmentId)),
    ];
    const [environments, held, services, rows] = await Promise.all([
      // Quem reservou diz o ticket: um deploy não o preenche por ele. As reservas vencidas já
      // foram encerradas acima.
      tx.environment.findMany({
        where: {
          id: { in: environmentIds },
          projectId,
          archivedAt: null,
          reservations: { none: { endedAt: null } },
        },
        select: { id: true, usage: true, ticketKey: true, ticketTitle: true, ticketStatus: true },
      }),
      // Lido depois de `markInUse`. Sem reserva aberta (acima), só um bloqueio segura o ambiente.
      heldEnvironmentIds(tx, environmentIds, now),
      tx.service.findMany({
        where: { projectId },
        select: { id: true, name: true, baseBranch: true, order: true },
        orderBy: [{ order: 'asc' }, { name: 'asc' }],
      }),
      tx.environmentService.findMany({
        where: { environmentId: { in: environmentIds } },
        select: { environmentId: true, serviceId: true, branch: true },
      }),
    ]);

    // O último evento que mudou o visível de cada ambiente: o ticket entra nele. Só a data de um
    // deploy da base do serviço (o CD que refaz a base) não pede ticket: com o ambiente liberado,
    // ele traria de volta o ticket da feature que ficou em outro serviço sem o ambiente voltar a
    // "em uso". Branch que mudou conta sempre (história 19).
    const baseOf = new Map(services.map((service) => [service.id, service.baseBranch]));
    const lastVisibleEvent = new Map<string, (typeof pending)[number]>();
    for (const entry of changedVisible) {
      const { observation, changes } = entry;
      const onlyBaseDate =
        !changes.some((change) => change.field === 'branch') &&
        !!observation.serviceId &&
        observation.branch === baseOf.get(observation.serviceId);
      if (!onlyBaseDate) lastVisibleEvent.set(observation.environmentId, entry);
    }
    if (lastVisibleEvent.size === 0) return [];

    const extract = createTicketExtractor(project.ticketRegex);
    const provider = project.trackerConnection?.provider;
    const followsTracker =
      !!provider && this.providers.readableTrackerProviderIds().includes(provider);
    const branchOf = new Map(
      rows.map((row) => [`${row.environmentId}:${row.serviceId}`, row.branch]),
    );

    const filled: string[] = [];
    for (const environment of environments) {
      const entry = lastVisibleEvent.get(environment.id);
      if (!entry) continue;
      const inUse = environment.usage === 'free' ? 'livre' : 'uso';
      if (!deployPreencheTicket(held.has(environment.id) ? 'bloqueado' : inUse)) continue;
      const key = ticketParaPreencher(
        {
          key: environment.ticketKey,
          title: environment.ticketTitle,
          status: environment.ticketStatus,
        },
        ticketsDasBranches(
          services.map((service) => ({
            nome: service.name,
            branch: branchOf.get(`${environment.id}:${service.id}`) ?? null,
            branchBase: service.baseBranch,
          })),
          extract,
        ),
      );
      if (!key) continue;
      // A condição repete "sem ticket": o que foi lido acima vale até aqui (projeto travado), mas
      // a gravação nunca passa por cima de um ticket.
      const { count } = await tx.environment.updateMany({
        where: {
          id: environment.id,
          projectId,
          ticketKey: null,
          ticketTitle: null,
          ticketStatus: null,
        },
        data: {
          ticketKey: key,
          ticketOrigin: followsTracker ? 'tracker' : entry.observation.source,
          // A branch pode ter ido e voltado na mesma rodada (A, B, A): o visível não mudou e a
          // versão não subiu acima. O ticket novo sobe a versão do mesmo jeito.
          ...(bumped.has(environment.id) ? {} : { version: { increment: 1 } }),
        },
      });
      if (count === 0) continue;
      entry.changes.push({ field: 'ticketKey', from: null, to: key });
      filled.push(environment.id);
    }

    // A consulta dos tickets passa a valer já: o agendador pega o projeto na próxima volta.
    if (filled.length === 0 || !followsTracker) return [];
    await tx.project.update({ where: { id: projectId }, data: { ticketsTriedAt: null } });
    return filled;
  }
}

// O detectado trocou só de fonte: mesma branch e mesma hora (o aviso tomou o lugar da leitura).
function onlySourceSwapped(before: DeployState | undefined, after: DeployState): boolean {
  const was = before?.detected;
  const now = after.detected;
  return (
    !!was &&
    !!now &&
    was.branch === now.branch &&
    Date.parse(was.deployedAt) === Date.parse(now.deployedAt)
  );
}

function toDeployStateOf(state: DeployState | undefined): DeployState {
  return state ?? toDeployState(null);
}
