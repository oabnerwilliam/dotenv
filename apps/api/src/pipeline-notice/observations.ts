// O que as duas entradas de deploy (o aviso do pipeline e a leitura da plataforma de código)
// compartilham: ligar o nome de um ambiente ao cadastro e limitar quantas observações o projeto guarda.
import { type DeploySource, OBSERVATIONS_PER_SOURCE } from '@env/shared';
import type { Prisma } from '../generated/prisma/client';
import type { PrismaService } from '../prisma/prisma.service';

type Db = PrismaService | Prisma.TransactionClient;

/** Um cadastro que pode ser o alvo de um nome, com os textos que o identificam. */
export interface Candidate {
  id: string;
  names: (string | null)[];
}

// Comparar sem diferenciar maiúsculas, em JavaScript: poucos cadastros por projeto (o limite de
// ambientes é 50), e o `ILIKE` do banco trataria `_` e `%` do nome como curinga.
// Nenhum resultado, ou mais de um: sem correspondência (não se adivinha).
export function onlyMatch(sent: string, candidates: Candidate[]): string | null {
  const wanted = sent.toLowerCase();
  const found = candidates.filter((candidate) =>
    candidate.names.some((name) => name?.toLowerCase() === wanted),
  );
  return found.length === 1 ? (found[0]?.id ?? null) : null;
}

// Os ambientes ativos do projeto, como alvos de um nome: o campo "ambiente no pipeline" ou, sem
// ele, o nome.
export async function environmentCandidates(db: Db, projectId: string): Promise<Candidate[]> {
  const rows = await db.environment.findMany({
    where: { projectId, archivedAt: null },
    select: { id: true, name: true, pipelineEnvironment: true },
  });
  return rows.map((row) => ({ id: row.id, names: [row.pipelineEnvironment ?? row.name] }));
}

// Um token vazado (ou um repositório muito ativo) não pode encher o banco: o projeto guarda só as
// observações mais recentes de cada fonte. Uma fonte não apaga as da outra. O estado dos ambientes
// não depende delas: o detectado fica na própria linha do serviço no ambiente.
export async function pruneObservations(
  tx: Prisma.TransactionClient,
  projectId: string,
  source: DeploySource,
) {
  const stale = await tx.deployObservation.findMany({
    where: { projectId, source },
    orderBy: [{ receivedAt: 'desc' }, { id: 'desc' }],
    skip: OBSERVATIONS_PER_SOURCE,
    select: { id: true },
  });
  if (stale.length > 0) {
    await tx.deployObservation.deleteMany({
      where: { projectId, id: { in: stale.map((row) => row.id) } },
    });
  }
}
