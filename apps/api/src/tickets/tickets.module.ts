import { Module } from '@nestjs/common';
import { AdaptersModule } from '../adapters/adapters.module';
import { ConnectionsModule } from '../connections/connections.module';
import { EventsModule } from '../events/events.module';
import { ProjectsModule } from '../projects/projects.module';
import { TicketReadingController } from './ticket-reading.controller';
import { TicketSyncScheduler } from './ticket-sync.scheduler';
import { TicketSyncService } from './ticket-sync.service';
import { TicketsController } from './tickets.controller';
import { TicketsService } from './tickets.service';

@Module({
  imports: [AdaptersModule, ConnectionsModule, ProjectsModule, EventsModule],
  controllers: [TicketsController, TicketReadingController],
  providers: [TicketsService, TicketSyncService, TicketSyncScheduler],
  exports: [TicketsService, TicketSyncService],
})
export class TicketsModule {}
