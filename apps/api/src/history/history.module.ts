import { Module } from '@nestjs/common';
import { EnvironmentsModule } from '../environments/environments.module';
import { ProjectsModule } from '../projects/projects.module';
import { HistoryController } from './history.controller';
import { HistoryService } from './history.service';

// A leitura do histórico (a gravação está em `EventsModule`).
@Module({
  imports: [ProjectsModule, EnvironmentsModule],
  controllers: [HistoryController],
  providers: [HistoryService],
})
export class HistoryModule {}
