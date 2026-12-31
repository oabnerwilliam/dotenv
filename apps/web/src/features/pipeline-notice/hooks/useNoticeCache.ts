import { useQueryClient } from '@tanstack/react-query';
import { useMemo } from 'react';
import { useSession } from '../../../lib/auth';
import { queryKeys } from '../../../lib/queryKeys';
import { useProject } from '../../projects/hooks/useProject';

/** O que as consultas e gravações do aviso do pipeline têm em comum: o endereço e o cache. */
export const useNoticeCache = () => {
  const { userId } = useSession();
  const { slug } = useProject();
  const queryClient = useQueryClient();
  const queryKey = useMemo(() => queryKeys.pipelineNotice(userId, slug), [userId, slug]);
  return {
    userId,
    slug,
    queryClient,
    queryKey,
    path: `/projects/${slug}/pipeline-notice`,
  };
};
