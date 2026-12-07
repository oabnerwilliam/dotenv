import type { IngestTokenCreated } from '@env/shared';
import { KeyRound } from 'lucide-react';
import type { RefObject } from 'react';
import { ConfirmModal, Facts, Question } from '../../components/ui/ConfirmModal';
import { useModalClose } from '../../components/ui/useModalClose';
import { useProject } from '../projects/ProjectScope';
import { useGenerateToken } from './usePipelineNotice';

type RegenerateModalProps = {
  onGenerated: (created: IngestTokenCreated) => void;
  /** Para onde o foco vai ao fechar: o token novo, ou o título do painel se ele não existir. */
  sectionHeading: RefObject<HTMLElement | null>;
  onClose: () => void;
};

/** Confirma a troca do token: o antigo deixa de valer na hora. */
export function RegenerateModal({ onGenerated, sectionHeading, onClose }: RegenerateModalProps) {
  const { slug } = useProject();
  const close = useModalClose(onClose);
  const generate = useGenerateToken((created) => {
    onGenerated(created);
    // O botão que abriu o modal continua na tela, mas o foco vai para o token novo.
    close.succeed(true);
  });

  return (
    <ConfirmModal
      title="Gerar um novo token?"
      action={{
        label: 'Gerar novo token',
        variant: 'orange',
        icon: <KeyRound aria-hidden="true" size={16} strokeWidth={1.8} />,
        run: (options) => generate.mutate({ replace: true }, options),
      }}
      request={generate}
      sendingText="Gerando o token…"
      errorTitle="Não foi possível gerar o token"
      close={close}
      sectionHeading={sectionHeading}
    >
      <Question>
        Gerar de novo troca o token do projeto <strong className="font-mono">{slug}</strong>.
      </Question>
      <Facts
        items={[
          'O token atual deixa de valer na hora.',
          'Pipelines que ainda usam o token antigo passam a receber erro 401.',
          'O novo valor aparece uma única vez.',
        ]}
      />
    </ConfirmModal>
  );
}
