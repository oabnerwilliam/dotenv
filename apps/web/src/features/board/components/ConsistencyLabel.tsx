// O resumo de consistência de branches, no card e no modal. A conta vem pronta da API
// (`analisarBranches`); aqui só se escolhem as palavras.
import { Check, TriangleAlert } from 'lucide-react';
import { NameList } from './NameList';
import type { ConsistencyLabelProps } from '../utils/types';

export const ConsistencyLabel = ({ consistency, full = false }: ConsistencyLabelProps) => {
  const { total, alinhados, divergentes } = consistency;
  const diverges = divergentes.length > 0;
  const Icon = diverges ? TriangleAlert : Check;
  // No card cabem dois nomes; com três ou mais, um nome e a contagem do resto.
  const max = full ? divergentes.length : divergentes.length > 2 ? 1 : 2;

  return (
    <span
      className={`inline-flex items-start gap-1.5 text-[13px] ${diverges ? 'text-bloqueado' : 'text-livre'}`}
    >
      <Icon aria-hidden="true" size={15} strokeWidth={1.8} className="mt-0.5 shrink-0" />
      <span className="min-w-0 wrap-anywhere">
        {alinhados}/{total}
        {diverges ? (
          <>
            {' · '}
            <NameList list={divergentes} max={max} />{' '}
            {divergentes.length === 1 ? 'diverge' : 'divergem'}
          </>
        ) : total === 1 ? (
          ' alinhado'
        ) : (
          ' alinhados'
        )}
      </span>
    </span>
  );
};
