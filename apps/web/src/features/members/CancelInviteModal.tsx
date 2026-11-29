import type { PendingInvite } from '@env/shared';
import { X } from 'lucide-react';
import type { RefObject } from 'react';
import { TERMO_EQUIPE } from '../../lib/termos';
import { ConfirmModal, Facts, Question } from '../../components/ui/ConfirmModal';
import { useCancelInvite } from './useMemberMutations';
import { useModalClose } from '../../components/ui/useModalClose';

type CancelInviteModalProps = {
  /** O convite como estava na abertura. */
  invite: PendingInvite;
  sectionHeading: RefObject<HTMLHeadingElement | null>;
  onClose: () => void;
};

export function CancelInviteModal({ invite, sectionHeading, onClose }: CancelInviteModalProps) {
  const close = useModalClose(onClose);
  const cancel = useCancelInvite(invite.id, () => close.succeed(true));

  return (
    <ConfirmModal
      title="Cancelar convite"
      action={{
        label: 'Cancelar convite',
        variant: 'orange',
        icon: <X aria-hidden="true" size={16} strokeWidth={1.8} />,
        run: (options) => cancel.mutate(undefined, options),
      }}
      cancelLabel="Manter convite"
      request={cancel}
      sendingText="Cancelando o convite…"
      errorTitle="Não foi possível cancelar o convite"
      close={close}
      sectionHeading={sectionHeading}
    >
      <Question>
        Cancelar o convite de <strong>{invite.email}</strong>?
      </Question>
      <Facts
        items={[
          `A pessoa não poderá entrar na ${TERMO_EQUIPE} com este convite.`,
          'Para liberar o acesso depois, convide de novo.',
        ]}
      />
    </ConfirmModal>
  );
}
