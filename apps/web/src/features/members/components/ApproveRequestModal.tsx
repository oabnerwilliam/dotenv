import { ChipRadioGroup } from '../../../components/ui/ChipRadioGroup';
import { ConfirmModal, Question } from '../../../components/ui/ConfirmModal';
import { TERMO_EQUIPE } from '../../../lib/termos';
import { useApproveRequestModal } from '../hooks/useApproveRequestModal';
import { ROLE_OPTIONS } from '../utils/constants';
import type { ApproveRequestModalProps } from '../utils/types';

/** Aprovar o pedido: o admin escolhe o papel, e o padrão é o de menos poder. */
export const ApproveRequestModal = ({
  request,
  sectionHeading,
  onClose,
}: ApproveRequestModalProps) => {
  const { close, approve, role, changeRole, run } = useApproveRequestModal({ request, onClose });

  return (
    <ConfirmModal
      title="Aprovar pedido"
      action={{ label: 'Aprovar', variant: 'accent', run }}
      request={approve}
      sendingText="Aprovando o pedido…"
      errorTitle="Não foi possível aprovar o pedido"
      close={close}
      sectionHeading={sectionHeading}
      cancelLabel="Cancelar"
    >
      <Question>
        Aprovar a entrada de <strong>{request.user.name}</strong> ({request.user.email}) na{' '}
        {TERMO_EQUIPE}? Escolha o papel dela.
      </Question>
      <ChipRadioGroup
        label="Papel"
        value={role}
        onValueChange={changeRole}
        options={ROLE_OPTIONS}
      />
      <p className="text-[13.5px] leading-normal text-fg-muted">
        Membros usam o board. Admins também convidam, decidem pedidos, removem membros e mudam
        papéis.
      </p>
    </ConfirmModal>
  );
};
