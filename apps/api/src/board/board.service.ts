import { type Board, createTicketExtractor } from '@env/shared';
import { Inject, Injectable } from '@nestjs/common';
import { CLOCK, type Clock } from '../common/clock';
import { ExpirationService } from '../environments/expiration.service';
import { ENVIRONMENT_VIEW_INCLUDE, toView } from '../environments/environment-view';
import { PrismaService } from '../prisma/prisma.service';
import { ProjectsService } from '../projects/projects.service';

// O `teamId` de quem chama resolve o projeto (`findOwned`), e as consultas filtram pelo
// `projectId` obtido: é a barreira entre equipes e entre projetos.
@Injectable()
export class BoardService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly projects: ProjectsService,
    private readonly expiration: ExpirationService,
    @Inject(CLOCK) private readonly clock: Clock,
  ) {}

  /** Todos os ambientes ativos do projeto, por nome, com o que o card e o drawer mostram. */
  async get(teamId: string, projectSlug: string): Promise<Board> {
    const project = await this.projects.findOwned(teamId, projectSlug);
    const projectId = project.id;
    // Reservas vencidas são encerradas antes de ler (spec §7): não há tarefa agendada.
    await this.expiration.expireDue({ projectId });
    // O número de consultas é fixo: o Prisma busca as branches de todos os ambientes numa só.
    const [services, environments] = await Promise.all([
      this.prisma.service.findMany({
        where: { projectId },
        orderBy: [{ order: 'asc' }, { id: 'asc' }],
        select: { id: true, name: true, baseBranch: true, order: true },
      }),
      this.prisma.environment.findMany({
        where: { projectId, archivedAt: null },
        orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
        include: ENVIRONMENT_VIEW_INCLUDE,
      }),
    ]);

    // Uma hora só para a resposta inteira.
    const now = this.clock.now();
    const { ticketRegex, validateConsistency } = project;
    const viewProject = {
      ticketRegex,
      validateConsistency,
      services,
      extractTicket: createTicketExtractor(ticketRegex),
    };

    return {
      environments: environments
        // Ordenado aqui, para valer o alfabeto do português qualquer que seja a configuração do
        // banco.
        .sort((a, b) => a.name.localeCompare(b.name, 'pt-BR'))
        .map((environment) => toView(environment, viewProject, now)),
      generatedAt: now.toISOString(),
    };
  }
}
