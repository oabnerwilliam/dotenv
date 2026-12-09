import { type TicketSearch, type TicketSearchQuery, ticketSearchQuerySchema } from '@env/shared';
import { Controller, Get, Param, Query } from '@nestjs/common';
import { CurrentMember } from '../auth/decorators';
import type { Member } from '../auth/request';
import { ZodValidationPipe } from '../common/zod.pipe';
import { TicketsService } from './tickets.service';

// Qualquer membro da equipe: é só leitura, pela conexão de tarefas que o admin escolheu para o
// projeto. A equipe vem só do `@CurrentMember()`.
@Controller('projects/:project/tickets')
export class TicketsController {
  constructor(private readonly tickets: TicketsService) {}

  @Get()
  search(
    @CurrentMember() member: Member,
    @Param('project') slug: string,
    @Query(new ZodValidationPipe(ticketSearchQuerySchema)) query: TicketSearchQuery,
  ): Promise<TicketSearch> {
    return this.tickets.search(member.teamId, slug, query.q);
  }
}
