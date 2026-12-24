// A página que chega dentro da casca. Ela anima ao ser montada, sem olhar o endereço: quem recria a
// tela a cada caminho é o `PageChunk` (e o `ProjectScope`, ao trocar de projeto), e abrir um
// ambiente não remonta o board. A primeira página aberta não é uma troca: nela as peças caem (CSS,
// em `index.css`).
import { useIsFetching } from '@tanstack/react-query';
import { domAnimation, LazyMotion } from 'motion/react';
import * as m from 'motion/react-m';
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
  type ReactNode,
} from 'react';
import { pageMotion } from '../../lib/motion';
import { usePrefersReducedMotion } from '../../lib/usePrefersReducedMotion';

// Depois de tudo carregado, o tempo da peça mais atrasada para assentar (ver `index.css`).
const FALL_WINDOW_MS = 1200;

type PageShown = { shown: boolean; markShown: () => void };

/** Já apareceu alguma página nesta casca? A primeira não é uma troca. */
export const PageShownContext = createContext<PageShown | null>(null);

/**
 * Avisa quando não há mais o que carregar e as peças já assentaram. Sem esse fim, um card que
 * mudasse de coluna (e é recriado) cairia de novo.
 */
function OpeningEnd({ onEnd }: { onEnd: () => void }) {
  const fetching = useIsFetching();

  useEffect(() => {
    if (fetching > 0) return;
    const timer = setTimeout(onEnd, FALL_WINDOW_MS);
    return () => clearTimeout(timer);
  }, [fetching, onEnd]);

  return null;
}

export function PageEnter({ children }: { children: ReactNode }) {
  const shell = useContext(PageShownContext);
  // Decidido na montagem: depois dela a resposta muda, e a página não deve mudar junto.
  const [first] = useState(() => shell !== null && !shell.shown);
  const reduced = usePrefersReducedMotion();

  const markShown = shell?.markShown;
  useEffect(() => markShown?.(), [markShown]);

  const [opening, setOpening] = useState(first);
  const endOpening = useCallback(() => setOpening(false), []);

  const still = shell === null || first || reduced;

  return (
    <LazyMotion features={domAnimation}>
      <m.div
        data-page-enter=""
        data-first-open={opening ? '' : undefined}
        // O mesmo espaçamento que a casca dá entre os blocos.
        className="flex w-full flex-col gap-5"
        initial={still ? false : pageMotion.initial}
        animate={pageMotion.animate}
      >
        {children}
      </m.div>
      {opening && <OpeningEnd onEnd={endOpening} />}
    </LazyMotion>
  );
}
