import type { EnvironmentView, TicketNotice } from '@env/shared';

/** A branch do serviço principal: a referência da consistência. */
export const mainBranch = ({ services, mainServiceId }: EnvironmentView) =>
  services.find(({ serviceId }) => serviceId === mainServiceId)?.branch;

/** O começo da linha do card: quantos serviços estão fora, e em quantos tickets. */
export const ticketNoticeLead = ({ kind, tickets }: TicketNotice): string => {
  if (kind === 'several') return 'Serviços em tickets diferentes';
  const services = tickets.reduce((total, ticket) => total + ticket.services.length, 0);
  const noun = services === 1 ? 'Serviço' : 'Serviços';
  return `${noun} em ${tickets.length === 1 ? 'outro ticket' : 'outros tickets'}`;
};
