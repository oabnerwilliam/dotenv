import { Module } from '@nestjs/common';
import { AdaptersModule } from '../adapters/adapters.module';
import { ConnectionsModule } from '../connections/connections.module';
import { ProjectsModule } from '../projects/projects.module';
import { TicketsController } from './tickets.controller';
import { TicketsService } from './tickets.service';

@Module({
  imports: [AdaptersModule, ConnectionsModule, ProjectsModule],
  controllers: [TicketsController],
  providers: [TicketsService],
  exports: [TicketsService],
})
export class TicketsModule {}
