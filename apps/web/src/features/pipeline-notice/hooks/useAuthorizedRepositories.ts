import type { IngestRepository } from '@env/shared';
import { useCallback, useState } from 'react';

export const useAuthorizedRepositories = () => {
  const [removing, setRemoving] = useState<IngestRepository | null>(null);
  const closeRemove = useCallback(() => setRemoving(null), []);

  return { removing, openRemove: setRemoving, closeRemove };
};
