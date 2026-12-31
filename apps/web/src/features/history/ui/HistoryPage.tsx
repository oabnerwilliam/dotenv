import { PageHeader } from '../../../app/layout/PageHeader';
import { HistoryBody } from '../components/HistoryBody';
import { HistoryFilters } from '../components/HistoryFilters';
import { useHistoryPage } from '../hooks/useHistoryPage';

/** O histórico do projeto, em `/p/:projeto/historico`. */
export const HistoryPage = () => {
  const { slug, filters, filtered, history, heading, changeFilters, clearFilters } =
    useHistoryPage();

  return (
    <div className="flex w-full max-w-[1100px] min-w-0 flex-col gap-5">
      <PageHeader path={`~/projetos/${slug}/historico`} title="Histórico" headingRef={heading} />
      <HistoryFilters {...filters} onChange={changeFilters} />
      <HistoryBody history={history} filtered={filtered} slug={slug} onClear={clearFilters} />
    </div>
  );
};
