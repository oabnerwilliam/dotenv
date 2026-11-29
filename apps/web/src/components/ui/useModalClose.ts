import { useRef } from 'react';

/** Como um modal de confirmação fecha, e para onde o foco deve ir depois. */
export function useModalClose(onClose: () => void) {
  // Se a pessoa fechou durante o envio, o sucesso não pode fechar o que ela abrir depois.
  const dismissed = useRef(false);
  // Ligado quando o botão que abriu o modal vai deixar de existir.
  const toHeading = useRef(false);

  return {
    toHeading,
    /** X, Esc, clique fora ou o botão de desistir. */
    dismiss() {
      dismissed.current = true;
      onClose();
    },
    /** O pedido deu certo. `openerLeaves`: a ação tirou da tela o botão que abriu. */
    succeed(openerLeaves: boolean) {
      if (dismissed.current) return;
      toHeading.current = openerLeaves;
      onClose();
    },
  };
}
