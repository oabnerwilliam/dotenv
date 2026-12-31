import { useCallback, useEffect, useState } from 'react';
import { copyText } from '../../../lib/copyText';
import { FEEDBACK_MS } from '../utils/constants';
import type { CopyButtonProps, CopyResult } from '../utils/types';

export const useCopyButton = ({ text }: Pick<CopyButtonProps, 'text'>) => {
  const [result, setResult] = useState<CopyResult | null>(null);

  // O aviso some sozinho, para não ficar na tela depois de a pessoa já ter colado.
  useEffect(() => {
    if (!result) return;
    const timer = setTimeout(() => setResult(null), FEEDBACK_MS);
    return () => clearTimeout(timer);
  }, [result]);

  const copy = useCallback(() => {
    void copyText(text).then((copied) => setResult(copied ? 'copied' : 'failed'));
  }, [text]);

  return { result, copy };
};
