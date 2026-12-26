import { Module } from '@nestjs/common';
import { AdaptersModule } from '../adapters/adapters.module';
import { DeployReaderModule } from '../deploy-reader/deploy-reader.module';
import { ProjectsModule } from '../projects/projects.module';
import { TicketsModule } from '../tickets/tickets.module';
import { DeployObservationsController } from './deploy-observations.controller';
import { IngestAuthService } from './ingest-auth.service';
import { IngestRepositoriesService } from './ingest-repositories.service';
import { IngestController } from './ingest.controller';
import { IngestService } from './ingest.service';
import { ObservationsModule } from './observations.module';
import { PipelineNoticeController } from './pipeline-notice.controller';
import { PipelineNoticeService } from './pipeline-notice.service';

@Module({
  imports: [ProjectsModule, DeployReaderModule, ObservationsModule, AdaptersModule, TicketsModule],
  controllers: [PipelineNoticeController, DeployObservationsController, IngestController],
  providers: [PipelineNoticeService, IngestService, IngestAuthService, IngestRepositoriesService],
})
export class PipelineNoticeModule {}
