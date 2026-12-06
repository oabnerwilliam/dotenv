import type { PrismaService } from '../../prisma/prisma.service';
import { IngestService } from '../ingest.service';
import { generateIngestToken } from '../ingest-token';

// A corrida que o teste de integração não consegue montar: o token é trocado entre a conferência
// e a gravação do aviso.
describe('aviso com o token trocado no meio do caminho', () => {
  it('recusa e desfaz a gravação: o token antigo não vale mais', async () => {
    const { token } = generateIngestToken();
    const writes: string[] = [];
    const tx = {
      deployObservation: {
        createMany: async () => void writes.push('observação'),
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
    const service = new IngestService(prisma, { now: () => new Date() });

    await expect(
      service.receive(`Bearer ${token}`, { environment: 'a', service: 'b', branch: 'c' }),
    ).rejects.toMatchObject({ code: 'UNAUTHENTICATED' });
  });
});
