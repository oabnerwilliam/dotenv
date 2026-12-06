import { Module } from '@nestjs/common';
import { AdaptersModule } from '../adapters/adapters.module';
import { ConnectionsModule } from '../connections/connections.module';
import { ProjectConnectionsController } from './project-connections.controller';
import { ProjectConnectionsService } from './project-connections.service';
import { ProjectRepositoriesController } from './project-repositories.controller';
import { ProjectsController } from './projects.controller';
import { ProjectsService } from './projects.service';

// O serviço é exportado: as próximas histórias usam o `findOwned` para resolver `:project`.
@Module({
  imports: [AdaptersModule, ConnectionsModule],
  controllers: [ProjectsController, ProjectConnectionsController, ProjectRepositoriesController],
  providers: [ProjectsService, ProjectConnectionsService],
  exports: [ProjectsService],
})
export class ProjectsModule {}
