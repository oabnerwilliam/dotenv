// O foco e o fechamento de um modal que sai animado.
import { useIsPresent } from 'motion/react';
import { useCallback, useEffect, useRef } from 'react';
import { useLocation } from 'react-router';
import { useRescueFocus } from '../../../lib/useRescueFocus';

export const useModalClosing = (onClose: () => void) => {
  // `false` enquanto o modal sai: o endereço já mudou, e nada aqui pode navegar ou abrir algo.
  const present = useIsPresent();
  const closeButton = useRef<HTMLButtonElement>(null);
  const rescueTarget = useCallback(() => closeButton.current, []);
  // "Tentar de novo" deu certo e a faixa sumiu com o foco nela.
  const rescueRetry = useRescueFocus(rescueTarget);
  // O mesmo para o aviso de deploy, que some ao ser respondido.
  const rescueNotice = useRescueFocus(rescueTarget);
  // Voltou antes de a saída acabar (avançar no histórico): o `inert` tinha tirado o foco.
  const wasPresent = useRef(present);
  useEffect(() => {
    if (present && !wasPresent.current) closeButton.current?.focus();
    wasPresent.current = present;
  }, [present]);
  // Voltar no histórico não é imediato: um segundo Esc voltaria duas páginas.
  const closing = useRef(false);
  // O endereço mudou e o modal continua aqui (o histórico tinha este ambiente repetido): o
  // fechamento pedido já aconteceu, e o próximo Esc vale.
  const { key } = useLocation();
  useEffect(() => {
    closing.current = false;
  }, [key]);

  const close = useCallback(() => {
    if (closing.current || !present) return;
    closing.current = true;
    onClose();
  }, [present, onClose]);

  return { present, closeButton, rescueRetry, rescueNotice, close };
};
