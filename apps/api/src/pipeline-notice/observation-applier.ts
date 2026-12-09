import {
  aplicarObservacao,
  type Change,
  createTicketExtractor,
  type DeployState,
  ticketParaPreencher,
  ticketsDasBranches,
} from '@env/shared';
import { Injectable } from '@nestjs/common';
import { ProviderRegistry } from '../adapters/registry';
import {
  deployStateColumns,
  toDeployState,
  visibleChanged,
} from '../environments/deploy-state';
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

// Aplica as observações de deploy aos serviços dos ambientes (fase 2, história 10). Chamar na
// transação que gravou as observações, com o projeto travado (`lockProject`): as duas entradas e a
// edição manual passam uma de cada vez, e o que se leu aqui continua valendo na gravação.
//
// Só aplica a observação ligada a um ambiente ativo e a um serviço do projeto. A regra (o que é
// mais novo, o que é manual) é a de `aplicarObservacao`. Quando o visível muda, a `version` do
// ambiente cresce (quem estava editando recebe o aviso de conflito) e cada observação que mudou
// branch ou data vira um evento sem autor, com a origem da fonte.
//
// Depois, o ambiente sem ticket cuja branch mudou recebe o ticket das branches, se elas apontam
// para um só (história 19, regra em `ticketParaPreencher`). A mudança entra no evento da última
// observação que mudou a branch dele.
@Injectable()
export class ObservationApplier {
  constructor(
    private readonly events: EventsService,
    private readonly providers: ProviderRegistry,
  ) {}

  async apply(
    tx: Prisma.TransactionClient,
    projectId: string,
    observations: SavedObservation[],
    now: Date,
  ): Promise<void> {
    const usable = observations
      .filter(
        (observation): observation is SavedObservation & {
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
    if (usable.length === 0) return;

    const environmentIds = [...new Set(usable.map((observation) => observation.environmentId))];
    const serviceIds = [...new Set(usable.map((observation) => observation.serviceId))];
    const [environments, services, rows] = await Promise.all([
      tx.environment.findMany({
        where: { id: { in: environmentIds }, projectId, archivedAt: null },
        select: { id: true },
      }),
      tx.service.findMany({
        where: { id: { in: serviceIds }, projectId },
        select: { id: true, name: true },
      }),
      tx.environmentService.findMany({
        where: { environmentId: { in: environmentIds }, serviceId: { in: serviceIds } },
      }),
    ]);
    const active = new Set(environments.map((environment) => environment.id));
    const names = new Map(services.map((service) => [service.id, service.name]));
    const pairKey = (environmentId: string, serviceId: string) => `${environmentId}:${serviceId}`;
    const original = new Map(
      rows.map((row) => [pairKey(row.environmentId, row.serviceId), toDeployState(row)]),
    );
    const current = new Map(original);

    // Os eventos ficam para o fim: o do ticket entra no último evento do ambiente.
    const pending: { observation: (typeof usable)[number]; changes: Change[] }[] = [];
    for (const observation of usable) {
      const { environmentId, serviceId } = observation;
      const name = names.get(serviceId);
      if (!active.has(environmentId) || !name) continue;
      const key = pairKey(environmentId, serviceId);
      const { state, changes } = aplicarObservacao(
        toDeployStateOf(current.get(key)),
        {
          branch: observation.branch,
          deployedAt: observation.deployedAt.toISOString(),
          commit: observation.commit,
          source: observation.source,
        },
        name,
      );
      current.set(key, state);
      if (changes.length > 0) pending.push({ observation, changes });
    }

    const bumped = new Set<string>();
    for (const [key, state] of current) {
      const before = toDeployStateOf(original.get(key));
      if (state === original.get(key)) continue;
      const [environmentId, serviceId] = key.split(':') as [string, string];
      const columns = deployStateColumns(state);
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

    await this.fillTickets(tx, projectId, pending, bumped);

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
  }

  // Ticket pela branch deployada (história 19): só nos ambientes cuja branch visível mudou agora,
  // e só se estiverem sem ticket. As branches já gravadas acima são lidas de novo, na transação.
  // Com uma conexão de tarefas que a API sabe ler, o ticket segue o gerenciador (`tracker`) e a
  // consulta periódica (história 11) traz título e status na próxima rodada do agendador.
  private async fillTickets(
    tx: Prisma.TransactionClient,
    projectId: string,
    pending: { observation: SavedObservation & { environmentId: string }; changes: Change[] }[],
    bumped: ReadonlySet<string>,
  ): Promise<void> {
    // O último evento que mudou a branch de cada ambiente: o ticket entra nele.
    const lastBranchEvent = new Map<string, (typeof pending)[number]>();
    for (const entry of pending) {
      if (entry.changes.some((change) => change.field === 'branch')) {
        lastBranchEvent.set(entry.observation.environmentId, entry);
      }
    }
    if (lastBranchEvent.size === 0) return;

    const environmentIds = [...lastBranchEvent.keys()];
    const [project, environments, services, rows] = await Promise.all([
      tx.project.findUniqueOrThrow({
        where: { id: projectId },
        select: { ticketRegex: true, trackerConnection: { select: { provider: true } } },
      }),
      tx.environment.findMany({
        where: { id: { in: environmentIds }, projectId, archivedAt: null },
        select: { id: true, ticketKey: true, ticketTitle: true, ticketStatus: true },
      }),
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

    const extract = createTicketExtractor(project.ticketRegex);
    const provider = project.trackerConnection?.provider;
    const followsTracker =
      !!provider && this.providers.readableTrackerProviderIds().includes(provider);
    const branchOf = new Map(
      rows.map((row) => [`${row.environmentId}:${row.serviceId}`, row.branch]),
    );

    let filled = false;
    for (const environment of environments) {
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
      const entry = lastBranchEvent.get(environment.id)!;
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
      filled = true;
    }

    // A consulta dos tickets passa a valer já: o agendador pega o projeto na próxima volta.
    if (filled && followsTracker) {
      await tx.project.update({ where: { id: projectId }, data: { ticketsTriedAt: null } });
    }
  }
}

function toDeployStateOf(state: DeployState | undefined): DeployState {
  return state ?? toDeployState(null);
}
