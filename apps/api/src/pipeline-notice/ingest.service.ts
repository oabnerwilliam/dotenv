import { createHash } from 'node:crypto';
import {
  type DeployNotice,
  type DeployNoticeResult,
  deployNoticeSchema,
  SAME_DEPLOY_WINDOW_MS,
} from '@env/shared';
import { Inject, Injectable, Logger } from '@nestjs/common';
import { AppError } from '../common/app-error';
import { CLOCK, type Clock } from '../common/clock';
import { ZodValidationPipe } from '../common/zod.pipe';
import type { Prisma } from '../generated/prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { lockProject } from '../common/lock-project';
import { hashIngestToken, readBearerToken } from './ingest-token';
import { OBSERVATION_FIELDS, ObservationApplier } from './observation-applier';
import { environmentCandidates, onlyMatch, pruneObservations } from './observations';

const validateNotice = new ZodValidationPipe(deployNoticeSchema);

// Uma resposta só para todo problema com o token (ausente, malformado, desconhecido, de projeto
// arquivado): dizer qual foi ajudaria quem está tentando.
const unauthorized = () => new AppError('UNAUTHENTICATED', 'Token de ingestão inválido.');

const MINUTE_MS = 60_000;

// Recebe os avisos do pipeline. A rota é pública: quem autentica é o token. O token só escreve
// observações; o `ObservationApplier` as aplica à branch e à data dos serviços do ambiente (nunca
// a uso, reserva ou bloqueio, e nunca por cima de um valor manual). O log traz só ids.
@Injectable()
export class IngestService {
  private readonly logger = new Logger(IngestService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly applier: ObservationApplier,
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
      // Com o projeto travado, o aviso, a leitura da plataforma e a edição manual do mesmo projeto
      // passam uma de cada vez: a troca de gêmeos e a aplicação ao ambiente não se cruzam.
      await lockProject(tx, teamId, projectId).catch((error: unknown) => {
        // Arquivado entre a conferência do token e a trava: a mesma resposta de token inválido.
        throw error instanceof AppError && error.code === 'NOT_FOUND' ? unauthorized() : error;
      });
      // `skipDuplicates` vira `ON CONFLICT DO NOTHING`: repetir a chamada não grava nada e não
      // é erro (um `create` invalidaria a transação do Postgres). Volta só o que foi gravado.
      const inserted = await tx.deployObservation.createManyAndReturn({
        select: OBSERVATION_FIELDS,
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
      await pruneObservations(tx, projectId, 'pipeline');
      // O aviso é explícito: vale mais que a leitura da plataforma do mesmo deploy.
      await removeCodeTwins(tx, projectId, serviceId, notice, deployedAt);
      await this.applier.apply(tx, projectId, inserted, now);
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
    return onlyMatch(sent, await environmentCandidates(this.prisma, projectId));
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

// Quando o aviso chega depois de a plataforma já ter contado o mesmo deploy (mesmo serviço,
// ambiente e commit, com horas a até `SAME_DEPLOY_WINDOW_MS` uma da outra), o aviso fica e a
// leitura repetida sai: vale uma observação só (spec §5.3). A leitura de um redeploy antigo do
// mesmo commit, fora da janela, é outro deploy e fica.
async function removeCodeTwins(
  tx: Prisma.TransactionClient,
  projectId: string,
  serviceId: string | null,
  notice: DeployNotice,
  deployedAt: Date,
): Promise<void> {
  if (!serviceId || !notice.commit) return;
  await tx.deployObservation.deleteMany({
    where: {
      projectId,
      serviceId,
      source: 'code',
      // A plataforma devolve o commit inteiro; o aviso pode trazê-lo abreviado.
      commit: { startsWith: notice.commit },
      environmentName: { equals: notice.environment, mode: 'insensitive' },
      deployedAt: {
        gte: new Date(deployedAt.getTime() - SAME_DEPLOY_WINDOW_MS),
        lte: new Date(deployedAt.getTime() + SAME_DEPLOY_WINDOW_MS),
      },
    },
  });
}
