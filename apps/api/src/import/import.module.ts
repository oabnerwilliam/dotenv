import { Module } from '@nestjs/common';
import { ConnectionsModule } from '../connections/connections.module';
import { EnvironmentsModule } from '../environments/environments.module';
import { ProjectServicesModule } from '../project-services/project-services.module';
import { ProjectsModule } from '../projects/projects.module';
import { ImportController } from './import.controller';
import { ImportService } from './import.service';

@Module({
  imports: [ProjectsModule, ConnectionsModule, ProjectServicesModule, EnvironmentsModule],
  controllers: [ImportController],
  providers: [ImportService],
})
export class ImportModule {}
