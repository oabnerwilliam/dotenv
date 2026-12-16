import type { Me, ReceivedInvite } from '@env/shared';
import { Controller, Get, Param, Post } from '@nestjs/common';
import { CurrentAuth, NoTeam } from '../auth/decorators';
import type { VerifiedToken } from '../auth/token-verifier';
import { ReceivedInvitesService } from './received-invites.service';

// `@NoTeam`: quem recebe convite ainda não tem equipe. O e-mail verificado é conferido no serviço.
@Controller('me/invites')
export class ReceivedInvitesController {
  constructor(private readonly invites: ReceivedInvitesService) {}

  @NoTeam()
  @Get()
  list(@CurrentAuth() auth: VerifiedToken): Promise<ReceivedInvite[]> {
    return this.invites.list(auth);
  }

  @NoTeam()
  @Post(':id/accept')
  accept(@CurrentAuth() auth: VerifiedToken, @Param('id') id: string): Promise<Me> {
    return this.invites.accept(auth, id);
  }

  @NoTeam()
  @Post(':id/decline')
  decline(@CurrentAuth() auth: VerifiedToken, @Param('id') id: string): Promise<ReceivedInvite> {
    return this.invites.decline(auth, id);
  }
}
