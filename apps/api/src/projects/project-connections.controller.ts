import {
  type ProjectConnections,
  type ProjectConnectionsInput,
  projectConnectionsInputSchema,
} from '@env/shared';
import { Body, Controller, Get, Param, Put } from '@nestjs/common';
import { AdminOnly, CurrentMember } from '../auth/decorators';
import type { Member } from '../auth/request';
import { ZodValidationPipe } from '../common/zod.pipe';
import { ProjectConnectionsService } from './project-connections.service';

// Ver as escolhas é de qualquer membro; escolher é só de admin. A equipe vem só do
// `@CurrentMember()`. Nenhuma resposta traz a credencial.
@Controller('projects/:project/connections')
export class ProjectConnectionsController {
  constructor(private readonly connections: ProjectConnectionsService) {}

  @Get()
  get(
    @CurrentMember() member: Member,
    @Param('project') slug: string,
  ): Promise<ProjectConnections> {
    return this.connections.get(member.teamId, slug);
  }

  @AdminOnly()
  @Put()
  set(
    @CurrentMember() member: Member,
    @Param('project') slug: string,
    @Body(new ZodValidationPipe(projectConnectionsInputSchema)) body: ProjectConnectionsInput,
  ): Promise<ProjectConnections> {
    return this.connections.set(member, slug, body);
  }
}
