import { Check } from 'lucide-react';
import { Button } from '../../../components/ui/Button';
import { formatDate } from '../../../lib/formatDate';
import { ROLE_LABEL } from '../../members/utils/constants';
import { useReceivedInviteItem } from '../hooks/useReceivedInviteItem';
import type { ReceivedInviteItemProps } from '../utils/types';

export const ReceivedInviteItem = ({ invite }: ReceivedInviteItemProps) => {
  const { busy, failure, acceptInvite, declineInvite } = useReceivedInviteItem({ invite });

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
            onClick={acceptInvite}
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
            onClick={declineInvite}
          >
            Recusar
          </Button>
        </div>
      </div>
      {failure && (
        <p role="alert" className="text-[13.5px] leading-normal text-bloqueado">
          {failure.message}
        </p>
      )}
    </li>
  );
};
