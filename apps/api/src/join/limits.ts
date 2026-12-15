// Limites de requisições por conta (`AccountThrottle`) do fluxo de entrada em equipes. Por minuto.

/** A busca por nome: o que mais permitiria varrer os nomes das equipes liberadas. */
export const SEARCH_BUCKET = { name: 'busca', limit: 20 } as const;

/** Convites, pedidos e a lista de convites. */
export const JOIN_BUCKET = { name: 'entrada', limit: 30 } as const;
