import { useJoinRequests } from './useJoinRequests';

/** Quantos pedidos esperam, para o selo do menu. Zero enquanto não souber (ou se não for admin). */
export const usePendingRequestCount = (): number => useJoinRequests().data?.length ?? 0;
