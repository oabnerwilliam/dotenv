import { useRef } from 'react';
import { usePipelineNotice } from './usePipelineNotice';

export const usePipelineNoticePanel = () => {
  const query = usePipelineNotice();
  const heading = useRef<HTMLHeadingElement>(null);

  return { query, heading };
};
