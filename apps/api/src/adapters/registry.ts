// Registro de provedores: mapeia o identificador da plataforma ao nome de exibição e ao adaptador.
// Junto com os adaptadores, é o único lugar do código que conhece nomes de marca (a varredura de
// `neutralidade.test.ts` ignora esta pasta). Plataforma nova = uma linha aqui, sem migração.
import type { ConnectionKind, ProviderInfo } from '@env/shared';
import type { JWTVerifyGetKey } from 'jose';
import type { SafeFetch } from '../common/safe-fetch';
import { GitHubCodeProvider } from './github/github-code-provider';
import { GitHubOidcVerifier } from './github/github-oidc-verifier';
import { JiraTrackerProvider } from './jira/jira-tracker-provider';
import {
  isCodeProvider,
  isTrackerProvider,
  type PipelineIdentityVerifier,
  type ProviderEntry,
} from './types';

// Sem o `safeFetch` não há adaptador: só o cadastro. Os testes unitários usam este.
export const DEFAULT_PROVIDERS: ProviderEntry[] = createProviders();

// Todo adaptador recebe o `safeFetch`: nenhum fala com a rede por conta própria. A exceção é o
// verificador de identidade do pipeline, que busca chaves públicas num endereço fixo da plataforma;
// `identityKeys` troca essas chaves nos testes.
export function createProviders(
  safeFetch?: SafeFetch,
  identityKeys?: JWTVerifyGetKey,
): ProviderEntry[] {
  return [
    {
      meta: {
        id: 'github',
        kind: 'code',
        displayName: 'GitHub',
        acceptsBaseUrl: true, // instalações próprias
        requiresBaseUrl: false,
        defaultTicketRegex: null,
        tokenHint: null,
      },
      adapter: safeFetch ? new GitHubCodeProvider(safeFetch) : undefined,
      identity: new GitHubOidcVerifier(identityKeys),
    },
    {
      meta: {
        id: 'jira',
        kind: 'tracker',
        displayName: 'Jira',
        acceptsBaseUrl: true,
        requiresBaseUrl: true, // um site por empresa
        defaultTicketRegex: String.raw`[A-Z]+-\d+`,
        tokenHint: 'Jira Cloud: informe o e-mail da conta e o token de API separados por dois-pontos (email:token). O token tem as permissões da conta.',
      },
      adapter: safeFetch ? new JiraTrackerProvider(safeFetch) : undefined,
    },
  ];
}

export class ProviderRegistry {
  private readonly byId: Map<string, ProviderEntry>;

  constructor(private readonly entries: ProviderEntry[] = DEFAULT_PROVIDERS) {
    this.byId = new Map(entries.map((entry) => [entry.meta.id, entry]));
  }

  list(): ProviderInfo[] {
    return this.entries.map((entry) => ({ ...entry.meta, canTest: !!entry.adapter }));
  }

  // As plataformas de código que já têm adaptador: só nelas há o que ler.
  readableCodeProviderIds(): string[] {
    return this.entries
      .filter((entry) => entry.meta.kind === 'code' && isCodeProvider(entry.adapter))
      .map((entry) => entry.meta.id);
  }

  // As plataformas de tarefas cujo adaptador busca e lê tickets: as que a busca e a consulta
  // periódica de tickets atendem.
  readableTrackerProviderIds(): string[] {
    return this.entries
      .filter((entry) => entry.meta.kind === 'tracker' && isTrackerProvider(entry.adapter))
      .map((entry) => entry.meta.id);
  }

  // As plataformas que provam a identidade de um pipeline (aviso sem token), com o nome de exibição.
  identityVerifiers(): { id: string; label: string; verifier: PipelineIdentityVerifier }[] {
    return this.entries.flatMap((entry) =>
      entry.identity
        ? [{ id: entry.meta.id, label: entry.meta.displayName, verifier: entry.identity }]
        : [],
    );
  }

  get(id: string, kind?: ConnectionKind): ProviderEntry | undefined {
    const entry = this.byId.get(id);
    return entry && (!kind || entry.meta.kind === kind) ? entry : undefined;
  }
}
