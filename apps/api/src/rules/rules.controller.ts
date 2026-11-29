import { type Rules, rulesSchema } from '@env/shared';
import { Body, Controller, Get, Param, Put } from '@nestjs/common';
import { CurrentMember } from '../auth/decorators';
import type { Member } from '../auth/request';
import { ZodValidationPipe } from '../common/zod.pipe';
import { RulesService } from './rules.service';

// Admins e membros: o `TeamGuard` global já exige token e equipe. O `teamId` vem só do
// `@CurrentMember()`, nunca do corpo ou da URL.
@Controller('projects/:project/rules')
export class RulesController {
  constructor(private readonly rules: RulesService) {}

  @Get()
  get(@CurrentMember() member: Member, @Param('project') project: string): Promise<Rules> {
    return this.rules.get(member.teamId, project);
  }

  @Put()
  update(
    @CurrentMember() member: Member,
    @Param('project') project: string,
    @Body(new ZodValidationPipe(rulesSchema)) body: Rules,
  ): Promise<Rules> {
    return this.rules.update(member.teamId, project, body);
  }
}
