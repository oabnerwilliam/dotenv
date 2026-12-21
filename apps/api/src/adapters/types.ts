// As duas portas do núcleo para as plataformas (spec da fase 2, §5.1). Cada plataforma é um
// adaptador que implementa a que lhe cabe; o núcleo nunca conhece o nome de uma marca.
//
// A porta de código lê repositórios, ambientes e deploys (histórias 06 e 07); a de tarefas busca e
// lê tickets e lista os status (história 08). Webhooks entram com a história que os consumir.
import type {
  ConnectionKind,
  ConnectionState,
  PullRequestState,
  RepositoryRef,
} from '@env/shared';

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
  /** `detail`: o que ajuda a investigar pelo log (status HTTP, formato), nunca token ou dado. */
  constructor(
    readonly reason: CredentialCheck | 'unavailable',
    detail?: string,
  ) {
    super(`A plataforma recusou o pedido (${reason}${detail ? `; ${detail}` : ''}).`);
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

// O pull/merge request mais recente cuja branch de origem é a pedida. `url` abre o PR na plataforma.
export interface PullRequestInfo extends PullRequestState {
  url: string;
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
    // Cancela as chamadas em andamento (o prazo da leitura). Opcional: quem não usa, ignora.
    signal?: AbortSignal,
  ): Promise<DeploymentInfo[]>;
  // O PR/MR mais recente cuja branch de origem é `branch` (aberto, fechado ou mesclado), ou nulo se
  // não há nenhum. Só leitura. Lança `ProviderError`.
  getPullRequest(
    connection: ProviderConnection,
    repository: string,
    branch: string,
    signal?: AbortSignal,
  ): Promise<PullRequestInfo | null>;
}
// Um ticket como a plataforma de tarefas o conta. `status` é o nome exato que ela usa (spec §8);
// `assignee` é nulo quando ninguém está com o ticket.
export interface TicketInfo {
  key: string;
  title: string;
  status: string;
  assignee: string | null;
  url: string;
}

export interface TrackerProvider extends ProviderAdapter {
  // Tickets que combinam com o texto (uma chave ou palavras), os mais recentes primeiro, num número
  // limitado. Texto vazio devolve lista vazia. Lança `ProviderError`.
  searchTickets(connection: ProviderConnection, query: string): Promise<TicketInfo[]>;
  // Um ticket pela chave; nulo quando não existe, não é visível ao token ou a chave não tem o
  // formato da plataforma. Lança `ProviderError` nas demais falhas.
  getTicket(connection: ProviderConnection, key: string): Promise<TicketInfo | null>;
  // Os nomes exatos dos status do projeto, sem repetição, na ordem da plataforma. Lança
  // `ProviderError`, também para uma chave de projeto fora do formato.
  listStatuses(connection: ProviderConnection, projectKey: string): Promise<string[]>;
}

export const isCodeProvider = (adapter: ProviderAdapter | undefined): adapter is CodeProvider =>
  !!adapter && 'listRepositories' in adapter;

export const isTrackerProvider = (
  adapter: ProviderAdapter | undefined,
): adapter is TrackerProvider => !!adapter && 'searchTickets' in adapter;

// Quem avisa um deploy pela identidade do job (sem token): o repositório de onde o job vem, como a
// plataforma o afirma. `repositoryId` e `ownerId` são os números dela (não mudam se o repositório é
// renomeado); `repository` é o nome `dono/nome` do momento.
export interface PipelineIdentity {
  provider: string;
  repositoryId: string;
  ownerId: string;
  repository: string;
}

// Porta para provar a identidade de um pipeline. Cada plataforma tem a sua (emissor e chaves).
export interface PipelineIdentityVerifier {
  /** O emissor do JWT, para a API escolher o verificador certo antes de conferir a assinatura. */
  readonly issuer: string;
  /** `null` = o JWT não serve (assinatura, emissor, audiência, prazo, algoritmo ou claims ruins). Erro de rede propaga. */
  verify(jwt: string, audience: string): Promise<PipelineIdentity | null>;
  /** Valida e normaliza o texto digitado pelo admin; `null` se não for um repositório válido. */
  parseRepository(input: string): { name: string; key: string } | null;
}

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
  // Como preencher o token nesta plataforma, quando não for só "cole o token" (por exemplo, um
  // formato composto). A tela mostra o texto no cadastro da conexão; nulo = sem orientação extra.
  tokenHint: string | null;
}

export interface ProviderEntry {
  meta: ProviderMeta;
  // Ausente enquanto a plataforma só pode ser cadastrada: "Testar conexão" fica indisponível.
  adapter?: CodeProvider | TrackerProvider;
  // Presente quando a plataforma sabe provar a identidade dos pipelines que roda.
  identity?: PipelineIdentityVerifier;
}
