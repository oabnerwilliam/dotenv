// A saída em andamento: estado global (Zustand), lido pelas telas que oferecem "Sair", pelas ações
// de conta e pelo `apiFetch`. Sem rede, sair pode levar cerca de 30 s.
import { create } from 'zustand';
import type { Account } from './accounts';

type Leaving = {
  /** Só a conta atual, ou todas. */
  kind: 'current' | 'all';
  /** As contas de quando a saída começou: o menu continua mostrando as mesmas até o fim. */
  accounts: Account[];
};

export const useSigningOut = create<{ leaving: Leaving | null }>()(() => ({ leaving: null }));

export const isSigningOut = () => useSigningOut.getState().leaving !== null;
