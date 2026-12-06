// As duas portas do núcleo para as plataformas (spec da fase 2, §5.1). Cada plataforma é um
// adaptador que implementa a que lhe cabe; o núcleo nunca conhece o nome de uma marca.
//
// A porta de código já lê repositórios e ambientes (história 06). Ler deploys e pull requests
// entra com a história seguinte, e a de tarefas com o primeiro adaptador de tarefas, quando os
// formatos puderem ser conferidos contra uma plataforma de verdade, em vez de adivinhados aqui.
import type { ConnectionKind, ConnectionState, RepositoryRef } from '@env/shared';

// O que um adaptador precisa para falar com a plataforma. O token já vem aberto (decifrado).
export interface ProviderConnection {
  baseUrl: string | null;
  token: string;
}

// Resultado de validar a credencial: tudo menos `unchecked`.
export type CredentialCheck = Exclude<ConnectionState, 'unchecked'>;

// A plataforma respondeu, mas recusou o pedido. O motivo é o mesmo vocabulário do estado da
// conexão; `unavailable` é a plataforma fora do ar ou com resposta inesperada. Nunca traz o texto
// da plataforma: ele poderia citar o token.
export class ProviderError extends Error {
  constructor(readonly reason: CredentialCheck | 'unavailable') {
    super(`A plataforma recusou o pedido (${reason}).`);
    this.name = 'ProviderError';
  }
}

interface ProviderAdapter {
  // Confere se o token funciona, sem escrever nada na plataforma.
  validateCredential(connection: ProviderConnection): Promise<CredentialCheck>;
}

// Os repositórios que o token enxerga. `complete` é falso quando a plataforma tem mais do que o
// adaptador lê (o limite protege a API): quem compara com a lista só pode afirmar "não existe"
// quando ela está completa.
export interface RepositoryList {
  repositories: RepositoryRef[];
  complete: boolean;
}

// Um deploy que deu certo, como a plataforma o conta. `externalId` é o número dele na plataforma
// (serve de chave contra repetição); `environment` é o nome do ambiente como o pipeline o chama.
export interface DeploymentInfo {
  externalId: string;
  environment: string;
  branch: string;
  commit: string;
  deployedAt: string;
}

export interface CodeProvider extends ProviderAdapter {
  listRepositories(connection: ProviderConnection): Promise<RepositoryList>;
  // Os nomes dos ambientes de um repositório, como a plataforma os chama. Lança `ProviderError`.
  listEnvironments(connection: ProviderConnection, repository: string): Promise<string[]>;
  // Os deploys bem-sucedidos de um repositório criados a partir de `since`, dos mais novos para os
  // mais antigos, num número limitado por chamada. Lança `ProviderError`.
  listDeployments(
    connection: ProviderConnection,
    repository: string,
    since: Date,
  ): Promise<DeploymentInfo[]>;
}
export type TrackerProvider = ProviderAdapter;

export const isCodeProvider = (adapter: ProviderAdapter | undefined): adapter is CodeProvider =>
  !!adapter && 'listRepositories' in adapter;

// O que a tela e a API sabem de uma plataforma, com ou sem adaptador pronto.
export interface ProviderMeta {
  id: string;
  kind: ConnectionKind;
  displayName: string;
  acceptsBaseUrl: boolean;
  requiresBaseUrl: boolean;
  // Padrão do código do ticket nesta plataforma de tarefas (a tela de Regras o sugere); nulo nas
  // de código.
  defaultTicketRegex: string | null;
}

export interface ProviderEntry {
  meta: ProviderMeta;
  // Ausente enquanto a plataforma só pode ser cadastrada: "Testar conexão" fica indisponível.
  adapter?: CodeProvider | TrackerProvider;
}
