import type { Service } from '@env/shared';
import { Trash2 } from 'lucide-react';
import type { RefObject } from 'react';
import { ConfirmModal, Question, Warning } from '../../components/ui/ConfirmModal';
import { useModalClose } from '../../components/ui/useModalClose';
import { useRemoveService } from './useServices';

type RemoveServiceModalProps = {
  /** O serviço como estava na abertura. */
  service: Service;
  sectionHeading: RefObject<HTMLHeadingElement | null>;
  onClose: () => void;
};

export function RemoveServiceModal({ service, sectionHeading, onClose }: RemoveServiceModalProps) {
  const close = useModalClose(onClose);
  const remove = useRemoveService(service.id, () => close.succeed(true));

  return (
    <ConfirmModal
      title="Remover serviço"
      action={{
        label: 'Remover serviço',
        variant: 'orange',
        icon: <Trash2 aria-hidden="true" size={16} strokeWidth={1.8} />,
        run: (options) => remove.mutate(undefined, options),
      }}
      request={remove}
      sendingText="Removendo o serviço…"
      errorTitle="Não foi possível remover o serviço"
      close={close}
      sectionHeading={sectionHeading}
    >
      <Question>
        Remover o serviço <strong className="font-mono">{service.name}</strong> do projeto?
      </Question>
      <Warning>
        As branches registradas deste serviço são apagadas em todos os ambientes. Não dá para
        desfazer.
      </Warning>
    </ConfirmModal>
  );
}
