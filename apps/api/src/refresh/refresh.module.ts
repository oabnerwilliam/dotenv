import { Module } from '@nestjs/common';
import { DeployReaderModule } from '../deploy-reader/deploy-reader.module';
import { MergeReleaseModule } from '../merge-release/merge-release.module';
import { ProjectsModule } from '../projects/projects.module';
import { TicketsModule } from '../tickets/tickets.module';
import { RefreshController } from './refresh.controller';
import { RefreshService } from './refresh.service';

// Junta as três leituras numa conferência só (fase 2, história 28). Nenhuma delas importa este
// módulo.
@Module({
  imports: [ProjectsModule, MergeReleaseModule, DeployReaderModule, TicketsModule],
  controllers: [RefreshController],
  providers: [RefreshService],
})
export class RefreshModule {}
