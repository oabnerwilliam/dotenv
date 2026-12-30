import { useCallback, useEffect, useState } from 'react';
import { copyText } from '../../../lib/copyText';
import { FEEDBACK_MS } from '../utils/constants';

export const useCopyLinkButton = (path: string) => {
  const [result, setResult] = useState<'copied' | 'failed' | null>(null);

  // O aviso some sozinho, para não ficar na tela depois de a pessoa já ter colado.
  useEffect(() => {
    if (!result) return;
    const timer = setTimeout(() => setResult(null), FEEDBACK_MS);
    return () => clearTimeout(timer);
  }, [result]);

  const copy = useCallback(async () => {
    setResult((await copyText(window.location.origin + path)) ? 'copied' : 'failed');
  }, [path]);

  return { result, copy };
};
