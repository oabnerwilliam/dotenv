import type { TicketReading } from '@env/shared';
import { Controller, Get, HttpCode, Param, Post } from '@nestjs/common';
import { AdminOnly, CurrentMember } from '../auth/decorators';
import type { Member } from '../auth/request';
import { ProjectsService } from '../projects/projects.service';
import { TicketSyncService } from './ticket-sync.service';

// A leitura dos tickets no gerenciador de tarefas, por projeto. Qualquer membro vê o estado;
// "Atualizar agora" é só de admin. A equipe vem do `@CurrentMember()`, nunca da URL.
@Controller('projects/:project/ticket-reading')
export class TicketReadingController {
  constructor(
    private readonly sync: TicketSyncService,
    private readonly projects: ProjectsService,
  ) {}

  @Get()
  async get(
    @CurrentMember() member: Member,
    @Param('project') project: string,
  ): Promise<TicketReading> {
    const { id } = await this.projects.findOwned(member.teamId, project);
    return this.sync.view(member.teamId, id);
  }

  @AdminOnly()
  @HttpCode(200)
  @Post('refresh')
  refresh(
    @CurrentMember() member: Member,
    @Param('project') project: string,
  ): Promise<TicketReading> {
    return this.sync.refresh(member.teamId, project);
  }
}
