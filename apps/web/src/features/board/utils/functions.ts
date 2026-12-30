import { envStatusSchema, type EnvironmentView, type EnvStatus, type TicketNotice } from '@env/shared';
import type { MouseEvent } from 'react';
import type { BoardColumn, Person } from './types';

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

/** O endereço sem `?acao`: o formulário de um ambiente não vai para outro nem sobrevive ao modal. */
export const withoutAcao = (search: string): string => {
  const params = new URLSearchParams(search);
  params.delete('acao');
  const text = params.toString();
  return text ? `?${text}` : '';
};

/** O endereço com `?acao=<ação>`, mantendo o resto (como o destaque). */
export const withAcao = (search: string, acao: string): string => {
  const params = new URLSearchParams(search);
  params.set('acao', acao);
  return `?${params.toString()}`;
};

/** As quatro colunas, na ordem dos status; os ambientes de cada uma, na ordem da API (por nome). */
export const toBoardColumns = (
  environments: EnvironmentView[],
  highlighted: EnvStatus | null,
): BoardColumn[] =>
  envStatusSchema.options.map((status) => ({
    status,
    environments: environments.filter((environment) => environment.status === status),
    highlight: highlighted ? (highlighted === status ? 'on' : 'off') : undefined,
  }));

/** O link do card de um ambiente, achado pelo `data-env` dentro da caixa do board. */
export const findCardLink = (box: HTMLElement | null, id: string | null) =>
  Array.from(box?.querySelectorAll<HTMLElement>('[data-env]') ?? []).find(
    (link) => link.dataset.env === id,
  );
