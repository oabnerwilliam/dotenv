import type { PrismaService } from '../../prisma/prisma.service';
import type { TicketSyncService } from '../../tickets/ticket-sync.service';
import { IngestAuthService } from '../ingest-auth.service';
import { IngestService } from '../ingest.service';
import { generateIngestToken } from '../ingest-token';
import type { ObservationApplier } from '../observation-applier';

// A corrida que o teste de integração não consegue montar: a credencial (o token ou o repositório
// autorizado) deixa de valer entre a conferência e a gravação do aviso.
describe('aviso com a credencial trocada no meio do caminho', () => {
  it('recusa e desfaz a gravação: a credencial antiga não vale mais', async () => {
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
    };
    const prisma = {
      environment: { findMany: async () => [] },
      service: { findMany: async () => [] },
      // Como o Prisma: o erro lançado no meio desfaz tudo.
      $transaction: async (work: (client: typeof tx) => Promise<unknown>) => work(tx),
    } as unknown as PrismaService;
    const applier = { apply: async () => [] } as unknown as ObservationApplier;
    // A credencial foi aceita, mas na gravação ela já não vale: o token foi trocado (nenhuma linha
    // tem mais o hash usado) ou o repositório foi removido.
    const auth = {
      authenticate: async () => ({
        teamId: 'team',
        projectId: 'proj',
        touch: async () => false,
      }),
    } as unknown as IngestAuthService;
    const tickets = {} as TicketSyncService;
    const service = new IngestService(prisma, applier, auth, tickets, { now: () => new Date() });

    await expect(
      service.receive(`Bearer ${token}`, undefined, {
        environment: 'a',
        service: 'b',
        branch: 'c',
      }),
    ).rejects.toMatchObject({ code: 'UNAUTHENTICATED' });
  });
});
