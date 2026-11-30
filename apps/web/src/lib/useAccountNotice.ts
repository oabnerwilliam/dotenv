// O aviso "não foi possível adicionar a conta" (Zustand). A falha atravessa a recarga da página
// numa marca do `sessionStorage`; ao ser mostrada ela é apagada, e daí em diante o aviso vive aqui.
import { create } from 'zustand';
import { clearAddFailure, hasAddFailure } from './accounts';

type AccountNoticeState = {
  visible: boolean;
  show: () => void;
  /** Mostra o aviso se a carga anterior deixou a marca. */
  reveal: () => void;
  /** Some e não volta. */
  dismiss: () => void;
};

export const useAccountNotice = create<AccountNoticeState>()((set) => ({
  visible: false,
  show: () => set({ visible: true }),
  reveal: () => {
    if (!hasAddFailure()) return;
    clearAddFailure();
    set({ visible: true });
  },
  dismiss: () => {
    clearAddFailure();
    set({ visible: false });
  },
}));
