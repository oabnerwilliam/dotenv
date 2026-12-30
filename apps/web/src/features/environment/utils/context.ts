// O que os campos editáveis de um ambiente dividem entre si (história 30). Fica fora do arquivo
// dos componentes: o recarregamento rápido do Vite pede que um `.tsx` exporte só componentes.
import { createContext } from 'react';
import type { InlineEdits } from './types';

export const InlineEditsContext = createContext<InlineEdits | null>(null);
