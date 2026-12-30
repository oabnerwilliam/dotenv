import { EVENT_TYPE_LABEL, type EventType, eventTypeSchema } from '@env/shared';
import { Select } from '../../components/ui/Select';
import { useEnvironments } from '../settings/hooks/useEnvironments';
import { PERIODO_LABEL, PERIODOS, type Periodo } from './periodo';

// `*` não é um slug válido, então nunca colide com o de um ambiente.
const ALL = '*';

type HistoryFiltersProps = {
  ambiente: string | null;
  tipo: EventType | null;
  periodo: Periodo;
  onChange: (changes: {
    ambiente?: string | null;
    tipo?: EventType | null;
    periodo?: Periodo;
  }) => void;
};

/** Ambiente, tipo e período. Os valores moram no endereço (quem usa os grava lá). */
export function HistoryFilters({ ambiente, tipo, periodo, onChange }: HistoryFiltersProps) {
  const environments = useEnvironments();

  const environmentOptions = [
    { value: ALL, label: 'Todos' },
    ...(environments.data ?? []).map(({ slug, name }) => ({ value: slug, label: name })),
  ];
  // Um endereço com um ambiente que não está na lista (arquivado, por exemplo) continua
  // mostrando o filtro que vale.
  if (ambiente && !environmentOptions.some(({ value }) => value === ambiente)) {
    environmentOptions.push({ value: ambiente, label: ambiente });
  }

  return (
    <div data-fall="" className="grid grid-cols-1 gap-3 sm:grid-cols-[repeat(3,minmax(0,200px))]">
      <Select
        label="Ambiente"
        mono
        value={ambiente ?? ALL}
        options={environmentOptions}
        emptyText="Nenhum ambiente ativo."
        onValueChange={(value) => onChange({ ambiente: value === ALL ? null : value })}
      />
      <Select
        label="Tipo"
        value={tipo ?? ALL}
        options={[
          { value: ALL, label: 'Todos' },
          ...eventTypeSchema.options.map((type) => ({
            value: type,
            label: EVENT_TYPE_LABEL[type],
          })),
        ]}
        onValueChange={(value) => onChange({ tipo: value === ALL ? null : (value as EventType) })}
      />
      <Select
        label="Período"
        value={periodo}
        options={PERIODOS.map((value) => ({ value, label: PERIODO_LABEL[value] }))}
        onValueChange={(value) => onChange({ periodo: value as Periodo })}
      />
    </div>
  );
}
