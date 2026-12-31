import { Trash2 } from 'lucide-react';
import { ConfirmModal, Question, Warning } from '../../../components/ui/ConfirmModal';
import { useRemoveConnectionModal } from '../hooks/useRemoveConnectionModal';
import type { RemoveConnectionModalProps } from '../utils/types';

export const RemoveConnectionModal = ({
  connection,
  sectionHeading,
  onClose,
}: RemoveConnectionModalProps) => {
  const { close, remove, run } = useRemoveConnectionModal({ connection, onClose });

  return (
    <ConfirmModal
      title="Remover conexão"
      action={{
        label: 'Remover conexão',
        variant: 'orange',
        icon: <Trash2 aria-hidden="true" size={16} strokeWidth={1.8} />,
        run,
      }}
      request={remove}
      sendingText="Removendo a conexão…"
      errorTitle="Não foi possível remover a conexão"
      close={close}
      sectionHeading={sectionHeading}
    >
      <Question>
        Remover a conexão <strong>{connection.name}</strong>?
      </Question>
      <Warning>
        O token salvo é apagado. Para voltar, será preciso colar um novo. Não dá para desfazer.
      </Warning>
    </ConfirmModal>
  );
};
