import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module';
import { MeModule } from '../me/me.module';
import { JoinRequestsController } from './join-requests.controller';
import { JoinRequestsService } from './join-requests.service';
import { ReceivedInvitesController } from './received-invites.controller';
import { ReceivedInvitesService } from './received-invites.service';
import { TeamSearchService } from './team-search.service';

// Entrar em uma equipe (fase 4, história 01c): convites recebidos, busca e pedidos de entrada.
@Module({
  imports: [AuthModule, MeModule],
  controllers: [ReceivedInvitesController, JoinRequestsController],
  providers: [ReceivedInvitesService, JoinRequestsService, TeamSearchService],
})
export class JoinModule {}
