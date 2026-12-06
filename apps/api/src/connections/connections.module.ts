import { Module } from '@nestjs/common';
import { AdaptersModule } from '../adapters/adapters.module';
import { defaultResolver } from './base-url';
import { ConnectionsController } from './connections.controller';
import { BASE_URL_RESOLVER, ConnectionsService } from './connections.service';

@Module({
  imports: [AdaptersModule],
  controllers: [ConnectionsController],
  providers: [
    ConnectionsService,
    // Trocável nos testes de integração: nada de DNS de verdade.
    { provide: BASE_URL_RESOLVER, useValue: defaultResolver },
  ],
  exports: [ConnectionsService],
})
export class ConnectionsModule {}
