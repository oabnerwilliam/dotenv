// Registro de provedores: mapeia o identificador da plataforma ao nome de exibição e ao adaptador.
// Junto com os adaptadores, é o único lugar do código que conhece nomes de marca (a varredura de
// `neutralidade.test.ts` ignora esta pasta). Plataforma nova = uma linha aqui, sem migração.
import type { ConnectionKind } from '@env/shared';
import type { ProviderEntry } from './types';

export const DEFAULT_PROVIDERS: ProviderEntry[] = [
  {
    meta: {
      id: 'github',
      kind: 'code',
      displayName: 'GitHub',
      acceptsBaseUrl: true, // instalações próprias
      requiresBaseUrl: false,
      defaultTicketRegex: null,
    },
  },
  {
    meta: {
      id: 'jira',
      kind: 'tracker',
      displayName: 'Jira',
      acceptsBaseUrl: true,
      requiresBaseUrl: true, // um site por empresa
      defaultTicketRegex: String.raw`[A-Z]+-\d+`,
    },
  },
];

export class ProviderRegistry {
  private readonly byId: Map<string, ProviderEntry>;

  constructor(private readonly entries: ProviderEntry[] = DEFAULT_PROVIDERS) {
    this.byId = new Map(entries.map((entry) => [entry.meta.id, entry]));
  }

  list(): ProviderEntry['meta'][] {
    return this.entries.map((entry) => entry.meta);
  }

  get(id: string, kind?: ConnectionKind): ProviderEntry | undefined {
    const entry = this.byId.get(id);
    return entry && (!kind || entry.meta.kind === kind) ? entry : undefined;
  }
}
