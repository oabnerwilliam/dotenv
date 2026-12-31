import { X } from 'lucide-react';
import { ConfirmModal, Facts, Question } from '../../../components/ui/ConfirmModal';
import { TERMO_EQUIPE } from '../../../lib/termos';
import { useCancelInviteModal } from '../hooks/useCancelInviteModal';
import type { CancelInviteModalProps } from '../utils/types';

export const CancelInviteModal = ({ invite, sectionHeading, onClose }: CancelInviteModalProps) => {
  const { close, cancel, run } = useCancelInviteModal({ invite, onClose });

  return (
    <ConfirmModal
      title="Cancelar convite"
      action={{
        label: 'Cancelar convite',
        variant: 'orange',
        icon: <X aria-hidden="true" size={16} strokeWidth={1.8} />,
        run,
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
};
