// Os números que uma paginação mostra: a primeira, a última, a atual e uma de cada lado, com
// reticências (`gap`) onde pula. Com até 7 páginas, todas.
const ALL_PAGES_UP_TO = 7;

export type PageWindowItem = number | 'gap';

export function pageWindow(current: number, pages: number): PageWindowItem[] {
  if (pages <= ALL_PAGES_UP_TO) return Array.from({ length: pages }, (_, i) => i + 1);
  const shown = [1, current - 1, current, current + 1, pages]
    .filter((page) => page >= 1 && page <= pages)
    .sort((a, b) => a - b);
  const items: PageWindowItem[] = [];
  let last = 0;
  for (const page of shown) {
    if (page === last) continue;
    // Um salto de uma página só mostra o número: reticências ocupariam o mesmo lugar.
    if (page - last === 2) items.push(last + 1);
    else if (page - last > 2) items.push('gap');
    items.push(page);
    last = page;
  }
  return items;
}
