import type { ObservationPage } from '@env/shared';

/** "Mostrando 6–10 de 47 deploys"; com um só na página, sem a faixa. */
export const rangeText = ({ page, pageSize, total, items }: ObservationPage): string => {
  const first = (page - 1) * pageSize + 1;
  const last = first + items.length - 1;
  const range = last > first ? `${first}–${last}` : `${first}`;
  return `Mostrando ${range} de ${total} ${total === 1 ? 'deploy' : 'deploys'}`;
};
