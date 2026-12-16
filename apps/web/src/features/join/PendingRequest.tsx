import type { OwnJoinRequest } from '@env/shared';
import { X } from 'lucide-react';
import { Banner } from '../../components/ui/Banner';
import { Button } from '../../components/ui/Button';
import { formatDate } from '../../lib/formatDate';
import { displayError } from '../../lib/mutations';
import { useCancelJoinRequest } from './useJoinMutations';

/** O pedido de entrada que espera um admin. Dá para cancelar e pedir de novo na hora. */
export function PendingRequest({ request }: { request: OwnJoinRequest }) {
  const cancel = useCancelJoinRequest(request.id);
  const busy = cancel.isPending || cancel.isSuccess;

  return (
    <section aria-labelledby="h-pedido" className="flex min-w-0 flex-col gap-3">
      <h2 id="h-pedido" className="text-[17px] font-semibold">
        Pedido enviado
      </h2>
      <div className="flex flex-wrap items-center gap-x-4 gap-y-3 rounded-md border border-accent/35 bg-accent/6 p-4">
        <div className="flex min-w-0 flex-1 basis-60 flex-col gap-1">
          <p className="text-[15px] font-semibold wrap-anywhere">{request.team.name}</p>
          <p className="text-[13.5px] leading-normal wrap-anywhere text-fg-soft">
            <span className="font-mono">{request.team.slug}</span> · pedido em{' '}
            <time dateTime={request.createdAt}>{formatDate(request.createdAt)}</time>. Um admin
            precisa aprovar; você não recebe e-mail, então volte aqui depois.
          </p>
        </div>
        <Button
          variant="orange"
          size="sm"
          aria-disabled={busy}
          className="max-sm:w-full"
          onClick={() => {
            if (!busy) cancel.mutate();
          }}
        >
          <X aria-hidden="true" size={16} strokeWidth={1.8} />
          Cancelar pedido
        </Button>
      </div>
      {cancel.error && (
        <Banner status="bloqueado" title="Não foi possível cancelar o pedido">
          {displayError(cancel.error).message}
        </Banner>
      )}
    </section>
  );
}
