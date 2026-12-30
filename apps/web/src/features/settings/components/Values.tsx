// Em painel estreito, cada linha das listas de cadastro empilha nome, valores com rótulo e ações;
// as colunas ficam com cada painel, por consulta de contêiner.
import type { ValuesProps } from '../utils/types';

export const Values = ({ items, contents, labelClass }: ValuesProps) => (
  <dl className={`flex w-full flex-col gap-1.5 ${contents}`}>
    {items.map(({ label, content }) => (
      <div
        key={label}
        className={`grid grid-cols-[120px_minmax(0,1fr)] items-baseline gap-3 ${contents}`}
      >
        <dt className={`text-xs text-fg-muted ${labelClass}`}>{label}</dt>
        <dd className="min-w-0 text-[13px] wrap-anywhere text-fg-soft">{content}</dd>
      </div>
    ))}
  </dl>
);
