// Adaptador de código do GitHub (e do GitHub Enterprise Server). Só lê: nenhuma chamada escreve.
// Marca só aqui e no registro de provedores. Toda chamada passa pelo `safeFetch`.
import { NOTICE_BRANCH_MAX, NOTICE_ENVIRONMENT_MAX, type RepositoryRef } from '@env/shared';
import type { SafeFetch, SafeResponse } from '../../common/safe-fetch';
import {
  type CodeProvider,
  type CredentialCheck,
  type DeploymentInfo,
  ProviderError,
  type ProviderConnection,
  type PullRequestInfo,
  type RepositoryList,
} from '../types';

const PUBLIC_API = 'https://api.github.com';
const PAGE_SIZE = 100;
// 5 páginas de 100: o bastante para uma equipe, e um teto para um token que enxerga a organização
// inteira não fazer a API esperar dezenas de chamadas.
const MAX_PAGES = 5;
// Deploys: páginas de 50, no máximo 3, e no máximo 30 por chamada (cada um custa uma consulta de
// status). Os mais novos vêm primeiro: numa rajada de mais de 30 deploys entre duas leituras,
// os mais antigos da rajada ficam sem ser lidos (limite conhecido, registrado nas pendências).
const DEPLOYMENTS_PAGE_SIZE = 50;
const DEPLOYMENTS_MAX_PAGES = 3;
const DEPLOYMENTS_MAX = 30;
const SHA_PATTERN = /^[0-9a-f]{7,64}$/i;

// `dono/nome`. Os mesmos caracteres que o GitHub aceita; o que não bater nunca vai para um caminho.
const REPOSITORY_PATH = /^[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+$/;

// O caminho de um repositório: o formato certo e nenhuma parte `.` ou `..` (a URL a normalizaria
// e a chamada iria para outro lugar).
const isRepositoryPath = (path: string) =>
  REPOSITORY_PATH.test(path) && path.split('/').every((part) => part !== '.' && part !== '..');

// Os cabeçalhos que o GitHub pede: sem `User-Agent` ele recusa a chamada.
const headersFor = (token: string): Record<string, string> => ({
  Authorization: `Bearer ${token}`,
  Accept: 'application/vnd.github+json',
  'X-GitHub-Api-Version': '2022-11-28',
  'User-Agent': 'dotenv-env',
});

// O GitHub público tem endereço fixo; o GitHub Enterprise Server atende em `<endereço>/api/v3`.
function apiBase(baseUrl: string | null): string {
  if (!baseUrl) return PUBLIC_API;
  const clean = baseUrl.replace(/\/+$/, '');
  return clean.endsWith('/api/v3') ? clean : `${clean}/api/v3`;
}

// 403 ou 429 com o limite esgotado (ou com pedido de espera) é limite de requisições, não falta
// de permissão.
const isRateLimited = ({ status, headers }: SafeResponse) =>
  status === 429 ||
  (status === 403 && (headers['x-ratelimit-remaining'] === '0' || 'retry-after' in headers));

// O que um status diz sobre a credencial. `null`: o GitHub respondeu algo que não esperamos.
function statusReason(response: SafeResponse): CredentialCheck | null {
  if (response.status === 401) return 'invalid_credential';
  if (isRateLimited(response)) return 'rate_limited';
  if (response.status === 403 || response.status === 404) return 'no_access';
  return null;
}

function parseJson(response: SafeResponse): unknown {
  try {
    return JSON.parse(response.body);
  } catch {
    throw new ProviderError('unavailable');
  }
}

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

function toRepository(item: unknown): RepositoryRef | null {
  if (!isRecord(item) || item.archived === true || item.disabled === true) return null;
  const { full_name: fullName, html_url: url, default_branch: defaultBranch } = item;
  if (
    typeof fullName !== 'string' ||
    !isRepositoryPath(fullName) ||
    typeof url !== 'string' ||
    !url.startsWith('https://') ||
    typeof defaultBranch !== 'string' ||
    defaultBranch === ''
  ) {
    return null;
  }
  return { externalId: fullName, name: fullName.split('/')[1]!, url, defaultBranch };
}

// Um deploy da lista, se tiver o que precisamos. Quando a `ref` é um commit (e não uma branch), a
// branch não é conhecida e o deploy fica de fora: uma sigla de commit no lugar da branch
// enganaria a consistência. A hora ainda não vem daqui: é a do status de sucesso.
function toDeployment(item: unknown): Omit<DeploymentInfo, 'deployedAt'> | null {
  if (!isRecord(item)) return null;
  const { id, ref, sha, environment } = item;
  if (typeof id !== 'number' || !Number.isSafeInteger(id)) return null;
  if (typeof ref !== 'string' || ref === '' || typeof sha !== 'string' || !SHA_PATTERN.test(sha))
    return null;
  if (typeof environment !== 'string' || environment === '') return null;
  // Dados externos têm limite (spec §11): os mesmos do aviso do pipeline.
  if (ref.length > NOTICE_BRANCH_MAX || environment.length > NOTICE_ENVIRONMENT_MAX) return null;
  if (SHA_PATTERN.test(ref) && sha.toLowerCase().startsWith(ref.toLowerCase())) return null;
  return { externalId: String(id), environment, branch: ref, commit: sha.toLowerCase() };
}

// O limite é o do aviso do pipeline; caractere de controle nunca é nome de branch.
const isBranchName = (branch: string) =>
  branch !== '' &&
  branch.length <= NOTICE_BRANCH_MAX &&
  [...branch].every((char) => {
    const code = char.charCodeAt(0);
    return code > 0x1f && code !== 0x7f;
  });

function toPullRequest(item: unknown): PullRequestInfo {
  if (!isRecord(item) || !isRecord(item.base)) throw new ProviderError('unavailable');
  const { state, merged_at: mergedAt, html_url: url } = item;
  const baseBranch = item.base.ref;
  if (
    (state !== 'open' && state !== 'closed') ||
    typeof baseBranch !== 'string' ||
    baseBranch === '' ||
    typeof url !== 'string'
  ) {
    throw new ProviderError('unavailable');
  }
  const merged = typeof mergedAt === 'string' && !Number.isNaN(Date.parse(mergedAt));
  return {
    state: state === 'open' ? 'open' : merged ? 'merged' : 'closed',
    baseBranch,
    mergedAt: merged ? new Date(mergedAt).toISOString() : null,
    url,
  };
}

export class GitHubCodeProvider implements CodeProvider {
  constructor(private readonly safeFetch: SafeFetch) {}

  private get(
    connection: ProviderConnection,
    path: string,
    signal?: AbortSignal,
  ): Promise<SafeResponse> {
    return this.safeFetch(apiBase(connection.baseUrl) + path, {
      headers: headersFor(connection.token),
      signal,
    });
  }

  async validateCredential(connection: ProviderConnection): Promise<CredentialCheck> {
    const response = await this.get(connection, '/user');
    if (response.status === 200) return 'ok';
    const reason = statusReason(response);
    // Outro status (erro do GitHub, resposta estranha): não é um veredito sobre o token.
    if (!reason) throw new ProviderError('unavailable');
    return reason;
  }

  async listRepositories(connection: ProviderConnection): Promise<RepositoryList> {
    const repositories: RepositoryRef[] = [];
    let complete = false;

    for (let page = 1; page <= MAX_PAGES; page += 1) {
      const query = new URLSearchParams({
        per_page: String(PAGE_SIZE),
        sort: 'full_name',
        affiliation: 'owner,collaborator,organization_member',
        page: String(page),
      });
      const response = await this.get(connection, `/user/repos?${query}`);
      if (response.status !== 200) throw new ProviderError(statusReason(response) ?? 'unavailable');

      const body = parseJson(response);
      if (!Array.isArray(body)) throw new ProviderError('unavailable');
      for (const item of body) {
        const repository = toRepository(item);
        if (repository) repositories.push(repository);
      }
      // O cabeçalho `Link` traz `rel="next"` enquanto houver mais páginas.
      if (!/rel="next"/.test(response.headers.link ?? '')) {
        complete = true;
        break;
      }
    }
    return { repositories, complete };
  }

  async listEnvironments(connection: ProviderConnection, repository: string): Promise<string[]> {
    // O caminho entra na URL: só o formato `dono/nome` passa, e cada parte é codificada.
    if (!isRepositoryPath(repository)) throw new ProviderError('unavailable');
    const [owner, name] = repository.split('/').map(encodeURIComponent) as [string, string];

    const response = await this.get(
      connection,
      `/repos/${owner}/${name}/environments?per_page=${PAGE_SIZE}`,
    );
    // 404 também é "este plano ou repositório não tem ambientes": sem ambientes para listar.
    if (response.status === 404) return [];
    if (response.status !== 200) throw new ProviderError(statusReason(response) ?? 'unavailable');

    const body = parseJson(response);
    if (!isRecord(body) || !Array.isArray(body.environments))
      throw new ProviderError('unavailable');
    return body.environments.flatMap((item: unknown) =>
      isRecord(item) && typeof item.name === 'string' && item.name !== '' ? [item.name] : [],
    );
  }

  async listDeployments(
    connection: ProviderConnection,
    repository: string,
    since: Date,
    signal?: AbortSignal,
  ): Promise<DeploymentInfo[]> {
    if (!isRepositoryPath(repository)) throw new ProviderError('unavailable');
    const [owner, name] = repository.split('/').map(encodeURIComponent) as [string, string];
    const base = `/repos/${owner}/${name}/deployments`;

    // Os mais novos vêm primeiro: a leitura para quando aparece um anterior ao corte.
    const recent: Omit<DeploymentInfo, 'deployedAt'>[] = [];
    let reachedCutoff = false;
    for (let page = 1; page <= DEPLOYMENTS_MAX_PAGES && !reachedCutoff; page += 1) {
      const query = `per_page=${DEPLOYMENTS_PAGE_SIZE}${page > 1 ? `&page=${page}` : ''}`;
      const response = await this.get(connection, `${base}?${query}`, signal);
      // 404: repositório sem deploys visíveis para este token.
      if (response.status === 404) return [];
      if (response.status !== 200) throw new ProviderError(statusReason(response) ?? 'unavailable');
      const body = parseJson(response);
      if (!Array.isArray(body)) throw new ProviderError('unavailable');

      for (const item of body) {
        const created = isRecord(item) ? Date.parse(String(item.created_at)) : Number.NaN;
        if (!Number.isNaN(created) && created < since.getTime()) {
          reachedCutoff = true;
          break;
        }
        const deployment = toDeployment(item);
        if (deployment) recent.push(deployment);
      }
      if (!/rel="next"/.test(response.headers.link ?? '')) break;
    }

    const found: DeploymentInfo[] = [];
    for (const deployment of recent.slice(0, DEPLOYMENTS_MAX)) {
      const deployedAt = await this.successTime(
        connection,
        `${base}/${deployment.externalId}`,
        signal,
      );
      if (deployedAt) found.push({ ...deployment, deployedAt });
    }
    return found;
  }

  async getPullRequest(
    connection: ProviderConnection,
    repository: string,
    branch: string,
    signal?: AbortSignal,
  ): Promise<PullRequestInfo | null> {
    // O repositório e a branch entram na URL: só o formato certo passa, e nada de caractere de
    // controle (a branch vem de dado externo).
    if (!isRepositoryPath(repository) || !isBranchName(branch)) {
      throw new ProviderError('unavailable');
    }
    const [owner, name] = repository.split('/') as [string, string];
    // `head` só acha PRs vindos de branch do próprio repositório (`dono:branch`): um fork com o
    // mesmo nome de branch não é confundido com ela. O mais novo primeiro, e só ele importa.
    const query = new URLSearchParams({
      head: `${owner}:${branch}`,
      state: 'all',
      sort: 'created',
      direction: 'desc',
      per_page: '1',
    });
    const response = await this.get(
      connection,
      `/repos/${encodeURIComponent(owner)}/${encodeURIComponent(name)}/pulls?${query}`,
      signal,
    );
    // 404: repositório fora do alcance do token. Sem PR visível; quem decide trata como dúvida.
    if (response.status === 404) return null;
    if (response.status !== 200) throw new ProviderError(statusReason(response) ?? 'unavailable');
    const body = parseJson(response);
    if (!Array.isArray(body)) throw new ProviderError('unavailable');
    if (body.length === 0) return null;
    return toPullRequest(body[0]);
  }

  // A hora do status mais recente do deploy, se ele for de sucesso; `null` nos demais casos.
  private async successTime(
    connection: ProviderConnection,
    path: string,
    signal?: AbortSignal,
  ): Promise<string | null> {
    const response = await this.get(connection, `${path}/statuses?per_page=1`, signal);
    // Sem permissão para ver este deploy: ele fica de fora e os outros seguem.
    if (response.status === 404) return null;
    if (response.status !== 200) throw new ProviderError(statusReason(response) ?? 'unavailable');
    const body = parseJson(response);
    if (!Array.isArray(body)) throw new ProviderError('unavailable');
    const latest: unknown = body[0];
    if (!isRecord(latest) || latest.state !== 'success') return null;
    const time = typeof latest.created_at === 'string' ? Date.parse(latest.created_at) : Number.NaN;
    return Number.isNaN(time) ? null : new Date(time).toISOString();
  }
}
