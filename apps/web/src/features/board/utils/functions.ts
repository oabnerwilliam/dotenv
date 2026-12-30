import type { EnvironmentView, EnvStatus, TicketNotice } from '@env/shared';
import type { MouseEvent } from 'react';
import type { Person } from './types';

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

/** Quem está no ambiente, na ordem do card; sem a pessoa, o papel não aparece. */
export const envPeople = ({ dev, qa }: EnvironmentView): Person[] => {
  const roles = [
    { role: 'Dev', person: dev },
    { role: 'QA', person: qa },
  ] as const;
  return roles.flatMap(({ role, person }) => (person ? [{ role, name: person.name }] : []));
};

/**
 * Segunda ativação antes de o modal cobrir o card (clique duplo, Enter repetido): o `Link` ainda
 * compara com o endereço anterior e empilharia outra entrada igual. O `window.location` já mudou.
 */
export const ignoreRepeatedActivation = (event: MouseEvent<HTMLAnchorElement>) => {
  if (window.location.pathname === event.currentTarget.pathname) event.preventDefault();
};

/** Rola a caixa das colunas até a do status, sem mover o foco nem a página. */
export const revealColumn = (box: HTMLElement, status: EnvStatus) => {
  const column = box.querySelector(`section[data-status="${status}"]`);
  if (!column) return;
  const visible = box.getBoundingClientRect();
  const target = column.getBoundingClientRect();
  // Quanto falta de cada lado. Numa coluna mais larga que a caixa, vale o começo dela.
  if (target.left < visible.left) box.scrollLeft += target.left - visible.left;
  else if (target.right > visible.right) {
    box.scrollLeft += Math.min(target.right - visible.right, target.left - visible.left);
  }
};
