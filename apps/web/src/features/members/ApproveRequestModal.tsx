import type { JoinRequest, Role } from '@env/shared';
import { useState, type RefObject } from 'react';
import { ChipRadioGroup } from '../../components/ui/ChipRadioGroup';
import { ConfirmModal, Question } from '../../components/ui/ConfirmModal';
import { useModalClose } from '../../components/ui/useModalClose';
import { TERMO_EQUIPE } from '../../lib/termos';
import { useApproveRequest } from '../join/useDecideRequest';
import { ROLE_OPTIONS } from './roles';

type ApproveRequestModalProps = {
  /** O pedido como estava na abertura. */
  request: JoinRequest;
  sectionHeading: RefObject<HTMLHeadingElement | null>;
  onClose: () => void;
};

/** Aprovar o pedido: o admin escolhe o papel, e o padrão é o de menos poder. */
export function ApproveRequestModal({
  request,
  sectionHeading,
  onClose,
}: ApproveRequestModalProps) {
  const close = useModalClose(onClose);
  const [role, setRole] = useState<Role>('member');
  // A linha some da lista quando o pedido é aprovado: o foco vai ao título da seção.
  const approve = useApproveRequest(request.id, () => close.succeed(true));

  return (
    <ConfirmModal
      title="Aprovar pedido"
      action={{
        label: 'Aprovar',
        variant: 'accent',
        run: (options) => approve.mutate({ role }, options),
      }}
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
        onValueChange={(value) => setRole(value as Role)}
        options={ROLE_OPTIONS}
      />
      <p className="text-[13.5px] leading-normal text-fg-muted">
        Membros usam o board. Admins também convidam, decidem pedidos, removem membros e mudam
        papéis.
      </p>
    </ConfirmModal>
  );
}
