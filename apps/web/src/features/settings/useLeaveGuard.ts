// Segura a saída de uma subpágina das Configurações com alteração não salva e pergunta antes
// (ADR 0008: com uma página por painel, trocar de painel pelo menu passou a perder o digitado).
import { useRef, type RefObject } from 'react';
import { useBlocker } from 'react-router';
import { forgetTitleFocus } from '../../lib/titleFocus';

/**
 * `dirty`: há algo não salvo. `heading`: o título da página, para onde o foco vai ao continuar
 * quando quem o tinha sumiu (o painel do menu recolhido fecha ao escolher).
 *
 * Só a navegação dentro do app é segurada. Recarregar ou fechar a aba não pergunta.
 */
export function useLeaveGuard(dirty: boolean, heading: RefObject<HTMLElement | null>) {
  // Trocar só a busca ou o `#` do endereço não sai da página: não pergunta.
  const blocker = useBlocker(
    ({ currentLocation, nextLocation }) =>
      dirty && currentLocation.pathname !== nextLocation.pathname,
  );
  const discarded = useRef(false);

  return {
    asking: blocker.state === 'blocked',
    dialog: {
      // Ao descartar, o foco fica com o subitem do menu, se ainda estiver na tela; vindo do menu
      // recolhido, a página nova o leva ao título (`focusTitleOn`).
      fallbackFocus: () => (discarded.current ? null : heading.current),
      onContinue: () => {
        if (blocker.state !== 'blocked') return;
        // O menu recolhido já pediu o foco no título da página recusada.
        forgetTitleFocus(blocker.location.pathname);
        blocker.reset();
      },
      onDiscard: () => {
        if (blocker.state !== 'blocked') return;
        discarded.current = true;
        blocker.proceed();
      },
    },
  };
}
