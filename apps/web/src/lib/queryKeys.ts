// Chaves do React Query: um lugar só, para consulta e invalidação usarem a mesma.
export const queryKeys = {
  health: ['health'] as const,
  // Com o id da pessoa na chave, a resposta de uma nunca é mostrada para outra.
  me: (userId: string | null) => ['me', userId] as const,
  projects: (userId: string | null) => ['projects', userId] as const,
  members: (userId: string | null) => ['members', userId] as const,
  // Entrar em equipe (fase 4, 01c): convites da pessoa, busca por nome e pedidos que o admin decide.
  receivedInvites: (userId: string | null) => ['received-invites', userId] as const,
  teamSearch: (userId: string | null, text: string) => ['team-search', userId, text] as const,
  joinRequests: (userId: string | null) => ['join-requests', userId] as const,
  connections: (userId: string | null) => ['connections', userId] as const,
  // As plataformas que o .env sabe ler: iguais para todos, mas a chave leva a pessoa como as demais.
  providers: (userId: string | null) => ['connection-providers', userId] as const,
  // As configurações são de um projeto: o slug separa o cache de cada um.
  services: (userId: string | null, slug: string) => ['services', userId, slug] as const,
  environments: (userId: string | null, slug: string) => ['environments', userId, slug] as const,
  rules: (userId: string | null, slug: string) => ['rules', userId, slug] as const,
  projectConnections: (userId: string | null, slug: string) =>
    ['project-connections', userId, slug] as const,
  repositories: (userId: string | null, slug: string) => ['repositories', userId, slug] as const,
  ticketSearch: (userId: string | null, slug: string, query: string) =>
    ['ticket-search', userId, slug, query] as const,
  importEnvironments: (userId: string | null, slug: string) =>
    ['import-environments', userId, slug] as const,
  pipelineNotice: (userId: string | null, slug: string) =>
    ['pipeline-notice', userId, slug] as const,
  // Sob a raiz do aviso do pipeline: quem invalida o painel invalida também as páginas.
  deployObservations: (userId: string | null, slug: string, page: number) =>
    ['pipeline-notice', userId, slug, 'observations', page] as const,
  ticketReading: (userId: string | null, slug: string) => ['ticket-reading', userId, slug] as const,
  // Os filtros fazem parte da chave: cada combinação tem a sua lista.
  history: (
    userId: string | null,
    slug: string,
    filters: { ambiente: string | null; tipo: string | null; periodo: string },
  ) => ['history', userId, slug, filters] as const,
  board: (userId: string | null, slug: string) => ['board', userId, slug] as const,
};
