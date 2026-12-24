// O ticket que as branches de um ambiente indicam para gravar nele: usado na passagem de reservado
// para "em uso" (o "Usar" e a reserva que vence com um deploy sem resposta).
import { createTicketExtractor, ticketParaPreencher, ticketsDasBranches } from '@env/shared';

/** A chave a gravar, ou `null`: só com o ambiente sem ticket e as branches num único ticket. */
export function ticketFromBranches(
  ticket: { key: string | null; title: string | null; status: string | null },
  services: { name: string; branch: string | null; baseBranch: string }[],
  ticketRegex: string,
): string | null {
  return ticketParaPreencher(
    ticket,
    ticketsDasBranches(
      services.map((service) => ({
        nome: service.name,
        branch: service.branch,
        branchBase: service.baseBranch,
      })),
      createTicketExtractor(ticketRegex),
    ),
  );
}
