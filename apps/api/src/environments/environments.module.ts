import { Module } from '@nestjs/common';
import { EventsModule } from '../events/events.module';
import { ProjectsModule } from '../projects/projects.module';
import { TicketsModule } from '../tickets/tickets.module';
import { EnvironmentsController } from './environments.controller';
import { ExpirationService } from './expiration.service';
import { EnvironmentsService } from './environments.service';

@Module({
  imports: [ProjectsModule, EventsModule, TicketsModule],
  controllers: [EnvironmentsController],
  providers: [EnvironmentsService, ExpirationService],
  exports: [EnvironmentsService, ExpirationService],
})
export class EnvironmentsModule {}
