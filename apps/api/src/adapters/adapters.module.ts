import { Module } from '@nestjs/common';
import { ProviderRegistry } from './registry';

// O registro de provedores, compartilhado por quem precisa saber o nome e o padrão de cada
// plataforma. Trocável nos testes de integração: nada de plataforma real.
@Module({
  providers: [{ provide: ProviderRegistry, useFactory: () => new ProviderRegistry() }],
  exports: [ProviderRegistry],
})
export class AdaptersModule {}
