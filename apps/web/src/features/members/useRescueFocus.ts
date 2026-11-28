import { useEffect, useRef, type FocusEvent, type RefObject } from 'react';

/**
 * Se o botão focado numa seção deixa de existir (a linha saiu da lista, o papel mudou), o foco
 * vai ao título dela em vez de cair no `body`. Espalhe o resultado na caixa da seção.
 */
export function useRescueFocus(heading: RefObject<HTMLHeadingElement | null>) {
  const last = useRef<Element | null>(null);

  // Sem lista de dependências: a conferência vale para qualquer mudança na seção.
  useEffect(() => {
    if (!last.current || last.current.isConnected) return;
    last.current = null;
    if (document.activeElement === document.body) heading.current?.focus();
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
