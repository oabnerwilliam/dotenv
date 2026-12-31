import { useQueryClient } from '@tanstack/react-query';
import { useMemo } from 'react';
import { useSession } from '../../../lib/auth';
import { queryKeys } from '../../../lib/queryKeys';
import { useProject } from './useProject';

export const useProjectConnectionsCache = () => {
  const { userId } = useSession();
  const { slug } = useProject();
  const queryClient = useQueryClient();

  return useMemo(
    () => ({
      userId,
      queryClient,
      queryKey: queryKeys.projectConnections(userId, slug),
      path: `/projects/${slug}/connections`,
    }),
    [userId, slug, queryClient],
  );
};
