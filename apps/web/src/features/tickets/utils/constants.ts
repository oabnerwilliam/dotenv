import type { TrackerTicket } from '@env/shared';

export const WAIT_MS = 300;

// A mesma lista vazia a cada render: quem compara a lista por identidade não vê "lista nova".
export const NONE: TrackerTicket[] = [];

export const SEARCH_MIN = 2;
