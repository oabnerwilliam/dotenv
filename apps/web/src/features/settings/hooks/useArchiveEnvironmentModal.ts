import { useCallback } from 'react';
import { useModalClose } from '../../../components/ui/useModalClose';
import type { ArchiveEnvironmentModalProps } from '../utils/types';
import { useArchiveEnvironment } from './useArchiveEnvironment';

export const useArchiveEnvironmentModal = ({
  environment,
  onClose,
}: Pick<ArchiveEnvironmentModalProps, 'environment' | 'onClose'>) => {
  const close = useModalClose(onClose);
  const archive = useArchiveEnvironment(environment.slug, () => close.succeed(true));
  const { mutate } = archive;
  const run = useCallback(
    (options: { onSettled: () => void }) => mutate(undefined, options),
    [mutate],
  );

  return { close, archive, run };
};
