import { useRef } from 'react';

/**
 * Devolve o foco a quem abriu a camada (modal ou drawer).
 *
 * Sem `Dialog.Trigger`, o Radix cancela a restauração padrão e tenta focar um gatilho que não
 * existe. Aqui guardamos o elemento focado na abertura e o focamos de novo no fechamento.
 * Espalhe o resultado no `Dialog.Content`.
 *
 * `redirect` recebe quem abriu e devolve para onde o foco deve ir, quando não é para lá (o botão
 * deixou de existir, por exemplo). É chamado no fechamento, inclusive no desmonte.
 */
export function useReturnFocus(redirect?: (opener: HTMLElement | null) => HTMLElement | null) {
  const origin = useRef<HTMLElement | null>(null);

  return {
    // Roda antes de o foco entrar na camada. Um `autoFocus` dentro dela o adiantaria.
    onOpenAutoFocus: () => {
      origin.current =
        document.activeElement instanceof HTMLElement ? document.activeElement : null;
    },
    onCloseAutoFocus: (event: Event) => {
      event.preventDefault();
      const target = redirect ? redirect(origin.current) : origin.current;
      target?.focus();
    },
  };
}
