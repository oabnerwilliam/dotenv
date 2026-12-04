// Plataformas falsas só para os testes: provam que o núcleo funciona sem adaptador real e sem
// citar marca.
import type { CredentialCheck, ProviderEntry } from '../../src/adapters/types';

// O resultado da próxima validação é escolhido pelo token: `valido`, `invalido`, `sem-acesso` ou
// `limite`. Qualquer outro valor lança, como uma plataforma fora do ar.
export const FAKE_CHECKS: Record<string, CredentialCheck> = {
  valido: 'ok',
  invalido: 'invalid_credential',
  'sem-acesso': 'no_access',
  limite: 'rate_limited',
};

export const fakeProviders: ProviderEntry[] = [
  {
    meta: {
      id: 'falsa_codigo',
      kind: 'code',
      displayName: 'Plataforma Falsa de Código',
      acceptsBaseUrl: true,
      requiresBaseUrl: false,
      defaultTicketRegex: null,
    },
    adapter: {
      validateCredential: async ({ token }) => {
        const result = FAKE_CHECKS[token];
        if (!result) throw new Error('plataforma fora do ar');
        return result;
      },
    },
  },
  {
    meta: {
      id: 'falsa_tarefas',
      kind: 'tracker',
      displayName: 'Plataforma Falsa de Tarefas',
      acceptsBaseUrl: true,
      requiresBaseUrl: true,
      defaultTicketRegex: String.raw`TAREFA-\d+`,
    },
    adapter: {
      validateCredential: async ({ token }) => FAKE_CHECKS[token] ?? 'invalid_credential',
    },
  },
  {
    meta: {
      id: 'falsa_sem_adaptador',
      kind: 'code',
      displayName: 'Plataforma Falsa Sem Adaptador',
      acceptsBaseUrl: false,
      requiresBaseUrl: false,
      defaultTicketRegex: null,
    },
  },
];
