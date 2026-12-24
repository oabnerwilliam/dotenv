import { Module } from '@nestjs/common';
import { AdaptersModule } from '../adapters/adapters.module';
import { EventsModule } from '../events/events.module';
import { ExpirationService } from './expiration.service';

// Módulo à parte: quem aplica um deploy também encerra a reserva vencida, e não pode depender do
// módulo dos ambientes.
@Module({
  imports: [EventsModule, AdaptersModule],
  providers: [ExpirationService],
  exports: [ExpirationService],
})
export class ExpirationModule {}
