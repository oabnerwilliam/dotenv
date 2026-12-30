// Sair do campo salva. Só depois de o clique terminar: o editor que fecha muda a altura da tela,
// e o botão que a pessoa mirou sairia de debaixo do cursor.
import { useCallback, useEffect, useRef, type FocusEvent, type RefObject } from 'react';
import type { FieldHandle, LiveField } from '../utils/types';

export const useLeaveSave = <T>(
  editing: boolean,
  boxRef: RefObject<HTMLDivElement | null>,
  liveRef: RefObject<LiveField<T>>,
  handleRef: RefObject<FieldHandle>,
) => {
  const pointerDown = useRef(false);
  const waiting = useRef(false);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const leave = useCallback(() => {
    clearTimeout(timer.current);
    timer.current = setTimeout(() => {
      // O foco voltou para dentro (o controle focado foi trocado por outro): ainda está no campo.
      if (boxRef.current?.contains(document.activeElement)) return;
      // Uma falha ou uma disputa na tela esperam a escolha da pessoa.
      if (liveRef.current.status.status === 'idle') void handleRef.current.flush();
    });
  }, [boxRef, liveRef, handleRef]);
  useEffect(() => {
    if (!editing) return;
    const down = () => {
      pointerDown.current = true;
    };
    const up = () => {
      pointerDown.current = false;
      if (!waiting.current) return;
      waiting.current = false;
      leave();
    };
    // Dois cliques que tirariam o foco do campo sem a pessoa querer sair dele, o que o salvaria:
    // o segundo de um clique duplo, que cai no desenho novo, e o num texto do próprio editor (a
    // dica, o "nenhum ticket encontrado"). Num `input`, o duplo segue selecionando a palavra, e a
    // lista fica de fora para a barra de rolagem dela continuar arrastável.
    const keepFocus = (event: MouseEvent) => {
      const target = event.target as Element;
      if (target.closest('input, textarea, select, [role="listbox"]')) return;
      // Com falha ou disputa na tela, sair não salva, e o texto do aviso pode ser selecionado.
      const ownText =
        liveRef.current.status.status === 'idle' &&
        boxRef.current?.contains(target) &&
        !target.closest('button');
      if (event.detail > 1 || ownText) event.preventDefault();
    };
    document.addEventListener('mousedown', keepFocus, true);
    document.addEventListener('pointerdown', down, true);
    document.addEventListener('pointerup', up, true);
    document.addEventListener('pointercancel', up, true);
    return () => {
      document.removeEventListener('mousedown', keepFocus, true);
      document.removeEventListener('pointerdown', down, true);
      document.removeEventListener('pointerup', up, true);
      document.removeEventListener('pointercancel', up, true);
      pointerDown.current = false;
      waiting.current = false;
    };
  }, [editing, leave, boxRef, liveRef]);
  useEffect(() => () => clearTimeout(timer.current), []);

  return useCallback(
    (event: FocusEvent<HTMLDivElement>) => {
      const next = event.relatedTarget;
      if (next && event.currentTarget.contains(next)) return;
      // A janela perdeu o foco, não o campo: a pessoa vai voltar para terminar.
      if (document.activeElement === event.target) return;
      if (pointerDown.current) waiting.current = true;
      else leave();
    },
    [leave],
  );
};
