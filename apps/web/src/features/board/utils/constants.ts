import type { TicketNotice } from '@env/shared';

/** Título do aviso no modal. */
export const TICKET_NOTICE_TITLE: Record<TicketNotice['kind'], string> = {
  other: 'Deploy em outro ticket',
  several: 'Ticket não preenchido',
};
