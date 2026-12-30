import { InlineEditsContext } from '../../utils/context';
import type { InlineEditsProviderProps } from '../../utils/types';

export const InlineEditsProvider = ({ value, children }: InlineEditsProviderProps) => (
  <InlineEditsContext.Provider value={value}>{children}</InlineEditsContext.Provider>
);
