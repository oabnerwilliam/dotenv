import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type FocusEvent,
  type RefObject,
} from 'react';
import { initialBarState, nextBarState } from './shellBar';
import { usePrefersReducedMotion } from './usePrefersReducedMotion';

const ROOT_VARS = ['--nav-height', '--nav-offset'] as const;

/**
 * Liga a regra de `shellBar` à rolagem da janela: diz se a nav do topo está escondida, mede a
 * nav e publica `--nav-height` e `--nav-offset` em `<html>`. O menu lateral usa as duas para
 * saber onde gruda e quanta altura tem. A nav nunca some com movimento reduzido nem com o foco
 * de teclado dentro dela.
 */
export function useShellBar(): {
  ref: RefObject<HTMLElement | null>;
  hidden: boolean;
  focusProps: {
    onFocusCapture(event: FocusEvent<HTMLElement>): void;
    onBlurCapture(event: FocusEvent<HTMLElement>): void;
  };
} {
  const ref = useRef<HTMLElement>(null);
  const reduced = usePrefersReducedMotion();
  // `scrolledAway` é o que a regra decidiu; `hidden` é o que vale, depois do foco e do movimento.
  const [scrolledAway, setScrolledAway] = useState(false);
  const [focused, setFocused] = useState(false);
  const [height, setHeight] = useState(0);
  const state = useRef(initialBarState);
  const heightRef = useRef(0);

  const measure = useCallback(() => {
    const next = ref.current?.offsetHeight ?? 0;
    heightRef.current = next;
    setHeight(next);
  }, []);

  useLayoutEffect(() => {
    measure();
    const element = ref.current;
    if (!element) return;
    const observer = new ResizeObserver(measure);
    observer.observe(element);
    return () => observer.disconnect();
  }, [measure]);

  useEffect(() => {
    // Página recarregada no meio: parte dali, sem esconder a nav só por isso.
    const y = window.scrollY;
    state.current = { hidden: false, dir: null, anchor: y, last: y };

    function onScroll() {
      state.current = nextBarState(state.current, window.scrollY, heightRef.current);
      setScrolledAway(state.current.hidden);
    }
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  const hidden = scrolledAway && !reduced && !focused;

  useLayoutEffect(() => {
    const root = document.documentElement.style;
    root.setProperty('--nav-height', `${height}px`);
    root.setProperty('--nav-offset', hidden ? '0px' : `${height}px`);
  }, [height, hidden]);

  useEffect(
    () => () => {
      const root = document.documentElement.style;
      ROOT_VARS.forEach((name) => root.removeProperty(name));
    },
    [],
  );

  return {
    ref,
    hidden,
    focusProps: {
      // Só o foco visível (teclado) segura a nav: o de um clique ou toque ficaria nela até a
      // pessoa clicar em outro lugar, e a nav não sumiria mais ao rolar.
      onFocusCapture: (event) => setFocused(event.target.matches(':focus-visible')),
      onBlurCapture: (event) => {
        // O foco só saiu da nav se não foi para outro controle dentro dela.
        if (!event.currentTarget.contains(event.relatedTarget as Node | null)) setFocused(false);
      },
    },
  };
}
