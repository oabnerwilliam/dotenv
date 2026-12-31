import { RefreshCw } from 'lucide-react';
import { ReleasedNames, UncheckedBanner } from '../../../components/env/RefreshOutcome';
import { Banner } from '../../../components/ui/Banner';
import { Button } from '../../../components/ui/Button';
import { useRefreshReadingButton } from '../hooks/useRefreshReadingButton';
import type { RefreshReadingProps } from '../utils/types';

/**
 * "Atualizar agora" de uma leitura (as duas abas): só o admin vê o botão; o membro lê que a leitura
 * também roda sozinha. Um pedido por vez, mesmo num clique duplo.
 */
export const RefreshReading = ({ refresh, summary }: RefreshReadingProps) => {
  const { isAdmin, isMember, done, update, failure } = useRefreshReadingButton({ refresh });

  if (isAdmin) {
    return (
      <div className="flex flex-col gap-3">
        <div className="flex flex-wrap items-center gap-3">
          <Button
            variant="accent"
            size="sm"
            icon={RefreshCw}
            spinning={refresh.isPending}
            disabled={refresh.isPending}
            onClick={update}
          >
            {refresh.isPending ? 'Atualizando…' : 'Atualizar agora'}
          </Button>
          <p role="status" className="text-[13px] text-fg-muted">
            {done && 'Leitura atualizada.'}
            {done && summary && summary.released.length > 0 && (
              <>
                {' '}
                <ReleasedNames names={summary.released} />
              </>
            )}
          </p>
        </div>
        {done && summary && <UncheckedBanner failed={summary.failed} />}
        {refresh.isError && (
          <Banner status="bloqueado" title="Não foi possível atualizar a leitura">
            {failure}
          </Banner>
        )}
      </div>
    );
  }
  if (isMember) {
    return (
      <p className="text-[13px] text-fg-muted">
        Só administradores atualizam a leitura na hora. Ela também roda sozinha.
      </p>
    );
  }
  return null;
};
