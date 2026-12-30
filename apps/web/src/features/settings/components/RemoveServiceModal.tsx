import { Trash2 } from 'lucide-react';
import { ConfirmModal, Question, Warning } from '../../../components/ui/ConfirmModal';
import { useRemoveServiceModal } from '../hooks/useRemoveServiceModal';
import type { RemoveServiceModalProps } from '../utils/types';

export const RemoveServiceModal = ({
  service,
  sectionHeading,
  onClose,
}: RemoveServiceModalProps) => {
  const { close, remove, run } = useRemoveServiceModal({ service, onClose });

  return (
    <ConfirmModal
      title="Remover serviço"
      action={{
        label: 'Remover serviço',
        variant: 'orange',
        icon: <Trash2 aria-hidden="true" size={16} strokeWidth={1.8} />,
        run,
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
};
