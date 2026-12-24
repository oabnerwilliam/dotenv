import type { Prisma } from '../generated/prisma/client';

/**
 * O que "Liberar" e a expiração fazem no ambiente: volta a livre e limpa ticket, Dev e QA. As
 * branches ficam (estão em `environment_services`). A `version` cresce porque os dados mudaram
 * (ADR 0006). `at` é quando o ambiente ficou livre.
 */
export function releasedColumns(at: Date): Prisma.EnvironmentUpdateInput {
  return {
    usage: 'free',
    usageSince: at,
    usageOrigin: 'manual',
    ticketKey: null,
    ticketTitle: null,
    ticketStatus: null,
    ticketOrigin: 'manual',
    devName: null,
    devOrigin: 'manual',
    devDetected: null,
    qaName: null,
    qaOrigin: 'manual',
    version: { increment: 1 },
  };
}

/**
 * Esquece a branch de feature lembrada de cada serviço (ADR 0017): o próximo uso do ambiente não
 * responde pelo anterior. Chamar na mesma transação de todo caminho que o deixa livre.
 */
export async function forgetFeatureBranches(
  tx: Pick<Prisma.TransactionClient, 'environmentService'>,
  environmentId: string,
): Promise<void> {
  await tx.environmentService.updateMany({
    where: { environmentId },
    data: { featureBranch: null },
  });
}
