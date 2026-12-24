// A página que chega dentro da casca. Ela anima ao ser montada, sem olhar o endereço: quem recria a
// tela a cada caminho é o `PageChunk` (e o `ProjectScope`, ao trocar de projeto), e abrir um
// ambiente não remonta o board. Na primeira página aberta, e ao entrar num projeto, as peças caem
// (CSS, em `index.css`); nas outras, a página sobe.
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
import { useParams } from 'react-router';
import { pageMotion } from '../../lib/motion';
import { usePrefersReducedMotion } from '../../lib/usePrefersReducedMotion';

// Depois de tudo carregado, o tempo da peça mais atrasada para assentar (ver `index.css`).
const FALL_WINDOW_MS = 1200;

type PageShown = {
  /** O projeto da última página (`null` fora de um projeto); `undefined` antes da primeira. */
  last: string | null | undefined;
  show: (project: string | null) => void;
};

/** O que a casca já mostrou: é o que diz se a página que chega é uma troca ou uma entrada. */
export const PageShownContext = createContext<PageShown | null>(null);

/**
 * Avisa quando não há mais o que carregar e as peças já assentaram. Sem esse fim, um card que
 * mudasse de coluna (e é recriado) cairia de novo.
 */
function FallEnd({ onEnd }: { onEnd: () => void }) {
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
  const project = useParams().projeto ?? null;
  // Cai a primeira página da casca e a que entra num projeto (outro, ou vindo das telas da
  // equipe). Decidido na montagem: depois dela a resposta muda, e a página não deve mudar junto.
  const [falls] = useState(
    () =>
      shell !== null &&
      (shell.last === undefined || (project !== null && shell.last !== project)),
  );
  const reduced = usePrefersReducedMotion();

  const show = shell?.show;
  useEffect(() => show?.(project), [show, project]);

  const [falling, setFalling] = useState(falls);
  const endFall = useCallback(() => setFalling(false), []);

  const still = shell === null || falls || reduced;

  return (
    <LazyMotion features={domAnimation}>
      <m.div
        data-page-enter=""
        data-falling={falling ? '' : undefined}
        // O mesmo espaçamento que a casca dá entre os blocos.
        className="flex w-full flex-col gap-5"
        initial={still ? false : pageMotion.initial}
        animate={pageMotion.animate}
      >
        {children}
      </m.div>
      {falling && <FallEnd onEnd={endFall} />}
    </LazyMotion>
  );
}
