import { aplicarObservacao, type DeployState } from '@env/shared';
import { Injectable } from '@nestjs/common';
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
@Injectable()
export class ObservationApplier {
  constructor(private readonly events: EventsService) {}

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
      if (changes.length > 0) {
        await this.events.record(tx, {
          projectId,
          environmentId,
          actorId: null,
          data: { type: 'edited', changes },
          origin: observation.source,
          occurredAt: now,
          // A mesma observação nunca vira dois eventos.
          dedupeKey: `observation:${observation.id}`,
        });
      }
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
  }
}

function toDeployStateOf(state: DeployState | undefined): DeployState {
  return state ?? toDeployState(null);
}
