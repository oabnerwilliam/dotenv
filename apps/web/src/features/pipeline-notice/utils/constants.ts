import type { DeployReadingReason } from '@env/shared';

export const ROW_CLASS =
  'grid min-h-[52px] items-center gap-1 border-t border-line-subtle py-2 md:grid-cols-[120px_minmax(0,1fr)] md:gap-3';

/** Quanto tempo o "Copiado." fica na tela. */
export const FEEDBACK_MS = 4000;

// Do tamanho de uma página cheia, para a lista não empurrar o resto quando chegar.
export const SKELETON_ROWS = [0, 1, 2, 3, 4];

// O que cada motivo de falha quer dizer, em palavras de quem usa a tela.
export const DEPLOY_REASON_TEXT: Record<DeployReadingReason, string> = {
  invalid_credential: 'A plataforma recusou o token da conexão.',
  no_access: 'O token não tem acesso a este repositório.',
  rate_limited: 'A plataforma atingiu o limite de requisições.',
  unavailable: 'Não foi possível falar com a plataforma.',
};

// O que cada motivo de falha quer dizer na leitura de tarefas, em palavras de quem usa a tela.
export const TICKET_REASON_TEXT: Record<DeployReadingReason, string> = {
  invalid_credential: 'O gerenciador de tarefas recusou o token da conexão.',
  no_access: 'O token não tem acesso aos tickets deste projeto.',
  rate_limited: 'O gerenciador de tarefas atingiu o limite de requisições.',
  unavailable: 'Não foi possível falar com o gerenciador de tarefas.',
};
