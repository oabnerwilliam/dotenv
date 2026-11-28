import { useEffect, useRef, type FocusEvent } from 'react';

/**
 * Se o elemento focado numa caixa deixa de existir (a linha saiu da lista, o papel mudou, a faixa
 * de falha sumiu), o foco vai ao destino em vez de cair no `body`. Espalhe o resultado na caixa.
 * Enquanto o destino não existir, a conferência se repete a cada nova renderização.
 */
export function useRescueFocus(destination: () => HTMLElement | null) {
  const last = useRef<Element | null>(null);

  // Sem lista de dependências: a conferência vale para qualquer mudança na tela.
  useEffect(() => {
    if (!last.current || last.current.isConnected) return;
    if (document.activeElement !== document.body) {
      last.current = null;
      return;
    }
    const target = destination();
    if (!target) return;
    last.current = null;
    target.focus();
  });

  return {
    onFocus: (event: FocusEvent) => {
      last.current = event.target;
    },
    // O foco saiu por vontade da pessoa para outro controle: não há o que resgatar.
    onBlur: (event: FocusEvent) => {
      const next = event.relatedTarget;
      if (next && !event.currentTarget.contains(next)) last.current = null;
    },
  };
}
