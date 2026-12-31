import { useRef } from 'react';
import { Link } from 'react-router';
import { AuthLayout } from '../app/layout/AuthLayout';
import { buttonClass } from '../components/ui/buttonClass';
import { PendingRequest } from '../features/join/components/PendingRequest';
import { ReceivedInvites } from '../features/join/components/ReceivedInvites';
import { TeamSearch } from '../features/join/components/TeamSearch';
import { useMe } from '../lib/auth';
import { TERMO_EQUIPE } from '../lib/termos';
import { useTitleFocus } from '../lib/titleFocus';

/**
 * Entrar em uma equipe (fase 4, 01c): aceitar ou recusar convites e achar uma equipe pelo nome para
 * pedir para entrar. Quem já tem um pedido esperando vê só ele, até cancelar. Só para quem está sem
 * equipe: os guards de rota cuidam do resto.
 */
export function JoinTeamPage() {
  const { data: me } = useMe();
  const heading = useTitleFocus();
  const invitesHeading = useRef<HTMLHeadingElement>(null);
  if (me?.state !== 'no_team') return null;

  return (
    <AuthLayout>
      <div className="flex w-full max-w-[640px] min-w-0 flex-col gap-6 rounded-lg border border-line bg-surface-2 p-5 sm:p-7">
        <div className="flex flex-col gap-2">
          <h1
            ref={heading}
            // `-1`: aceita o foco do programa sem virar uma parada do Tab.
            tabIndex={-1}
            className="text-[28px] font-semibold tracking-[-0.02em] wrap-anywhere"
          >
            Entrar em uma {TERMO_EQUIPE}
          </h1>
          <p className="text-[15px] leading-relaxed text-fg-soft">
            Aceite um convite ou peça para entrar em uma {TERMO_EQUIPE} que aparece na busca.
          </p>
        </div>
        {me.joinRequest && <PendingRequest request={me.joinRequest} />}
        <ReceivedInvites email={me.email} canSearch={!me.joinRequest} headingRef={invitesHeading} />
        {me.joinRequest ? (
          <p className="text-sm leading-relaxed text-fg-soft">
            Cancele o pedido para procurar outra {TERMO_EQUIPE}. Aceitar um convite também cancela o
            pedido.
          </p>
        ) : (
          <TeamSearch />
        )}
        <div className="flex flex-wrap gap-2">
          <Link to="/onboarding" className={buttonClass({ variant: 'ghost' })}>
            Voltar
          </Link>
        </div>
      </div>
    </AuthLayout>
  );
}
