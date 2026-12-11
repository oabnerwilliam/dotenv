// Segura a saída de uma subpágina das Configurações com alteração não salva e pergunta antes
// (ADR 0008: com uma página por painel, trocar de painel pelo menu passou a perder o digitado).
import { useEffect, useRef, type RefObject } from 'react';
import { useBlocker } from 'react-router';
import { forgetTitleFocus } from '../../lib/titleFocus';

/**
 * `dirty`: há algo não salvo. `heading`: o título da página, para onde o foco vai ao continuar
 * quando quem o tinha sumiu (o painel do menu recolhido fecha ao escolher).
 *
 * `sending`: a gravação está a caminho. O aviso não deixa descartar nessa hora (a gravação não
 * para); quando ela termina e nada mais está alterado, a saída segue sozinha.
 *
 * Só a navegação dentro do app é segurada. Recarregar ou fechar a aba não pergunta. O roteador
 * aceita um bloqueio por vez: só um formulário na tela pode usar este hook.
 */
export function useLeaveGuard(
  dirty: boolean,
  sending: boolean,
  heading: RefObject<HTMLElement | null>,
) {
  // Trocar só a busca ou o `#` do endereço não sai da página: não pergunta.
  const blocker = useBlocker(
    ({ currentLocation, nextLocation }) =>
      dirty && currentLocation.pathname !== nextLocation.pathname,
  );
  const discarded = useRef(false);

  // Salvo com o aviso aberto: não há mais o que perder, e a pessoa já tinha pedido para sair.
  useEffect(() => {
    if (blocker.state === 'blocked' && !dirty) blocker.proceed();
  }, [blocker, dirty]);

  return {
    asking: blocker.state === 'blocked',
    dialog: {
      discardDisabled: sending,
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
        if (blocker.state !== 'blocked' || sending) return;
        discarded.current = true;
        blocker.proceed();
      },
    },
  };
}
