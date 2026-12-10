import { Module } from '@nestjs/common';
import { AdaptersModule } from '../adapters/adapters.module';
import { ConnectionsModule } from '../connections/connections.module';
import { EventsModule } from '../events/events.module';
import { MergeReleaseScheduler } from './merge-release.scheduler';
import { MergeReleaseService } from './merge-release.service';

@Module({
  imports: [AdaptersModule, ConnectionsModule, EventsModule],
  providers: [MergeReleaseService, MergeReleaseScheduler],
  exports: [MergeReleaseService],
})
export class MergeReleaseModule {}
