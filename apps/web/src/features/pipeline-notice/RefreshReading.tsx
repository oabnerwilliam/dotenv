import type { BoardRefresh } from '@env/shared';
import { RefreshCw } from 'lucide-react';
import { useRef, useState } from 'react';
import { ReleasedNames, UncheckedBanner } from '../../components/env/RefreshOutcome';
import { Banner } from '../../components/ui/Banner';
import { Button } from '../../components/ui/Button';
import { useMember } from '../../lib/auth';
import { displayError } from '../../lib/mutations';

type RefreshMutation = {
  isPending: boolean;
  isError: boolean;
  error: Error | null;
  mutate: (variables: undefined, options: { onSuccess: () => void; onSettled: () => void }) => void;
};

/**
 * "Atualizar agora" de uma leitura (as duas abas): só o admin vê o botão; o membro lê que a leitura
 * também roda sozinha. Um pedido por vez, mesmo num clique duplo.
 */
export function RefreshReading({
  refresh,
  summary,
}: {
  refresh: RefreshMutation;
  /** O que a última atualização liberou e não conferiu (só a aba Código). */
  summary?: BoardRefresh;
}) {
  const member = useMember();
  // Sem a sessão carregada (`member` vazio), não se afirma nada sobre o papel.
  const isAdmin = member?.role === 'admin';
  // Uma referência, e não `isPending`: vale já no segundo clique de um clique duplo.
  const locked = useRef(false);
  const [done, setDone] = useState(false);

  function update() {
    if (locked.current) return;
    locked.current = true;
    setDone(false);
    refresh.mutate(undefined, {
      onSuccess: () => setDone(true),
      onSettled: () => {
        locked.current = false;
      },
    });
  }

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
            {refresh.error && displayError(refresh.error).message}
          </Banner>
        )}
      </div>
    );
  }
  if (member) {
    return (
      <p className="text-[13px] text-fg-muted">
        Só administradores atualizam a leitura na hora. Ela também roda sozinha.
      </p>
    );
  }
  return null;
}
