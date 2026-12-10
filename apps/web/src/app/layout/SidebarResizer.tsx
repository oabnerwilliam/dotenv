import { useEffect, useRef, type KeyboardEvent, type PointerEvent } from 'react';
import { SIDEBAR_MIN } from '../../lib/useSidebar';

/** Passo do teclado: a seta move 16px; com Shift, 64px. */
const STEP = 16;
const STEP_LARGE = 64;

type SidebarResizerProps = {
  /** A largura atual, já limitada. */
  width: number;
  /** O máximo que a janela comporta, para `aria-valuemax`. */
  max: number;
  /** A cada passo de teclado ou movimento do arraste. */
  onChange(width: number): void;
  /** Quando termina: soltar o botão, tecla ou duplo clique. */
  onCommit(width: number): void;
  onReset(): void;
};

/** Durante o arraste, o cursor fica de redimensionar em toda a página e o texto não é selecionado. */
function lockBody(locked: boolean) {
  document.body.style.userSelect = locked ? 'none' : '';
  document.body.style.cursor = locked ? 'col-resize' : '';
}

/**
 * A alça na borda do menu lateral. A área é de ~12px (exceção à regra de 44px, que não cabe numa
 * borda), por isso tem o equivalente completo por teclado.
 */
export function SidebarResizer({ width, max, onChange, onCommit, onReset }: SidebarResizerProps) {
  const clamp = (value: number) => Math.min(max, Math.max(SIDEBAR_MIN, value));

  function apply(next: number) {
    const clamped = clamp(next);
    onChange(clamped);
    onCommit(clamped);
  }

  // O arraste em andamento: de onde partiu e a última largura, para gravar uma vez ao soltar.
  const drag = useRef<{ startX: number; startWidth: number; last: number } | null>(null);

  // Desmontar no meio (tela que ficou estreita, menu recolhido): nada fica preso.
  useEffect(
    () => () => {
      if (drag.current) lockBody(false);
    },
    [],
  );

  function onPointerDown(event: PointerEvent<HTMLDivElement>) {
    if (event.button !== 0) return;
    event.preventDefault();
    event.currentTarget.setPointerCapture(event.pointerId);
    drag.current = { startX: event.clientX, startWidth: width, last: width };
    lockBody(true);
  }

  function onPointerMove(event: PointerEvent<HTMLDivElement>) {
    if (!drag.current) return;
    const next = clamp(drag.current.startWidth + event.clientX - drag.current.startX);
    if (next === drag.current.last) return;
    drag.current.last = next;
    onChange(next);
  }

  /** Soltar, cancelar ou perder a captura: termina uma vez só. */
  function endDrag() {
    if (!drag.current) return;
    const { last, startWidth } = drag.current;
    drag.current = null;
    lockBody(false);
    // Um clique sem mover não grava: a largura salva pode ser maior que a mostrada (janela
    // estreita) e não deve ser reescrita.
    if (last !== startWidth) onCommit(last);
  }

  function onKeyDown(event: KeyboardEvent) {
    // Alt+seta é voltar e avançar no navegador: os atalhos com modificador ficam com ele.
    if (event.altKey || event.ctrlKey || event.metaKey) return;
    const step = event.shiftKey ? STEP_LARGE : STEP;
    const next =
      event.key === 'ArrowRight'
        ? width + step
        : event.key === 'ArrowLeft'
          ? width - step
          : event.key === 'Home'
            ? SIDEBAR_MIN
            : event.key === 'End'
              ? max
              : null;
    if (next === null) return;
    event.preventDefault();
    apply(next);
  }

  return (
    // Um separador focável é um controle (ARIA: `separator` com valor), mas o plugin de
    // acessibilidade o trata sempre como estático.
    // eslint-disable-next-line jsx-a11y/no-noninteractive-element-interactions
    <div
      role="separator"
      aria-orientation="vertical"
      aria-label="Largura do menu lateral"
      aria-valuenow={width}
      aria-valuetext={`${width} pixels`}
      aria-valuemin={SIDEBAR_MIN}
      aria-valuemax={max}
      // eslint-disable-next-line jsx-a11y/no-noninteractive-tabindex -- ver acima
      tabIndex={0}
      onKeyDown={onKeyDown}
      onDoubleClick={onReset}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={endDrag}
      onPointerCancel={endDrag}
      onLostPointerCapture={endDrag}
      // Sem o anel de foco global (três linhas numa faixa de 12px): o foco engrossa a linha.
      // `max-md:hidden`: ao estreitar a janela, some antes de o React desmontá-la (ela passa 6px da
      // borda do menu, que na estreita ocupa a largura toda).
      className="group absolute inset-y-0 -right-1.5 z-10 w-3 cursor-col-resize touch-none focus-visible:outline-none max-md:hidden"
    >
      <span
        aria-hidden="true"
        className="absolute inset-y-0 left-1/2 w-px -translate-x-1/2 bg-line-strong group-hover:bg-accent group-focus-visible:w-[3px] group-focus-visible:bg-accent group-active:bg-accent"
      />
    </div>
  );
}
