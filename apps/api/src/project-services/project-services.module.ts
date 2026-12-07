import { Module } from '@nestjs/common';
import { ProjectsModule } from '../projects/projects.module';
import { ProjectServicesController } from './project-services.controller';
import { ProjectServicesService } from './project-services.service';

@Module({
  imports: [ProjectsModule],
  controllers: [ProjectServicesController],
  providers: [ProjectServicesService],
  exports: [ProjectServicesService],
})
export class ProjectServicesModule {}
