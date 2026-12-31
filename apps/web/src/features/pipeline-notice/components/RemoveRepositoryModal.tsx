import { Trash2 } from 'lucide-react';
import { ConfirmModal, Facts, Question } from '../../../components/ui/ConfirmModal';
import { useRemoveRepositoryModal } from '../hooks/useRemoveRepositoryModal';
import type { RemoveRepositoryModalProps } from '../utils/types';

/** Confirma a retirada da autorização: vale na hora, para o próximo aviso. */
export const RemoveRepositoryModal = ({
  repository,
  sectionHeading,
  onClose,
}: RemoveRepositoryModalProps) => {
  const { close, remove, run } = useRemoveRepositoryModal({ repository, onClose });

  return (
    <ConfirmModal
      title="Remover o repositório?"
      action={{
        label: 'Remover repositório',
        variant: 'orange',
        icon: <Trash2 aria-hidden="true" size={16} strokeWidth={1.8} />,
        run,
      }}
      request={remove}
      sendingText="Removendo o repositório…"
      errorTitle="Não foi possível remover o repositório"
      close={close}
      sectionHeading={sectionHeading}
    >
      <Question>
        Remover <strong className="font-mono wrap-anywhere">{repository.name}</strong> deste
        projeto.
      </Question>
      <Facts
        items={[
          'O repositório deixa de poder avisar o projeto, na hora.',
          'Pipelines que avisam por ele passam a receber erro 401.',
          'Dá para autorizá-lo de novo depois.',
        ]}
      />
    </ConfirmModal>
  );
};
