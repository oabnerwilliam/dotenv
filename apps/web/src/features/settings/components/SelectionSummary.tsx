import type { SelectionSummaryProps } from '../utils/types';

/** O que a lista tem de novo e quantas vagas restam, em região `status` para o leitor de tela. */
export const SelectionSummary = ({ selected, total, vacancies, noun }: SelectionSummaryProps) => {
  const over = selected - vacancies;

  return (
    <div className="flex flex-col gap-1.5">
      <p role="status" className="flex flex-wrap justify-between gap-x-4 text-[13px] text-fg-soft">
        <span>
          {selected} de {total} selecionados
        </span>
        <span>{vacancies === 1 ? 'Resta 1 vaga' : `Restam ${vacancies} vagas`}</span>
      </p>
      {over > 0 && (
        <p className="text-[13px] text-uso">
          O projeto não comporta tantos {noun}. Desmarque {over}.
        </p>
      )}
    </div>
  );
};
