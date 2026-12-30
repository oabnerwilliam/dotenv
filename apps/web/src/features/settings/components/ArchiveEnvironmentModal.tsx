import { Archive } from 'lucide-react';
import { EnvName } from '../../../components/env/EnvName';
import { ConfirmModal, Facts, Question } from '../../../components/ui/ConfirmModal';
import { useArchiveEnvironmentModal } from '../hooks/useArchiveEnvironmentModal';
import type { ArchiveEnvironmentModalProps } from '../utils/types';

export const ArchiveEnvironmentModal = ({
  environment,
  sectionHeading,
  onClose,
}: ArchiveEnvironmentModalProps) => {
  const { close, archive, run } = useArchiveEnvironmentModal({ environment, onClose });

  return (
    <ConfirmModal
      title={
        <>
          Arquivar <EnvName name={environment.name} size="md" />
        </>
      }
      action={{
        label: 'Arquivar ambiente',
        variant: 'orange',
        icon: <Archive aria-hidden="true" size={16} strokeWidth={1.8} />,
        run,
      }}
      request={archive}
      sendingText="Arquivando o ambiente…"
      errorTitle="Não foi possível arquivar o ambiente"
      close={close}
      sectionHeading={sectionHeading}
    >
      <Question>
        Arquivar o ambiente{' '}
        <strong>
          <EnvName name={environment.name} size="inline" />
        </strong>
        ?
      </Question>
      <Facts
        items={[
          'Ele sai das listas e do board de toda a equipe.',
          'Os eventos dele continuam no histórico.',
          'O nome fica livre para um novo ambiente.',
          'Não dá para desfazer pelo app.',
        ]}
      />
    </ConfirmModal>
  );
};
