import { Select } from '../../../components/ui/Select';
import { useHistoryFilters } from '../hooks/useHistoryFilters';
import { ALL, PERIOD_OPTIONS, TYPE_OPTIONS } from '../utils/constants';
import type { HistoryFiltersProps } from '../utils/types';

/** Ambiente, tipo e período. Os valores moram no endereço (quem usa os grava lá). */
export const HistoryFilters = ({ ambiente, tipo, periodo, onChange }: HistoryFiltersProps) => {
  const { environmentOptions, changeEnvironment, changeType, changePeriod } = useHistoryFilters({
    ambiente,
    onChange,
  });

  return (
    <div data-fall="" className="grid grid-cols-1 gap-3 sm:grid-cols-[repeat(3,minmax(0,200px))]">
      <Select
        label="Ambiente"
        mono
        value={ambiente ?? ALL}
        options={environmentOptions}
        emptyText="Nenhum ambiente ativo."
        onValueChange={changeEnvironment}
      />
      <Select label="Tipo" value={tipo ?? ALL} options={TYPE_OPTIONS} onValueChange={changeType} />
      <Select
        label="Período"
        value={periodo}
        options={PERIOD_OPTIONS}
        onValueChange={changePeriod}
      />
    </div>
  );
};
