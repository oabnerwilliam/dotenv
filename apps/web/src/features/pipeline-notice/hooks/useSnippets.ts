import { useMemo, useState } from 'react';
import type { SnippetsProps } from '../utils/types';

export const useSnippets = ({ snippets }: SnippetsProps) => {
  const [chosen, setChosen] = useState<string | null>(null);
  // Se a plataforma escolhida sumir da lista, vale a primeira.
  const current = snippets.find((snippet) => snippet.id === chosen) ?? snippets[0];
  const options = useMemo(
    () => snippets.map((snippet) => ({ value: snippet.id, label: snippet.label })),
    [snippets],
  );

  return { current, options, choose: setChosen };
};
