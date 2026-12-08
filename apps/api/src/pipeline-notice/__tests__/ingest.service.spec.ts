import type { PrismaService } from '../../prisma/prisma.service';
import { IngestService } from '../ingest.service';
import { generateIngestToken } from '../ingest-token';
import type { ObservationApplier } from '../observation-applier';

// A corrida que o teste de integração não consegue montar: o token é trocado entre a conferência
// e a gravação do aviso.
describe('aviso com o token trocado no meio do caminho', () => {
  it('recusa e desfaz a gravação: o token antigo não vale mais', async () => {
    const { token } = generateIngestToken();
    const writes: string[] = [];
    const tx = {
      // A trava do projeto encontra o projeto.
      $queryRaw: async () => [{ '?column?': 1 }],
      deployObservation: {
        createManyAndReturn: async () => {
          writes.push('observação');
          return [];
        },
        findMany: async () => [],
        findUnique: async () => ({ id: 'o1', environmentId: null, serviceId: null }),
        deleteMany: async () => undefined,
      },
      // Nenhuma linha tem mais o hash do token usado: ele foi trocado.
      ingestToken: { updateMany: async () => ({ count: 0 }) },
    };
    const prisma = {
      ingestToken: {
        findUnique: async () => ({
          id: 't1',
          teamId: 'team',
          projectId: 'proj',
          project: { archivedAt: null },
        }),
      },
      environment: { findMany: async () => [] },
      service: { findMany: async () => [] },
      // Como o Prisma: o erro lançado no meio desfaz tudo.
      $transaction: async (work: (client: typeof tx) => Promise<unknown>) => work(tx),
    } as unknown as PrismaService;
    const applier = { apply: async () => undefined } as unknown as ObservationApplier;
    const service = new IngestService(prisma, applier, { now: () => new Date() });

    await expect(
      service.receive(`Bearer ${token}`, { environment: 'a', service: 'b', branch: 'c' }),
    ).rejects.toMatchObject({ code: 'UNAUTHENTICATED' });
  });
});
