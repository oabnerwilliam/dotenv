import { NotInformed } from '../../../components/ui/NotInformed';
import type { DetailsRowProps } from '../utils/types';
import { OriginTag } from './OriginTag';

/** Uma linha da caixa "Detalhes". */
export const DetailsRow = ({ label, value, origin, children }: DetailsRowProps) => (
  // Com o editor aberto, o nome fica em cima e o campo ocupa a largura toda.
  <div className="group/row grid min-h-13 grid-cols-[96px_minmax(0,1fr)] content-center items-center gap-x-2.5 gap-y-1.5 border-t border-line-subtle py-1.5 first:border-t-0 has-[[data-inline-editor]]:grid-cols-1 has-[[data-inline-editor]]:py-3">
    <dt className="text-[13px] text-fg-muted">{label}</dt>
    <dd className="flex min-w-0 items-center gap-2.5 text-sm wrap-anywhere">
      {value ? (
        <>
          {value}
          {origin && (
            // A origem é do valor gravado: some enquanto se escreve outro.
            <span className="ml-auto group-has-[[data-inline-editor]]/row:hidden">
              <OriginTag origin={origin} />
            </span>
          )}
        </>
      ) : (
        <NotInformed />
      )}
    </dd>
    {children}
  </div>
);
