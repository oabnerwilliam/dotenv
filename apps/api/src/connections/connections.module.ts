import { Module } from '@nestjs/common';
import { ProviderRegistry } from '../adapters/registry';
import { defaultResolver } from './base-url';
import { ConnectionsController } from './connections.controller';
import { BASE_URL_RESOLVER, ConnectionsService } from './connections.service';

@Module({
  controllers: [ConnectionsController],
  providers: [
    ConnectionsService,
    // Trocáveis nos testes de integração: nada de plataforma real nem de DNS de verdade.
    { provide: ProviderRegistry, useFactory: () => new ProviderRegistry() },
    { provide: BASE_URL_RESOLVER, useValue: defaultResolver },
  ],
})
export class ConnectionsModule {}
