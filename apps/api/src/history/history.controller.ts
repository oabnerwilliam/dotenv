import { type EventPage, type EventQuery, eventQuerySchema } from '@env/shared';
import { Controller, Get, Param, Query } from '@nestjs/common';
import { CurrentMember } from '../auth/decorators';
import type { Member } from '../auth/request';
import { ZodValidationPipe } from '../common/zod.pipe';
import { HistoryService } from './history.service';

// Admins e membros: o `TeamGuard` global já exige token e equipe. A equipe vem só do
// `@CurrentMember()`, nunca da URL.
@Controller('projects/:project/events')
export class HistoryController {
  constructor(private readonly history: HistoryService) {}

  @Get()
  list(
    @CurrentMember() member: Member,
    @Param('project') project: string,
    @Query(new ZodValidationPipe(eventQuerySchema)) query: EventQuery,
  ): Promise<EventPage> {
    return this.history.list(member.teamId, project, query);
  }
}
