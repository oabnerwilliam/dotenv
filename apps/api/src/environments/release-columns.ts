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
