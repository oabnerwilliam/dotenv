import { useEffect, useRef, type MouseEvent, type RefObject } from 'react';
import { useLocation } from 'react-router';

// Fora do `state` do histórico de propósito: ele sobrevive ao recarregar, e a página voltaria a
// roubar o foco. Aqui o pedido vale uma vez só.
let pending: string | null = null;

/**
 * Para quando o botão usado deixa de existir (arquivar, criar o primeiro projeto): a tela que
 * chega em `pathname` põe o foco no título, em vez de deixá-lo perdido. Chamar antes de navegar.
 */
export function focusTitleOn(pathname: string) {
  pending = pathname;
}

/** Desfaz o pedido para `pathname`: a navegação foi recusada e o pedido não pode sobrar. */
export function forgetTitleFocus(pathname: string) {
  if (pending === pathname) pending = null;
}

/**
 * O `focusTitleOn` no clique de um link. Com uma tecla modificadora o endereço abre em outra aba
 * ou janela: esta fica como está, e o pedido não pode sobrar.
 */
export function focusTitleOnClick(pathname: string) {
  return ({ ctrlKey, metaKey, shiftKey, altKey }: MouseEvent) => {
    if (!(ctrlKey || metaKey || shiftKey || altKey)) focusTitleOn(pathname);
  };
}

/** Ref para o `h1` da página. Quem também precisa dele passa a própria referência. */
export function useTitleFocus(external?: RefObject<HTMLHeadingElement | null>) {
  const own = useRef<HTMLHeadingElement>(null);
  const ref = external ?? own;
  const { pathname } = useLocation();

  useEffect(() => {
    if (pending !== pathname) return;
    pending = null;
    ref.current?.focus();
  }, [pathname, ref]);

  return ref;
}
