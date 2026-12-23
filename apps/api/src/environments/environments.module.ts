import { Module } from '@nestjs/common';
import { EventsModule } from '../events/events.module';
import { ProjectsModule } from '../projects/projects.module';
import { TicketsModule } from '../tickets/tickets.module';
import { EnvironmentsController } from './environments.controller';
import { ExpirationModule } from './expiration.module';
import { EnvironmentsService } from './environments.service';

@Module({
  imports: [ProjectsModule, EventsModule, TicketsModule, ExpirationModule],
  controllers: [EnvironmentsController],
  providers: [EnvironmentsService],
  exports: [EnvironmentsService, ExpirationModule],
})
export class EnvironmentsModule {}
