import { useCallback, useMemo, useRef } from 'react';
import { displayError } from '../../../lib/mutations';
import type { ProjectArchiveModalProps } from '../utils/types';
import { useArchiveProject } from './useArchiveProject';

export const useProjectArchiveModal = ({
  project,
  onArchived,
}: Pick<ProjectArchiveModalProps, 'project' | 'onArchived'>) => {
  const archive = useArchiveProject(project.slug, onArchived);
  const { mutate } = archive;
  const sending = archive.isPending || archive.isSuccess;
  const failure = useMemo(
    () => (archive.error ? displayError(archive.error) : null),
    [archive.error],
  );
  // Uma referência, e não `archive.isPending`: vale já no segundo clique, antes de a tela mudar.
  const locked = useRef(false);

  const confirm = useCallback(() => {
    if (locked.current) return;
    locked.current = true;
    mutate(undefined, {
      onSettled: () => {
        locked.current = false;
      },
    });
  }, [mutate]);

  return { sending, failure, confirm };
};
