import type { JoinRequest } from '@env/shared';
import { X } from 'lucide-react';
import type { RefObject } from 'react';
import { ConfirmModal, Question } from '../../components/ui/ConfirmModal';
import { useModalClose } from '../../components/ui/useModalClose';
import { useRejectRequest } from '../join/useDecideRequest';

type RejectRequestModalProps = {
  /** O pedido como estava na abertura. */
  request: JoinRequest;
  sectionHeading: RefObject<HTMLHeadingElement | null>;
  onClose: () => void;
};

export function RejectRequestModal({ request, sectionHeading, onClose }: RejectRequestModalProps) {
  const close = useModalClose(onClose);
  const reject = useRejectRequest(request.id, () => close.succeed(true));

  return (
    <ConfirmModal
      title="Recusar pedido"
      action={{
        label: 'Recusar pedido',
        variant: 'orange',
        icon: <X aria-hidden="true" size={16} strokeWidth={1.8} />,
        run: (options) => reject.mutate(undefined, options),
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
}
