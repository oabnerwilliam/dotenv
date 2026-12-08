import { Module } from '@nestjs/common';
import { EventsModule } from '../events/events.module';
import { ObservationApplier } from './observation-applier';

// O que as duas entradas de deploy (aviso do pipeline e leitura da plataforma) usam para aplicar
// as observações aos ambientes. Módulo à parte para a leitura não depender do módulo do aviso.
@Module({
  imports: [EventsModule],
  providers: [ObservationApplier],
  exports: [ObservationApplier],
})
export class ObservationsModule {}
