import { Module } from '@nestjs/common';
import { AdaptersModule } from '../adapters/adapters.module';
import { ConnectionsModule } from '../connections/connections.module';
import { ObservationsModule } from '../pipeline-notice/observations.module';
import { ProjectsModule } from '../projects/projects.module';
import { TicketsModule } from '../tickets/tickets.module';
import { DeployReaderScheduler } from './deploy-reader.scheduler';
import { DeployReaderService } from './deploy-reader.service';

@Module({
  imports: [AdaptersModule, ConnectionsModule, ProjectsModule, ObservationsModule, TicketsModule],
  providers: [DeployReaderService, DeployReaderScheduler],
  exports: [DeployReaderService],
})
export class DeployReaderModule {}
