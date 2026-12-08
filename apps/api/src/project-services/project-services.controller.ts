import {
  type Service,
  type ServiceInput,
  serviceInputSchema,
  type ServiceOrderInput,
  serviceOrderSchema,
  type ServiceUpdate,
  serviceUpdateSchema,
} from '@env/shared';
import { Body, Controller, Delete, Get, Param, Patch, Post, Put } from '@nestjs/common';
import { CurrentMember } from '../auth/decorators';
import type { Member } from '../auth/request';
import { ZodValidationPipe } from '../common/zod.pipe';
import { ProjectServicesService } from './project-services.service';

// Admins e membros: o `TeamGuard` global já exige token e equipe. O `teamId` vem só do
// `@CurrentMember()`, nunca do corpo ou da URL.
@Controller('projects/:project/services')
export class ProjectServicesController {
  constructor(private readonly services: ProjectServicesService) {}

  @Get()
  list(@CurrentMember() member: Member, @Param('project') project: string): Promise<Service[]> {
    return this.services.list(member.teamId, project);
  }

  @Post()
  create(
    @CurrentMember() member: Member,
    @Param('project') project: string,
    @Body(new ZodValidationPipe(serviceInputSchema)) body: ServiceInput,
  ): Promise<Service> {
    return this.services.create(member.teamId, project, body);
  }

  @Put('order')
  reorder(
    @CurrentMember() member: Member,
    @Param('project') project: string,
    @Body(new ZodValidationPipe(serviceOrderSchema)) body: ServiceOrderInput,
  ): Promise<Service[]> {
    return this.services.reorder(member.teamId, project, body.ids);
  }

  @Patch(':id')
  update(
    @CurrentMember() member: Member,
    @Param('project') project: string,
    @Param('id') id: string,
    @Body(new ZodValidationPipe(serviceUpdateSchema)) body: ServiceUpdate,
  ): Promise<Service> {
    return this.services.update(member.teamId, project, id, body);
  }

  @Delete(':id')
  remove(
    @CurrentMember() member: Member,
    @Param('project') project: string,
    @Param('id') id: string,
  ): Promise<Service> {
    return this.services.remove(member.teamId, project, id);
  }
}
