import {
  type CreateTeamInput,
  createTeamSchema,
  type Me,
  type UpdateTeamInput,
  updateTeamSchema,
} from '@env/shared';
import { Body, Controller, Patch, Post } from '@nestjs/common';
import { AdminOnly, CurrentAuth, CurrentMember, NoTeam } from '../auth/decorators';
import type { Member as Actor } from '../auth/request';
import type { VerifiedToken } from '../auth/token-verifier';
import { ZodValidationPipe } from '../common/zod.pipe';
import { TeamService } from './team.service';

@Controller('team')
export class TeamController {
  constructor(private readonly team: TeamService) {}

  // `@NoTeam`: a equipe ainda não existe. Quem pode criar é conferido no serviço.
  @NoTeam()
  @Post()
  create(
    @CurrentAuth() auth: VerifiedToken,
    @Body(new ZodValidationPipe(createTeamSchema)) body: CreateTeamInput,
  ): Promise<Me> {
    return this.team.create(auth, body);
  }

  // A equipe vem só do `@CurrentMember()`, nunca do corpo ou da URL.
  @AdminOnly()
  @Patch()
  update(
    @CurrentMember() actor: Actor,
    @Body(new ZodValidationPipe(updateTeamSchema)) body: UpdateTeamInput,
  ): Promise<UpdateTeamInput> {
    return this.team.update(actor, body);
  }

  // Qualquer membro sai; o `TeamGuard` global já exige o vínculo.
  @Post('leave')
  leave(@CurrentMember() actor: Actor, @CurrentAuth() auth: VerifiedToken): Promise<Me> {
    return this.team.leave(actor, auth);
  }
}
