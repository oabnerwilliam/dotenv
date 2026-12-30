import { useContext } from 'react';
import { InlineEditsContext } from '../utils/context';
import type { InlineEdits } from '../utils/types';

export const useInlineEdits = (): InlineEdits => {
  const edits = useContext(InlineEditsContext);
  if (!edits) throw new Error('Campo editável fora do InlineEditsProvider.');
  return edits;
};
