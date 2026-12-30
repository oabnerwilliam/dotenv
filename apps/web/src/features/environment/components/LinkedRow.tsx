import type { LinkedRowProps } from '../utils/types';
import { OriginTag } from './OriginTag';

/** Uma linha de "Ligado a". */
export const LinkedRow = ({ label, origin, note, children }: LinkedRowProps) => (
  // `contents`: o par entra direto na grade do `dl`.
  <div className="group contents">
    <dt className="text-[13px] text-fg-muted">{label}:</dt>
    <dd className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1.5 text-[15px] wrap-anywhere max-md:mb-3 max-md:group-last:mb-0 md:min-h-11">
      {children}
      {origin && (
        <>
          {' '}
          {/* A origem é do valor gravado: some enquanto se escreve outro. */}
          <span className="[[data-inline-editor]~&]:hidden">
            <OriginTag origin={origin} />
          </span>
        </>
      )}
      {note && <span className="w-full text-[12.5px] text-fg-muted">{note}</span>}
    </dd>
  </div>
);
