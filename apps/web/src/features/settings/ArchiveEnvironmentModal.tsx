import type { Environment } from '@env/shared';
import { Archive } from 'lucide-react';
import type { RefObject } from 'react';
import { EnvName } from '../../components/env/EnvName';
import { ConfirmModal, Facts, Question } from '../../components/ui/ConfirmModal';
import { useModalClose } from '../../components/ui/useModalClose';
import { useArchiveEnvironment } from './useEnvironments';

type ArchiveEnvironmentModalProps = {
  /** O ambiente como estava na abertura. */
  environment: Environment;
  sectionHeading: RefObject<HTMLHeadingElement | null>;
  onClose: () => void;
};

export function ArchiveEnvironmentModal({
  environment,
  sectionHeading,
  onClose,
}: ArchiveEnvironmentModalProps) {
  const close = useModalClose(onClose);
  const archive = useArchiveEnvironment(environment.slug, () => close.succeed(true));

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
        run: (options) => archive.mutate(undefined, options),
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
}
