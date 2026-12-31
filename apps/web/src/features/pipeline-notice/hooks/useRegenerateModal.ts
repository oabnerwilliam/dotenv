import { useCallback } from 'react';
import { useModalClose } from '../../../components/ui/useModalClose';
import { useProject } from '../../projects/hooks/useProject';
import type { RegenerateModalProps } from '../utils/types';
import { useGenerateToken } from './useGenerateToken';

export const useRegenerateModal = ({
  onGenerated,
  onClose,
}: Pick<RegenerateModalProps, 'onGenerated' | 'onClose'>) => {
  const { slug } = useProject();
  const close = useModalClose(onClose);
  const generate = useGenerateToken((created) => {
    onGenerated(created);
    // O botão que abriu o modal continua na tela, mas o foco vai para o token novo.
    close.succeed(true);
  });
  const { mutate } = generate;
  const run = useCallback(
    (options: { onSettled: () => void }) => mutate({ replace: true }, options),
    [mutate],
  );

  return { slug, close, generate, run };
};
