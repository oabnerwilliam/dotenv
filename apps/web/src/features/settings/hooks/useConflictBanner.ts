import { useCallback, useEffect, useRef } from 'react';
import type { ConflictBannerProps } from '../utils/types';

export const useConflictBanner = (conflict: ConflictBannerProps['conflict']) => {
  const reloadButton = useRef<HTMLButtonElement>(null);
  const { visible, gone, reloading, reload } = conflict;

  // O foco vai ao botão quando a faixa aparece.
  useEffect(() => {
    if (visible && !gone) reloadButton.current?.focus();
  }, [visible, gone]);

  const reloadOnce = useCallback(() => {
    if (!reloading) void reload();
  }, [reloading, reload]);

  return { reloadButton, reloadOnce };
};
