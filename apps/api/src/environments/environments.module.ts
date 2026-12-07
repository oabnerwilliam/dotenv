import { Module } from '@nestjs/common';
import { EventsModule } from '../events/events.module';
import { ProjectsModule } from '../projects/projects.module';
import { EnvironmentsController } from './environments.controller';
import { ExpirationService } from './expiration.service';
import { EnvironmentsService } from './environments.service';

@Module({
  imports: [ProjectsModule, EventsModule],
  controllers: [EnvironmentsController],
  providers: [EnvironmentsService, ExpirationService],
  exports: [EnvironmentsService, ExpirationService],
})
export class EnvironmentsModule {}
