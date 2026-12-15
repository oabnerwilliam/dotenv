// Plataformas falsas só para os testes: provam que o núcleo funciona sem adaptador real e sem
// citar marca.
import {
  type CredentialCheck,
  type DeploymentInfo,
  ProviderError,
  type ProviderEntry,
  type PullRequestInfo,
  type RepositoryList,
  type TicketInfo,
} from '../../src/adapters/types';

// O resultado da próxima validação é escolhido pelo token: `valido`, `invalido`, `sem-acesso` ou
// `limite`. Qualquer outro valor lança, como uma plataforma fora do ar.
export const FAKE_CHECKS: Record<string, CredentialCheck> = {
  valido: 'ok',
  invalido: 'invalid_credential',
  'sem-acesso': 'no_access',
  limite: 'rate_limited',
};

// `valido` e os tokens `valido-<nome>` são credenciais boas. Os com nome servem aos testes de duas
// equipes: cada uma tem o seu token, e as respostas por token provam qual conexão foi aberta.
const isValidToken = (token: string): boolean => token === 'valido' || token.startsWith('valido-');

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
  if (isValidToken(token)) {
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
  // Se o token da conexão tem entrada aqui, ela vale no lugar de `byRepository`.
  byToken: {} as Record<string, Record<string, DeploymentInfo[]>>,
  calls: [] as { repository: string; since: Date; token: string }[],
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

// Os tickets da plataforma falsa de tarefas, por chave, e as consultas feitas. O token escolhe a
// recusa, como no código (`valido` responde); `down` faz toda consulta lançar, como uma plataforma
// fora do ar.
export const fakeTickets = {
  byKey: {} as Record<string, TicketInfo>,
  // Se o token da conexão tem entrada aqui, ela vale no lugar de `byKey`.
  byToken: {} as Record<string, Record<string, TicketInfo>>,
  down: false,
  searches: [] as string[],
  reads: [] as string[],
  // Roda no meio da leitura de um ticket: simula algo que acontece enquanto a consulta anda.
  duringRead: null as (() => Promise<void>) | null,
  reset() {
    this.byKey = {};
    this.byToken = {};
    this.down = false;
    this.searches = [];
    this.reads = [];
    this.duringRead = null;
  },
};

// Os status que a plataforma falsa de tarefas lista, por chave de projeto; `down` faz a lista
// lançar, como uma plataforma fora do ar.
export const fakeStatuses = {
  byProject: {} as Record<string, string[]>,
  down: false,
  calls: [] as string[],
  reset() {
    this.byProject = {};
    this.down = false;
    this.calls = [];
  },
};

// Os PRs da plataforma falsa de código, por `repositório#branch`, e as consultas feitas. `down`
// faz a consulta lançar, como uma plataforma fora do ar.
export const fakePullRequests = {
  byBranch: {} as Record<string, PullRequestInfo>,
  // Se o token da conexão tem entrada aqui, ela vale no lugar de `byBranch`.
  byToken: {} as Record<string, Record<string, PullRequestInfo>>,
  down: false,
  calls: [] as string[],
  // O token de cada consulta, na mesma ordem de `calls`: prova qual conexão foi aberta.
  tokens: [] as string[],
  // Roda no meio da consulta: simula algo que acontece enquanto ela anda.
  beforeAnswer: null as (() => Promise<void>) | null,
  reset() {
    this.byBranch = {};
    this.byToken = {};
    this.down = false;
    this.calls = [];
    this.tokens = [];
    this.beforeAnswer = null;
  },
};

export const fakeTicket = (key: string, title: string, status = 'Em teste'): TicketInfo => ({
  key,
  title,
  status,
  assignee: null,
  url: `https://tarefas.acme.example/${key}`,
});

function trackerAnswers(token: string): void {
  if (fakeTickets.down) throw new Error('plataforma fora do ar');
  if (!isValidToken(token)) fakeRepositories(token);
}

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
        const result = isValidToken(token) ? 'ok' : FAKE_CHECKS[token];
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
          if (!isValidToken(token)) fakeRepositories(token);
          if (fakeEnvironments.failing.has(repository)) throw new Error('plataforma fora do ar');
          return fakeEnvironments.byRepository[repository] ?? [];
        } finally {
          fakeEnvironments.running -= 1;
        }
      },
      listDeployments: async ({ token }, repository, since) => {
        fakeDeployments.calls.push({ repository, since, token });
        await fakeDeployments.duringRead?.();
        if (!isValidToken(token)) fakeRepositories(token);
        const own = fakeDeployments.byToken[token] ?? fakeDeployments.byRepository;
        return own[repository] ?? [];
      },
      getPullRequest: async ({ token }, repository, branch) => {
        const key = `${repository}#${branch}`;
        fakePullRequests.calls.push(key);
        fakePullRequests.tokens.push(token);
        await fakePullRequests.beforeAnswer?.();
        if (fakePullRequests.down) throw new Error('plataforma fora do ar');
        if (!isValidToken(token)) fakeRepositories(token);
        const own = fakePullRequests.byToken[token] ?? fakePullRequests.byBranch;
        return own[key] ?? null;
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
      validateCredential: async ({ token }) =>
        isValidToken(token) ? 'ok' : (FAKE_CHECKS[token] ?? 'invalid_credential'),
      searchTickets: async ({ token }, query) => {
        fakeTickets.searches.push(query);
        trackerAnswers(token);
        const text = query.toLowerCase();
        return Object.values(fakeTickets.byKey).filter(
          (ticket) =>
            ticket.key.toLowerCase().includes(text) || ticket.title.toLowerCase().includes(text),
        );
      },
      getTicket: async ({ token }, key) => {
        fakeTickets.reads.push(key);
        await fakeTickets.duringRead?.();
        trackerAnswers(token);
        const own = fakeTickets.byToken[token] ?? fakeTickets.byKey;
        return own[key.toUpperCase()] ?? null;
      },
      listStatuses: async (_connection, projectKey) => {
        fakeStatuses.calls.push(projectKey);
        if (fakeStatuses.down) throw new Error('plataforma fora do ar');
        return fakeStatuses.byProject[projectKey] ?? [];
      },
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
