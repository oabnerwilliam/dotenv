// Tradução entre a linha de `environment_services` e o `DeployState` das regras puras de
// `@env/shared` (aplicar um deploy observado, restaurar o detectado).
import type { DeployState } from '@env/shared';
import type { EnvironmentService, Prisma } from '../generated/prisma/client';

type Row = Pick<
  EnvironmentService,
  | 'branch'
  | 'deployedAt'
  | 'branchOrigin'
  | 'detectedBranch'
  | 'detectedDeployedAt'
  | 'detectedCommit'
  | 'detectedOrigin'
>;

const EMPTY: DeployState = { branch: null, deployedAt: null, origin: 'manual', detected: null };

/** Sem linha, o serviço está vazio (e a origem padrão é `manual`, como na coluna). */
export function toDeployState(row: Row | null | undefined): DeployState {
  if (!row) return EMPTY;
  const { detectedBranch, detectedDeployedAt, detectedOrigin } = row;
  return {
    branch: row.branch || null,
    deployedAt: row.deployedAt?.toISOString() ?? null,
    origin: row.branchOrigin,
    // Só `pipeline` e `code` observam deploys; outra origem aqui seria um defeito, e é ignorada.
    detected:
      detectedBranch &&
      detectedDeployedAt &&
      (detectedOrigin === 'pipeline' || detectedOrigin === 'code')
        ? {
            branch: detectedBranch,
            deployedAt: detectedDeployedAt.toISOString(),
            commit: row.detectedCommit,
            origin: detectedOrigin,
          }
        : null,
  };
}

/** As colunas que gravam um `DeployState`. */
export function deployStateColumns(
  state: DeployState,
): Omit<Prisma.EnvironmentServiceUncheckedCreateInput, 'environmentId' | 'serviceId'> {
  return {
    branch: state.branch,
    deployedAt: state.deployedAt ? new Date(state.deployedAt) : null,
    branchOrigin: state.origin,
    detectedBranch: state.detected?.branch ?? null,
    detectedDeployedAt: state.detected ? new Date(state.detected.deployedAt) : null,
    detectedCommit: state.detected?.commit ?? null,
    detectedOrigin: state.detected?.origin ?? null,
  };
}

/** O visível (branch, data e origem) mudou? Só o detectado mudar não conta. */
export function visibleChanged(before: DeployState, after: DeployState): boolean {
  return (
    before.branch !== after.branch ||
    before.deployedAt !== after.deployedAt ||
    before.origin !== after.origin
  );
}
