import { Module } from '@nestjs/common';
import { EventsService } from './events.service';

// Quem grava eventos importa este módulo.
@Module({
  providers: [EventsService],
  exports: [EventsService],
})
export class EventsModule {}
