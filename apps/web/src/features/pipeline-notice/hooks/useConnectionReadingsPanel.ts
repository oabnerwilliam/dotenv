import { useQueryState } from 'nuqs';
import { useCallback, useRef } from 'react';
import { leituraParser } from '../../../lib/urlState';

export const useConnectionReadingsPanel = () => {
  const [tab, setTab] = useQueryState('leitura', leituraParser);
  const heading = useRef<HTMLHeadingElement>(null);
  const changeTab = useCallback(
    (next: string) => void setTab(next as typeof tab, { history: 'replace' }),
    [setTab],
  );

  return { tab, changeTab, heading };
};
