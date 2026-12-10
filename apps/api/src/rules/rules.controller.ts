import {
  type RulesResponse,
  type RulesStatuses,
  type RulesUpdate,
  rulesUpdateSchema,
} from '@env/shared';
import { Body, Controller, Get, Param, Put } from '@nestjs/common';
import { AdminOnly, CurrentMember } from '../auth/decorators';
import type { Member } from '../auth/request';
import { ZodValidationPipe } from '../common/zod.pipe';
import { RulesService } from './rules.service';

// Qualquer membro lê as regras; só admin as grava e lista os status da plataforma (decisão de
// 2026-12-10: a liberação automática age sobre ambientes de outras pessoas). O `TeamGuard` global
// já exige token e equipe. O `teamId` vem só do
// `@CurrentMember()`, nunca do corpo ou da URL.
@Controller('projects/:project/rules')
export class RulesController {
  constructor(private readonly rules: RulesService) {}

  @Get()
  get(@CurrentMember() member: Member, @Param('project') project: string): Promise<RulesResponse> {
    return this.rules.get(member.teamId, project);
  }

  // Os status da plataforma de tarefas para os chips. Mora antes do `PUT` só por leitura.
  @AdminOnly()
  @Get('statuses')
  statuses(
    @CurrentMember() member: Member,
    @Param('project') project: string,
  ): Promise<RulesStatuses> {
    return this.rules.statuses(member.teamId, project);
  }

  @AdminOnly()
  @Put()
  update(
    @CurrentMember() member: Member,
    @Param('project') project: string,
    @Body(new ZodValidationPipe(rulesUpdateSchema)) body: RulesUpdate,
  ): Promise<RulesResponse> {
    return this.rules.update(member.teamId, project, body);
  }
}
