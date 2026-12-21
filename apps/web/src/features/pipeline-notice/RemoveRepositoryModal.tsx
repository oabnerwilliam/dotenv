import type { IngestRepository } from '@env/shared';
import { Trash2 } from 'lucide-react';
import type { RefObject } from 'react';
import { ConfirmModal, Facts, Question } from '../../components/ui/ConfirmModal';
import { useModalClose } from '../../components/ui/useModalClose';
import { useRemoveRepository } from './usePipelineNotice';

type RemoveRepositoryModalProps = {
  /** O repositório como estava na abertura. */
  repository: IngestRepository;
  /** O título da seção: recebe o foco quando o botão de origem some com o item. */
  sectionHeading: RefObject<HTMLElement | null>;
  onClose: () => void;
};

/** Confirma a retirada da autorização: vale na hora, para o próximo aviso. */
export function RemoveRepositoryModal({
  repository,
  sectionHeading,
  onClose,
}: RemoveRepositoryModalProps) {
  const close = useModalClose(onClose);
  const remove = useRemoveRepository(repository.id, () => close.succeed(true));

  return (
    <ConfirmModal
      title="Remover o repositório?"
      action={{
        label: 'Remover repositório',
        variant: 'orange',
        icon: <Trash2 aria-hidden="true" size={16} strokeWidth={1.8} />,
        run: (options) => remove.mutate(undefined, options),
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
}
