import { X } from 'lucide-react';
import { ConfirmModal, Question } from '../../../components/ui/ConfirmModal';
import { useRejectRequestModal } from '../hooks/useRejectRequestModal';
import type { RejectRequestModalProps } from '../utils/types';

export const RejectRequestModal = ({
  request,
  sectionHeading,
  onClose,
}: RejectRequestModalProps) => {
  const { close, reject, run } = useRejectRequestModal({ request, onClose });

  return (
    <ConfirmModal
      title="Recusar pedido"
      action={{
        label: 'Recusar pedido',
        variant: 'orange',
        icon: <X aria-hidden="true" size={16} strokeWidth={1.8} />,
        run,
      }}
      request={reject}
      sendingText="Recusando o pedido…"
      errorTitle="Não foi possível recusar o pedido"
      close={close}
      sectionHeading={sectionHeading}
      cancelLabel="Cancelar"
    >
      <Question>
        Recusar o pedido de <strong>{request.user.name}</strong> ({request.user.email})?
      </Question>
      <p className="text-[13.5px] leading-normal text-fg-muted">
        Nenhum aviso é enviado. A pessoa vê que pode pedir de novo.
      </p>
    </ConfirmModal>
  );
};
