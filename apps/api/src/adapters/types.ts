// As duas portas do núcleo para as plataformas (spec da fase 2, §5.1). Cada plataforma é um
// adaptador que implementa a que lhe cabe; o núcleo nunca conhece o nome de uma marca.
//
// Hoje só há `validateCredential`. Ler repositórios, deploys, tickets e status entram com os
// primeiros adaptadores reais (histórias 04 e 05), quando os formatos puderem ser conferidos
// contra uma plataforma de verdade, em vez de adivinhados aqui.
import type { ConnectionKind, ConnectionState } from '@env/shared';

// O que um adaptador precisa para falar com a plataforma. O token já vem aberto (decifrado).
export interface ProviderConnection {
  baseUrl: string | null;
  token: string;
}

// Resultado de validar a credencial: tudo menos `unchecked`.
export type CredentialCheck = Exclude<ConnectionState, 'unchecked'>;

interface ProviderAdapter {
  // Confere se o token funciona, sem escrever nada na plataforma.
  validateCredential(connection: ProviderConnection): Promise<CredentialCheck>;
}

export type CodeProvider = ProviderAdapter;
export type TrackerProvider = ProviderAdapter;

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
