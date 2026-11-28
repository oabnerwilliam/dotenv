import {
  type InviteInput,
  inviteSchema,
  type Member,
  type Members,
  type PendingInvite,
  type UpdateMemberInput,
  updateMemberSchema,
} from '@env/shared';
import { Body, Controller, Delete, Get, Param, Patch, Post } from '@nestjs/common';
import { AdminOnly, CurrentMember } from '../auth/decorators';
import type { Member as Actor } from '../auth/request';
import { ZodValidationPipe } from '../common/zod.pipe';
import { MembersService } from './members.service';

// O `TeamGuard` global já exige token e equipe; ver a lista é de qualquer membro, e toda escrita
// é `@AdminOnly()`. A equipe e quem age vêm só do `@CurrentMember()`, nunca do corpo ou da URL.
// O caminho fica em cada rota porque o controlador atende `/members` e `/invites`.
@Controller()
export class MembersController {
  constructor(private readonly members: MembersService) {}

  @Get('members')
  list(@CurrentMember() actor: Actor): Promise<Members> {
    return this.members.list(actor.teamId);
  }

  @AdminOnly()
  @Post('invites')
  invite(
    @CurrentMember() actor: Actor,
    @Body(new ZodValidationPipe(inviteSchema)) body: InviteInput,
  ): Promise<PendingInvite> {
    return this.members.invite(actor, body);
  }

  @AdminOnly()
  @Delete('invites/:id')
  cancelInvite(@CurrentMember() actor: Actor, @Param('id') id: string): Promise<PendingInvite> {
    return this.members.cancelInvite(actor, id);
  }

  @AdminOnly()
  @Patch('members/:id')
  updateRole(
    @CurrentMember() actor: Actor,
    @Param('id') id: string,
    @Body(new ZodValidationPipe(updateMemberSchema)) body: UpdateMemberInput,
  ): Promise<Member> {
    return this.members.updateRole(actor, id, body);
  }

  @AdminOnly()
  @Delete('members/:id')
  remove(@CurrentMember() actor: Actor, @Param('id') id: string): Promise<Member> {
    return this.members.remove(actor, id);
  }
}
