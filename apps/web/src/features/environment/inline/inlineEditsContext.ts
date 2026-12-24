// O contexto fica fora do arquivo dos componentes: o recarregamento rápido do Vite pede que um
// `.tsx` exporte só componentes e hooks.
import type { EnvironmentView } from '@env/shared';
import { createContext, useContext } from 'react';
import type { SaveField } from './useFieldSave';

/** `saved`: gravou agora. `blocked`: falhou ou está em disputa, e o editor continua aberto. */
export type FlushResult = 'clean' | 'saved' | 'blocked';

export type FieldHandle = {
  isOpen: () => boolean;
  /** Salva o que está alterado no campo, se houver. */
  flush: () => Promise<FlushResult>;
  /** Leva o foco ao controle do editor. */
  focus: () => void;
};

export type InlineEdits = {
  save: SaveField;
  register: (handle: FieldHandle) => () => void;
  /** Há algum campo com o editor aberto. */
  hasOpen: () => boolean;
  /**
   * Salva os campos abertos e devolve o ambiente sobre o qual agir: o gravado agora, ou o que a
   * pessoa via. `null`: algum campo não salvou, e a ação não deve ser feita.
   */
  settle: (seen: EnvironmentView) => Promise<EnvironmentView | null>;
};

export const InlineEditsContext = createContext<InlineEdits | null>(null);

export function useInlineEdits(): InlineEdits {
  const edits = useContext(InlineEditsContext);
  if (!edits) throw new Error('Campo editável fora do InlineEditsProvider.');
  return edits;
}

const nothingOpen: InlineEdits['settle'] = async (seen) => seen;

/** Para os botões de ação, que valem também onde não há campo editável. */
export function useSettle(): InlineEdits['settle'] {
  return useContext(InlineEditsContext)?.settle ?? nothingOpen;
}
