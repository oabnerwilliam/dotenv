import type { ReceivedInvite } from '@env/shared';
import { Check } from 'lucide-react';
import type { RefObject } from 'react';
import { Banner } from '../../components/ui/Banner';
import { Button } from '../../components/ui/Button';
import { RetryButton } from '../../components/ui/RetryButton';
import { Skeleton } from '../../components/ui/Skeleton';
import { formatDate } from '../../lib/formatDate';
import { displayError } from '../../lib/mutations';
import { TERMO_EQUIPE } from '../../lib/termos';
import { useRescueFocus } from '../../lib/useRescueFocus';
import { ROLE_LABEL } from '../members/utils/constants';
import { useAcceptInvite, useDeclineInvite } from './useJoinMutations';
import { useReceivedInvites } from './useReceivedInvites';

/**
 * Os convites recebidos: a pessoa só entra se aceitar. Cada convite mostra a equipe, o endereço e
 * quem convidou, porque os nomes de equipe não são únicos e qualquer admin convida qualquer e-mail.
 */
export function ReceivedInvites({
  email,
  canSearch,
  headingRef,
}: {
  email: string;
  /** A busca está na tela (sem pedido pendente): o texto do vazio pode apontar para ela. */
  canSearch: boolean;
  headingRef: RefObject<HTMLHeadingElement | null>;
}) {
  const query = useReceivedInvites();
  // Aceitar ou recusar tira a linha da tela: o foco vai ao título da seção, não ao `body`.
  const rescue = useRescueFocus(() => headingRef.current);
  const invites = query.data;

  return (
    <section aria-labelledby="h-convites" className="flex min-w-0 flex-col gap-3" {...rescue}>
      <h2 id="h-convites" ref={headingRef} tabIndex={-1} className="text-[17px] font-semibold">
        Convites recebidos
      </h2>
      {!invites && !query.failedToLoad && (
        <div role="status" aria-busy="true" className="flex flex-col gap-3">
          <span className="sr-only">Carregando convites</span>
          <Skeleton className="h-19 w-full" />
          <Skeleton className="h-19 w-full" />
        </div>
      )}
      {!invites && query.failedToLoad && (
        <Banner
          status="bloqueado"
          title="Não foi possível carregar os convites"
          actions={<RetryButton retrying={query.isFetching} onRetry={() => void query.refetch()} />}
        >
          Confira a conexão e tente de novo.
        </Banner>
      )}
      {invites && invites.length === 0 && (
        <p className="border-t border-line-subtle pt-3 text-sm leading-normal text-fg-muted">
          Nenhum convite para este e-mail. Peça a um admin para convidá-lo
          {canSearch ? ` ou procure a ${TERMO_EQUIPE} abaixo` : ''}.
        </p>
      )}
      {invites && invites.length > 0 && (
        <>
          <p className="text-sm leading-relaxed text-fg-soft">
            Convites para <span className="font-mono wrap-anywhere">{email}</span>. Você só entra se
            aceitar.
          </p>
          <ul aria-labelledby="h-convites" className="flex flex-col gap-2.5">
            {invites.map((invite) => (
              <InviteItem key={invite.id} invite={invite} />
            ))}
          </ul>
        </>
      )}
    </section>
  );
}

function InviteItem({ invite }: { invite: ReceivedInvite }) {
  const accept = useAcceptInvite(invite.id);
  const decline = useDeclineInvite(invite.id);
  // Aceitar e recusar não andam juntos; o desativado é só `aria-disabled`, para o foco ficar.
  const busy = accept.isPending || accept.isSuccess || decline.isPending;
  const failure = accept.error ?? decline.error;

  return (
    <li className="flex min-w-0 flex-col gap-3 rounded-md border border-line bg-surface p-4">
      <div className="flex flex-wrap items-center gap-x-4 gap-y-3">
        <div className="flex min-w-0 flex-1 basis-60 flex-col gap-1">
          <p className="text-[15px] font-semibold wrap-anywhere">{invite.team.name}</p>
          <p className="text-[13px] leading-normal wrap-anywhere text-fg-muted">
            <span className="font-mono">{invite.team.slug}</span> · como {ROLE_LABEL[invite.role]}
          </p>
          <p className="text-[13px] leading-normal wrap-anywhere text-fg-muted">
            Convidado por {invite.invitedBy.name} ({invite.invitedBy.email}) em{' '}
            <time dateTime={invite.createdAt}>{formatDate(invite.createdAt)}</time>
          </p>
        </div>
        <div className="flex w-full flex-wrap gap-2 sm:w-auto">
          <Button
            variant="accent"
            size="sm"
            aria-disabled={busy}
            aria-label={`Aceitar o convite da equipe ${invite.team.name} (${invite.team.slug})`}
            className="max-sm:flex-1"
            onClick={() => {
              if (!busy) accept.mutate();
            }}
          >
            <Check aria-hidden="true" size={16} strokeWidth={1.8} />
            Aceitar
          </Button>
          <Button
            variant="ghost"
            size="sm"
            aria-disabled={busy}
            aria-label={`Recusar o convite da equipe ${invite.team.name} (${invite.team.slug})`}
            className="max-sm:flex-1"
            onClick={() => {
              if (!busy) decline.mutate();
            }}
          >
            Recusar
          </Button>
        </div>
      </div>
      {failure && (
        <p role="alert" className="text-[13.5px] leading-normal text-bloqueado">
          {displayError(failure).message}
        </p>
      )}
    </li>
  );
}
