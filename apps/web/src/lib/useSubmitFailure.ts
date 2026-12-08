// O aviso de um envio que falhou depois de a tela que o fez já ter saído (Zustand): o modal foi
// fechado durante o envio, ou a pessoa foi para outra página. Fica na casca, fora de qualquer modal.
import { create } from 'zustand';

export type SubmitFailure = { title: string; message: string };

type SubmitFailureState = {
  failure: SubmitFailure | null;
  show: (failure: SubmitFailure) => void;
  dismiss: () => void;
};

export const useSubmitFailure = create<SubmitFailureState>()((set) => ({
  failure: null,
  show: (failure) => set({ failure }),
  dismiss: () => set({ failure: null }),
}));
