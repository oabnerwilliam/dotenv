import { KeyRound } from 'lucide-react';
import { ConfirmModal, Facts, Question } from '../../../components/ui/ConfirmModal';
import { useRegenerateModal } from '../hooks/useRegenerateModal';
import type { RegenerateModalProps } from '../utils/types';

/** Confirma a troca do token: o antigo deixa de valer na hora. */
export const RegenerateModal = ({ onGenerated, sectionHeading, onClose }: RegenerateModalProps) => {
  const { slug, close, generate, run } = useRegenerateModal({ onGenerated, onClose });

  return (
    <ConfirmModal
      title="Gerar um novo token?"
      action={{
        label: 'Gerar novo token',
        variant: 'orange',
        icon: <KeyRound aria-hidden="true" size={16} strokeWidth={1.8} />,
        run,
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
};
