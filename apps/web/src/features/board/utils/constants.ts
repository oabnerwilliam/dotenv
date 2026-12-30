import type { EnvStatus, TicketNotice } from '@env/shared';

/** Título do aviso no modal. */
export const TICKET_NOTICE_TITLE: Record<TicketNotice['kind'], string> = {
  other: 'Deploy em outro ticket',
  several: 'Ticket não preenchido',
};

/** Vai no `state` da navegação: fechar o modal aberto por um card é voltar no histórico. */
export const FROM_CARD = { fromCard: true };

export const COLUMN_TITLES: Record<EnvStatus, string> = {
  livre: 'Livres',
  reservado: 'Reservados',
  uso: 'Em uso',
  bloqueado: 'Bloqueados',
};

/** Quantos cards em esqueleto cada coluna mostra. */
export const SKELETON_COUNTS: Record<EnvStatus, number> = {
  livre: 2,
  reservado: 1,
  uso: 2,
  bloqueado: 1,
};

/** De quanto em quanto tempo o board é buscado de novo, com a aba visível. */
export const REFRESH_MS = 30_000;
