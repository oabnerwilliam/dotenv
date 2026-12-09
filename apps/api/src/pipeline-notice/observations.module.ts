import { Module } from '@nestjs/common';
import { AdaptersModule } from '../adapters/adapters.module';
import { EventsModule } from '../events/events.module';
import { ObservationApplier } from './observation-applier';

// O que as duas entradas de deploy (aviso do pipeline e leitura da plataforma) usam para aplicar
// as observações aos ambientes. Módulo à parte para a leitura não depender do módulo do aviso.
@Module({
  imports: [EventsModule, AdaptersModule],
  providers: [ObservationApplier],
  exports: [ObservationApplier],
})
export class ObservationsModule {}
