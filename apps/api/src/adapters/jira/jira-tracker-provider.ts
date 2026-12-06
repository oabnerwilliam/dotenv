// Adaptador de tarefas do Jira Cloud (`https://<site>.atlassian.net`). Só lê: nenhuma chamada
// escreve. Marca só aqui e no registro de provedores. Toda chamada passa pelo `safeFetch`.
//
// O Jira Cloud autentica com e-mail e token (Basic). A conexão guarda os dois num só campo, como
// `email:token`. Jira Data Center (token pessoal, outra busca) não é atendido por este adaptador.
import type { SafeFetch, SafeResponse } from '../../common/safe-fetch';
import {
  type CredentialCheck,
  ProviderError,
  type ProviderConnection,
  type TicketInfo,
  type TrackerProvider,
} from '../types';

const SEARCH_LIMIT = 20;
const FIELDS = 'summary,status,assignee';

// `ABC-12`: o formato que o Jira usa e o único que vai para um caminho de URL.
const ISSUE_KEY = /^[A-Za-z][A-Za-z0-9_]*-\d+$/;
const PROJECT_KEY = /^[A-Za-z][A-Za-z0-9_]*$/;

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

// O endereço do site (só `https://host`): o Jira Cloud não tem caminho, então caminho, consulta e
// âncora que sobrarem no cadastro não entram na chamada. Sem endereço não há para onde chamar.
function siteOf(connection: ProviderConnection): string {
  if (!connection.baseUrl) throw new ProviderError('unavailable');
  try {
    return new URL(connection.baseUrl).origin;
  } catch {
    throw new ProviderError('unavailable');
  }
}

// O que um status diz sobre a credencial. `null`: o Jira respondeu algo que não esperamos.
function statusReason(status: number): CredentialCheck | null {
  if (status === 401) return 'invalid_credential';
  if (status === 429) return 'rate_limited';
  if (status === 403 || status === 404) return 'no_access';
  return null;
}

function parseJson(response: SafeResponse): unknown {
  try {
    return JSON.parse(response.body);
  } catch {
    throw new ProviderError('unavailable');
  }
}

// O texto da busca vai entre aspas: `\` e `"` escapados para a pessoa não escrever JQL.
const quote = (text: string) => `"${text.replace(/[\\"]/g, '\\$&')}"`;

function toTicket(site: string, item: unknown): TicketInfo | null {
  if (!isRecord(item) || typeof item.key !== 'string' || !ISSUE_KEY.test(item.key)) return null;
  const fields = item.fields;
  if (!isRecord(fields) || typeof fields.summary !== 'string') return null;
  const status = isRecord(fields.status) ? fields.status.name : undefined;
  if (typeof status !== 'string' || status === '') return null;
  const assignee = isRecord(fields.assignee) ? fields.assignee.displayName : undefined;
  return {
    key: item.key,
    title: fields.summary,
    status,
    assignee: typeof assignee === 'string' && assignee !== '' ? assignee : null,
    url: `${site}/browse/${item.key}`,
  };
}

export class JiraTrackerProvider implements TrackerProvider {
  constructor(private readonly safeFetch: SafeFetch) {}

  // `null` quando o token não tem o formato `email:token`: nem chega a sair para a rede.
  private headers(token: string): Record<string, string> | null {
    const separator = token.indexOf(':');
    if (separator < 1 || separator === token.length - 1) return null;
    return {
      Authorization: `Basic ${Buffer.from(token).toString('base64')}`,
      Accept: 'application/json',
    };
  }

  private async get(connection: ProviderConnection, path: string): Promise<SafeResponse> {
    const site = siteOf(connection);
    const headers = this.headers(connection.token);
    if (!headers) throw new ProviderError('invalid_credential');
    return this.safeFetch(`${site}/rest/api/3${path}`, { headers });
  }

  async validateCredential(connection: ProviderConnection): Promise<CredentialCheck> {
    siteOf(connection);
    let response: SafeResponse;
    try {
      response = await this.get(connection, '/myself');
    } catch (error) {
      if (error instanceof ProviderError && error.reason === 'invalid_credential') return error.reason;
      throw error;
    }
    if (response.status === 200) {
      // Um site errado pode responder 200 com uma página: só vale a resposta de `/myself`.
      const body = parseJson(response);
      if (!isRecord(body) || typeof body.accountId !== 'string') {
        throw new ProviderError('unavailable');
      }
      return 'ok';
    }
    // Outro status (erro do Jira, resposta estranha): não é um veredito sobre o token.
    const reason = statusReason(response.status);
    if (!reason) throw new ProviderError('unavailable');
    return reason;
  }

  async searchTickets(connection: ProviderConnection, query: string): Promise<TicketInfo[]> {
    // Quebras de linha e tabulações viram espaço: a busca é de uma linha só.
    const text = query.replace(/\s+/g, ' ').trim();
    if (text === '') return [];
    const site = siteOf(connection);
    const condition = ISSUE_KEY.test(text)
      ? `issuekey = ${quote(text.toUpperCase())}`
      : `text ~ ${quote(text)}`;
    const params = new URLSearchParams({
      jql: `${condition} ORDER BY updated DESC`,
      maxResults: String(SEARCH_LIMIT),
      fields: FIELDS,
    });
    const response = await this.get(connection, `/search/jql?${params}`);
    // 400: o Jira recusou a sintaxe do texto (curingas e operadores soltos); sem resultados.
    if (response.status === 400) return [];
    if (response.status !== 200) throw new ProviderError(statusReason(response.status) ?? 'unavailable');
    const body = parseJson(response);
    if (!isRecord(body) || !Array.isArray(body.issues)) throw new ProviderError('unavailable');
    return body.issues.flatMap((item: unknown) => {
      const ticket = toTicket(site, item);
      return ticket ? [ticket] : [];
    });
  }

  async getTicket(connection: ProviderConnection, key: string): Promise<TicketInfo | null> {
    if (!ISSUE_KEY.test(key)) return null;
    const site = siteOf(connection);
    const response = await this.get(connection, `/issue/${key}?${new URLSearchParams({ fields: FIELDS })}`);
    // O Jira também responde 404 quando o token não pode ver o ticket.
    if (response.status === 404) return null;
    if (response.status !== 200) throw new ProviderError(statusReason(response.status) ?? 'unavailable');
    return toTicket(site, parseJson(response));
  }

  async listStatuses(connection: ProviderConnection, projectKey: string): Promise<string[]> {
    if (!PROJECT_KEY.test(projectKey)) throw new ProviderError('unavailable');
    const response = await this.get(connection, `/project/${projectKey}/statuses`);
    if (response.status !== 200) throw new ProviderError(statusReason(response.status) ?? 'unavailable');
    const body = parseJson(response);
    if (!Array.isArray(body)) throw new ProviderError('unavailable');

    // Cada tipo de ticket tem seus status; a lista do projeto é a união, sem repetir.
    const names = new Set<string>();
    for (const type of body) {
      if (!isRecord(type) || !Array.isArray(type.statuses)) continue;
      for (const status of type.statuses) {
        if (isRecord(status) && typeof status.name === 'string' && status.name !== '') {
          names.add(status.name);
        }
      }
    }
    return [...names];
  }
}
