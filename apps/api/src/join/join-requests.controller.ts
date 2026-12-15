import {
  type ApproveJoinRequestInput,
  approveJoinRequestSchema,
  type CreateJoinRequestInput,
  createJoinRequestSchema,
  type JoinRequest,
  type OwnJoinRequest,
  type SearchQuery,
  searchQuerySchema,
  type TeamSearchResult,
} from '@env/shared';
import { Body, Controller, Delete, Get, Param, Post, Query } from '@nestjs/common';
import { AdminOnly, CurrentAuth, CurrentMember, NoTeam } from '../auth/decorators';
import type { Member as Actor } from '../auth/request';
import type { VerifiedToken } from '../auth/token-verifier';
import { ZodValidationPipe } from '../common/zod.pipe';
import { JoinRequestsService } from './join-requests.service';
import { TeamSearchService } from './team-search.service';

// Quem pede (`@NoTeam`) ainda não tem equipe e é conferido no serviço, pelo e-mail verificado.
// Quem decide é `@AdminOnly()`: a equipe vem só do `@CurrentMember()`, nunca do corpo ou da URL.
@Controller()
export class JoinRequestsController {
  constructor(
    private readonly requests: JoinRequestsService,
    private readonly search: TeamSearchService,
  ) {}

  @NoTeam()
  @Get('teams/search')
  searchTeams(
    @CurrentAuth() auth: VerifiedToken,
    @Query(new ZodValidationPipe(searchQuerySchema)) query: SearchQuery,
  ): Promise<TeamSearchResult[]> {
    return this.search.search(auth, query.q);
  }

  @NoTeam()
  @Post('join-requests')
  create(
    @CurrentAuth() auth: VerifiedToken,
    @Body(new ZodValidationPipe(createJoinRequestSchema)) body: CreateJoinRequestInput,
  ): Promise<OwnJoinRequest> {
    return this.requests.create(auth, body);
  }

  @NoTeam()
  @Delete('join-requests/:id')
  cancel(@CurrentAuth() auth: VerifiedToken, @Param('id') id: string): Promise<OwnJoinRequest> {
    return this.requests.cancel(auth, id);
  }

  @AdminOnly()
  @Get('join-requests')
  list(@CurrentMember() actor: Actor): Promise<JoinRequest[]> {
    return this.requests.list(actor.teamId);
  }

  @AdminOnly()
  @Post('join-requests/:id/approve')
  approve(
    @CurrentMember() actor: Actor,
    @Param('id') id: string,
    @Body(new ZodValidationPipe(approveJoinRequestSchema)) body: ApproveJoinRequestInput,
  ): Promise<JoinRequest> {
    return this.requests.approve(actor, id, body);
  }

  @AdminOnly()
  @Post('join-requests/:id/reject')
  reject(@CurrentMember() actor: Actor, @Param('id') id: string): Promise<JoinRequest> {
    return this.requests.reject(actor, id);
  }
}
