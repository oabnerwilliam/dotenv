import { Module } from '@nestjs/common';
import { ProjectsModule } from '../projects/projects.module';
import { IngestController } from './ingest.controller';
import { IngestService } from './ingest.service';
import { PipelineNoticeController } from './pipeline-notice.controller';
import { PipelineNoticeService } from './pipeline-notice.service';

@Module({
  imports: [ProjectsModule],
  controllers: [PipelineNoticeController, IngestController],
  providers: [PipelineNoticeService, IngestService],
})
export class PipelineNoticeModule {}
