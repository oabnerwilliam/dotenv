import { createHash } from 'node:crypto';
import {
  type DeployNotice,
  type DeployNoticeResult,
  deployNoticeSchema,
  OBSERVATIONS_PER_PROJECT,
} from '@env/shared';
import { Inject, Injectable, Logger } from '@nestjs/common';
import { AppError } from '../common/app-error';
import { CLOCK, type Clock } from '../common/clock';
import { ZodValidationPipe } from '../common/zod.pipe';
import { PrismaService } from '../prisma/prisma.service';
import { hashIngestToken, readBearerToken } from './ingest-token';

const validateNotice = new ZodValidationPipe(deployNoticeSchema);

// Uma resposta só para todo problema com o token (ausente, malformado, desconhecido, de projeto
// arquivado): dizer qual foi ajudaria quem está tentando.
const unauthorized = () => new AppError('UNAUTHENTICATED', 'Token de ingestão inválido.');

const MINUTE_MS = 60_000;

/** Um cadastro que pode ser o alvo do aviso, com os textos que o identificam. */
interface Candidate {
  id: string;
  names: (string | null)[];
}

// Recebe os avisos do pipeline. A rota é pública: quem autentica é o token. O token só escreve
// observações: nada aqui muda um ambiente. O log traz só ids.
@Injectable()
export class IngestService {
  private readonly logger = new Logger(IngestService.name);

  constructor(
    private readonly prisma: PrismaService,
    @Inject(CLOCK) private readonly clock: Clock,
  ) {}

  async receive(authorization: string | undefined, body: unknown): Promise<DeployNoticeResult> {
    // Primeiro quem chama, depois o que mandou: quem não tem token não recebe conselho de
    // validação.
    const token = readBearerToken(authorization);
    if (!token) throw unauthorized();
    const tokenHash = hashIngestToken(token);
    // A busca é pelo hash (índice único): nenhum segredo é comparado em código.
    const owner = await this.prisma.ingestToken.findUnique({
      where: { tokenHash },
      select: {
        id: true,
        teamId: true,
        projectId: true,
        project: { select: { archivedAt: true } },
      },
    });
    if (!owner || owner.project.archivedAt) throw unauthorized();

    const notice = validateNotice.transform(body);
    const { teamId, projectId } = owner;
    const now = this.clock.now();
    const deployedAt = notice.deployedAt ? new Date(notice.deployedAt) : minuteOf(now);

    const [environmentId, serviceId] = await Promise.all([
      this.matchEnvironment(projectId, notice.environment),
      this.matchService(projectId, notice.service),
    ]);
    const dedupeKey = dedupeKeyOf(projectId, notice, deployedAt);

    const saved = await this.prisma.$transaction(async (tx) => {
      // `skipDuplicates` vira `ON CONFLICT DO NOTHING`: repetir a chamada não grava nada e não
      // é erro (um `create` invalidaria a transação do Postgres).
      await tx.deployObservation.createMany({
        data: [
          {
            teamId,
            projectId,
            environmentId,
            serviceId,
            environmentName: notice.environment,
            serviceName: notice.service,
            branch: notice.branch,
            commit: notice.commit ?? null,
            deployedAt,
            receivedAt: now,
            dedupeKey,
          },
        ],
        skipDuplicates: true,
      });
      // Um token vazado não pode encher o banco: o projeto guarda só as mais recentes.
      const stale = await tx.deployObservation.findMany({
        where: { projectId },
        orderBy: [{ receivedAt: 'desc' }, { id: 'desc' }],
        skip: OBSERVATIONS_PER_PROJECT,
        select: { id: true },
      });
      if (stale.length > 0) {
        await tx.deployObservation.deleteMany({
          where: { projectId, id: { in: stale.map((row) => row.id) } },
        });
      }
      // Reconfere o token na própria gravação: se foi trocado desde a conferência, nenhuma linha
      // tem mais este hash e o aviso é recusado (o erro desfaz a observação). Sem isto, o token
      // antigo ainda gravaria e o "usado" iria para o token novo.
      const { count } = await tx.ingestToken.updateMany({
        where: { id: owner.id, tokenHash },
        data: { lastUsedAt: now },
      });
      if (count === 0) throw unauthorized();
      return tx.deployObservation.findUnique({
        where: { dedupeKey },
        select: { id: true, environmentId: true, serviceId: true },
      });
    });
    // Só falta se a observação foi a mais antiga e saiu na limpeza, o que exigiria 500 avisos
    // mais novos no mesmo instante.
    if (!saved) throw new AppError('CONFLICT', 'Não foi possível guardar o aviso. Tente de novo.');

    this.logger.log(`Aviso de deploy ${saved.id} recebido no projeto ${projectId}.`);
    return {
      id: saved.id,
      environmentMatched: saved.environmentId !== null,
      serviceMatched: saved.serviceId !== null,
    };
  }

  // O ambiente ativo do projeto que o pipeline chama pelo nome enviado: pelo campo "ambiente no
  // pipeline" ou, sem ele, pelo nome. Nenhum ou mais de um: sem correspondência (não se adivinha).
  private async matchEnvironment(projectId: string, sent: string): Promise<string | null> {
    const rows = await this.prisma.environment.findMany({
      where: { projectId, archivedAt: null },
      select: { id: true, name: true, pipelineEnvironment: true },
    });
    return onlyMatch(
      sent,
      rows.map((row) => ({ id: row.id, names: [row.pipelineEnvironment ?? row.name] })),
    );
  }

  // O serviço do projeto cujo nome ou repositório é o enviado.
  private async matchService(projectId: string, sent: string): Promise<string | null> {
    const rows = await this.prisma.service.findMany({
      where: { projectId },
      select: { id: true, name: true, repositoryExternalId: true },
    });
    return onlyMatch(
      sent,
      rows.map((row) => ({ id: row.id, names: [row.name, row.repositoryExternalId] })),
    );
  }
}

// Comparar sem diferenciar maiúsculas, em JavaScript: poucos cadastros por projeto (o limite de
// ambientes é 50), e o `ILIKE` do banco trataria `_` e `%` do nome como curinga.
function onlyMatch(sent: string, candidates: Candidate[]): string | null {
  const wanted = sent.toLowerCase();
  const found = candidates.filter((candidate) =>
    candidate.names.some((name) => name?.toLowerCase() === wanted),
  );
  return found.length === 1 ? (found[0]?.id ?? null) : null;
}

// Sem hora enviada, vale o minuto do recebimento: uma nova tentativa do pipeline logo depois
// cai na mesma observação.
function minuteOf(date: Date): Date {
  return new Date(Math.floor(date.getTime() / MINUTE_MS) * MINUTE_MS);
}

// A mesma chamada (projeto, ambiente, serviço, branch, commit e hora) dá a mesma chave. O
// separador é um caractere que a validação não deixa passar, para dois campos não se confundirem.
function dedupeKeyOf(projectId: string, notice: DeployNotice, deployedAt: Date): string {
  const parts = [
    projectId,
    notice.environment.toLowerCase(),
    notice.service.toLowerCase(),
    notice.branch,
    notice.commit ?? '',
    deployedAt.toISOString(),
  ];
  return createHash('sha256').update(parts.join('\u0000')).digest('hex');
}
