// Plataformas falsas só para os testes: provam que o núcleo funciona sem adaptador real e sem
// citar marca.
import {
  type CredentialCheck,
  type DeploymentInfo,
  ProviderError,
  type ProviderEntry,
  type RepositoryList,
} from '../../src/adapters/types';

// O resultado da próxima validação é escolhido pelo token: `valido`, `invalido`, `sem-acesso` ou
// `limite`. Qualquer outro valor lança, como uma plataforma fora do ar.
export const FAKE_CHECKS: Record<string, CredentialCheck> = {
  valido: 'ok',
  invalido: 'invalid_credential',
  'sem-acesso': 'no_access',
  limite: 'rate_limited',
};

// Quantas vezes a plataforma falsa foi chamada para listar: prova o cache.
export const fakeCalls = { listRepositories: 0 };

// A lista segue o token: `valido` traz dois repositórios, `incompleto` uma lista cortada, `vazio`
// nenhum; `invalido`, `sem-acesso` e `limite` recusam como a plataforma faria. O resto lança, como
// uma plataforma fora do ar.
export function fakeRepositories(token: string): RepositoryList {
  const repo = (name: string) => ({
    externalId: `acme/${name}`,
    name,
    url: `https://git.acme.example/acme/${name}`,
    defaultBranch: 'main',
  });
  if (token === 'vazio') return { repositories: [], complete: true };
  if (token === 'incompleto') return { repositories: [repo('atlas-ui')], complete: false };
  if (token === 'valido') {
    return { repositories: [repo('atlas-ui'), repo('atlas-server')], complete: true };
  }
  const reason = {
    invalido: 'invalid_credential',
    'sem-acesso': 'no_access',
    limite: 'rate_limited',
  }[token];
  throw reason ? new ProviderError(reason as never) : new Error('plataforma fora do ar ' + token);
}

// Os deploys que a plataforma falsa devolve, por repositório, e as consultas feitas. O token
// escolhe a falha: `invalido`, `sem-acesso` e `limite` recusam; outro token que não seja `valido`
// lança, como uma plataforma fora do ar.
export const fakeDeployments = {
  byRepository: {} as Record<string, DeploymentInfo[]>,
  calls: [] as { repository: string; since: Date }[],
  // Roda no meio da consulta: simula algo que acontece enquanto a leitura está em andamento.
  duringRead: null as (() => Promise<void>) | null,
};

// Os ambientes que a plataforma falsa devolve, por repositório, e as consultas feitas. Um
// repositório em `failing` lança, como uma plataforma fora do ar; o token escolhe a recusa, como
// nos deploys.
export const fakeEnvironments = {
  byRepository: {} as Record<string, string[]>,
  failing: new Set<string>(),
  // Repositório em `slow` nunca responde: prova o tempo limite da leitura.
  slow: new Set<string>(),
  calls: [] as string[],
  // Quantas consultas estão em andamento agora e o máximo visto: prova o teto de simultâneas.
  running: 0,
  peak: 0,
  delayMs: 0,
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
      tokenHint: null,
    },
    adapter: {
      validateCredential: async ({ token }) => {
        const result = FAKE_CHECKS[token];
        if (!result) throw new Error('plataforma fora do ar');
        return result;
      },
      listRepositories: async ({ token }) => {
        fakeCalls.listRepositories += 1;
        return fakeRepositories(token);
      },
      listEnvironments: async ({ token }, repository) => {
        fakeEnvironments.calls.push(repository);
        fakeEnvironments.running += 1;
        fakeEnvironments.peak = Math.max(fakeEnvironments.peak, fakeEnvironments.running);
        try {
          if (fakeEnvironments.slow.has(repository)) await new Promise<never>(() => undefined);
          if (fakeEnvironments.delayMs) {
            await new Promise((resolve) => setTimeout(resolve, fakeEnvironments.delayMs));
          }
          if (token !== 'valido') fakeRepositories(token);
          if (fakeEnvironments.failing.has(repository)) throw new Error('plataforma fora do ar');
          return fakeEnvironments.byRepository[repository] ?? [];
        } finally {
          fakeEnvironments.running -= 1;
        }
      },
      listDeployments: async ({ token }, repository, since) => {
        fakeDeployments.calls.push({ repository, since });
        await fakeDeployments.duringRead?.();
        if (token !== 'valido') fakeRepositories(token);
        return fakeDeployments.byRepository[repository] ?? [];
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
      tokenHint: 'Formato: usuario:token.',
    },
    adapter: {
      validateCredential: async ({ token }) => FAKE_CHECKS[token] ?? 'invalid_credential',
      searchTickets: async () => [],
      getTicket: async () => null,
      listStatuses: async () => [],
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
      tokenHint: null,
    },
  },
];
