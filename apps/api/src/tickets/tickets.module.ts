import { Module } from '@nestjs/common';
import { AdaptersModule } from '../adapters/adapters.module';
import { ConnectionsModule } from '../connections/connections.module';
import { EventsModule } from '../events/events.module';
import { ProjectsModule } from '../projects/projects.module';
import { TicketSyncScheduler } from './ticket-sync.scheduler';
import { TicketSyncService } from './ticket-sync.service';
import { TicketsController } from './tickets.controller';
import { TicketsService } from './tickets.service';

@Module({
  imports: [AdaptersModule, ConnectionsModule, ProjectsModule, EventsModule],
  controllers: [TicketsController],
  providers: [TicketsService, TicketSyncService, TicketSyncScheduler],
  exports: [TicketsService],
})
export class TicketsModule {}
