// O ticket que as branches de um ambiente indicam (fase 2, história 19). Um deploy numa branch
// com ticket preenche o ticket do ambiente **só quando ele está vazio**; quando o ambiente já tem
// outro ticket, ou os serviços estão em tickets diferentes, a tela avisa. Regra pura, sem banco.
import { z } from 'zod';
import { BRANCH_MAX } from './consistency';
import type { EnvStatus } from './status';

/** Um ticket encontrado nas branches e os serviços que estão nele, na ordem dos serviços. */
export interface BranchTicket {
  key: string;
  services: string[];
}

/** O ticket gravado no ambiente. */
interface TicketDoAmbiente {
  key: string | null;
  title: string | null;
  status: string | null;
}

const branchTicketSchema = z.object({ key: z.string(), services: z.array(z.string()) });

// `other`: o ambiente tem ticket e algum serviço está em outro (só os outros vêm na lista).
// `several`: o ambiente está sem ticket e os serviços estão em tickets diferentes (todos vêm).
export const ticketNoticeSchema = z.object({
  kind: z.enum(['other', 'several']),
  tickets: z.array(branchTicketSchema),
});

export type TicketNotice = z.infer<typeof ticketNoticeSchema>;

/**
 * Os tickets das branches visíveis dos serviços, cada um com os serviços que estão nele. Como na
 * consistência, o serviço na própria branch base é neutro, e uma branch longa demais não é lida.
 * `extrair` é o extrator do padrão do projeto (`createTicketExtractor`), que devolve maiúsculas.
 */
export function ticketsDasBranches(
  servicos: { nome: string; branch: string | null; branchBase: string }[],
  extrair: (texto: string) => string | null,
): BranchTicket[] {
  const found = new Map<string, string[]>();
  for (const { nome, branch, branchBase } of servicos) {
    if (!branch || branch === branchBase || branch.length > BRANCH_MAX) continue;
    const key = extrair(branch);
    if (!key) continue;
    found.set(key, [...(found.get(key) ?? []), nome]);
  }
  // O `Map` guarda a ordem de inserção: o ticket do primeiro serviço vem primeiro.
  return [...found].map(([key, services]) => ({ key, services }));
}

// Vazio é sem chave, sem título e sem status: qualquer um deles digitado sozinho também é um
// ticket a proteger (a tela o mostra como ticket).
const vazio = (ticket: TicketDoAmbiente) => !ticket.key && !ticket.title && !ticket.status;

/** A chave a gravar no ambiente: só com ele vazio e as branches num único ticket. */
export function ticketParaPreencher(
  ticket: TicketDoAmbiente,
  tickets: BranchTicket[],
): string | null {
  return vazio(ticket) && tickets.length === 1 ? tickets[0]!.key : null;
}

/**
 * O deploy preenche o ticket de um ambiente neste status exibido? Livre quer dizer que ninguém está
 * usando (Liberar já apaga ticket, Dev e QA), então um deploy antigo lido de novo não o preenche.
 */
export const deployPreencheTicket = (status: EnvStatus): boolean => status !== 'livre';

/** O aviso da tela: outro ticket nas branches, ou vários com o ambiente vazio. */
export function avisoDeTicket(
  ticket: TicketDoAmbiente,
  tickets: BranchTicket[],
): TicketNotice | null {
  if (vazio(ticket)) return tickets.length > 1 ? { kind: 'several', tickets } : null;
  // Só com título não há chave para comparar.
  if (!ticket.key) return null;
  const key = ticket.key.toUpperCase();
  const others = tickets.filter((found) => found.key !== key);
  return others.length > 0 ? { kind: 'other', tickets: others } : null;
}
