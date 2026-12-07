import {
  type EnvironmentImportInput,
  type EnvironmentImportResult,
  type EnvironmentSuggestions,
  environmentImportInputSchema,
  type ServiceImportInput,
  type ServiceImportResult,
  serviceImportInputSchema,
} from '@env/shared';
import { Body, Controller, Get, Param, Post } from '@nestjs/common';
import { CurrentMember } from '../auth/decorators';
import type { Member } from '../auth/request';
import { ZodValidationPipe } from '../common/zod.pipe';
import { ImportService } from './import.service';

// Admins e membros, como o cadastro manual de serviços e ambientes: o `TeamGuard` global já exige
// token e equipe. A equipe e quem age vêm só do `@CurrentMember()`, nunca do corpo ou da URL.
@Controller('projects/:project/import')
export class ImportController {
  constructor(private readonly imports: ImportService) {}

  @Post('services')
  importServices(
    @CurrentMember() member: Member,
    @Param('project') project: string,
    @Body(new ZodValidationPipe(serviceImportInputSchema)) body: ServiceImportInput,
  ): Promise<ServiceImportResult> {
    return this.imports.importServices(member.teamId, project, body.repositories);
  }

  @Get('environments')
  suggestEnvironments(
    @CurrentMember() member: Member,
    @Param('project') project: string,
  ): Promise<EnvironmentSuggestions> {
    return this.imports.suggestEnvironments(member.teamId, project);
  }

  @Post('environments')
  importEnvironments(
    @CurrentMember() member: Member,
    @Param('project') project: string,
    @Body(new ZodValidationPipe(environmentImportInputSchema)) body: EnvironmentImportInput,
  ): Promise<EnvironmentImportResult> {
    return this.imports.importEnvironments(member, project, body);
  }
}
