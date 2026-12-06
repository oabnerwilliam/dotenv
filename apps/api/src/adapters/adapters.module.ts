import { Module } from '@nestjs/common';
import { createSafeFetch, type SafeFetch } from '../common/safe-fetch';
import { ENV, type Env } from '../config/env';
import { createProviders, ProviderRegistry } from './registry';

// A única porta para chamadas externas: trocável nos testes de integração (nada de rede de verdade).
export const SAFE_FETCH = Symbol('SAFE_FETCH');

// O registro de provedores, compartilhado por quem precisa saber o nome e o padrão de cada
// plataforma e por quem fala com elas. Trocável nos testes de integração.
@Module({
  providers: [
    {
      provide: SAFE_FETCH,
      inject: [ENV],
      useFactory: (env: Env): SafeFetch =>
        createSafeFetch({ allowPrivate: env.ALLOW_PRIVATE_BASE_URLS }),
    },
    {
      provide: ProviderRegistry,
      inject: [SAFE_FETCH],
      useFactory: (safeFetch: SafeFetch) => new ProviderRegistry(createProviders(safeFetch)),
    },
  ],
  exports: [ProviderRegistry],
})
export class AdaptersModule {}
