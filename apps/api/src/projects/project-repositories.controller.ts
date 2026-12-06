import type { RepositoryList } from '@env/shared';
import { Controller, Get, Param } from '@nestjs/common';
import { CurrentMember } from '../auth/decorators';
import type { Member } from '../auth/request';
import { AppError } from '../common/app-error';
import { ConnectionsService } from '../connections/connections.service';
import { ProjectsService } from './projects.service';

// Qualquer membro da equipe: é só leitura, pela conexão de código que o admin escolheu para o
// projeto. A equipe vem só do `@CurrentMember()`.
@Controller('projects/:project/repositories')
export class ProjectRepositoriesController {
  constructor(
    private readonly projects: ProjectsService,
    private readonly connections: ConnectionsService,
  ) {}

  @Get()
  async list(
    @CurrentMember() member: Member,
    @Param('project') slug: string,
  ): Promise<RepositoryList> {
    const { codeConnectionId } = await this.projects.findOwned(member.teamId, slug);
    if (!codeConnectionId) {
      throw new AppError('CONFLICT', 'Este projeto ainda não tem uma conexão de código.');
    }
    return this.connections.listRepositories(member.teamId, codeConnectionId);
  }
}
