import { Banner } from '../../../components/ui/Banner';
import { RetryButton } from '../../../components/ui/RetryButton';
import { Skeleton } from '../../../components/ui/Skeleton';
import { TERMO_EQUIPE } from '../../../lib/termos';
import { useReceivedInvitesSection } from '../hooks/useReceivedInvitesSection';
import type { ReceivedInvitesProps } from '../utils/types';
import { ReceivedInviteItem } from './ReceivedInviteItem';

/**
 * Os convites recebidos: a pessoa só entra se aceitar. Cada convite mostra a equipe, o endereço e
 * quem convidou, porque os nomes de equipe não são únicos e qualquer admin convida qualquer e-mail.
 */
export const ReceivedInvites = ({ email, canSearch, headingRef }: ReceivedInvitesProps) => {
  const { invites, loading, failed, retrying, retry, rescue } = useReceivedInvitesSection({
    headingRef,
  });

  return (
    <section aria-labelledby="h-convites" className="flex min-w-0 flex-col gap-3" {...rescue}>
      <h2 id="h-convites" ref={headingRef} tabIndex={-1} className="text-[17px] font-semibold">
        Convites recebidos
      </h2>
      {loading && (
        <div role="status" aria-busy="true" className="flex flex-col gap-3">
          <span className="sr-only">Carregando convites</span>
          <Skeleton className="h-19 w-full" />
          <Skeleton className="h-19 w-full" />
        </div>
      )}
      {failed && (
        <Banner
          status="bloqueado"
          title="Não foi possível carregar os convites"
          actions={<RetryButton retrying={retrying} onRetry={retry} />}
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
              <ReceivedInviteItem key={invite.id} invite={invite} />
            ))}
          </ul>
        </>
      )}
    </section>
  );
};
