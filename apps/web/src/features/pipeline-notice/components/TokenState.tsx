import { dataHora, tempoRelativo } from '../../../lib/tempo';
import type { TokenStateProps } from '../utils/types';

export const TokenState = ({ token }: TokenStateProps) => {
  const now = new Date();
  if (!token.exists) {
    return (
      <span className="text-[13px] text-fg-muted">
        Nenhum token gerado. O pipeline ainda não consegue avisar.
      </span>
    );
  }
  const created = token.createdAt ? new Date(token.createdAt) : null;
  const used = token.lastUsedAt ? new Date(token.lastUsedAt) : null;
  return (
    <span className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
      <span className="font-mono">{token.prefix}…</span>
      <span className="text-[13px] text-fg-muted">
        {created && <>gerado em {dataHora(created, now)} · </>}
        {used ? <>usado {tempoRelativo(used, now)}</> : 'ainda não usado'}
      </span>
    </span>
  );
};
