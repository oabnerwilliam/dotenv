import { useEffect, useState, type RefObject } from 'react';

/** Abaixo disto o palco vai para cima dos textos (a mesma medida do `landing.css`). */
const NARROW = '(max-width: 900px)';

/**
 * A faixa fina em que um bloco de texto passa a valer. Lado a lado, ou com o palco solto (janela
 * baixa), é o meio da janela; com o palco preso por cima, é o meio do espaço que sobra embaixo
 * dele, onde o texto está à vista.
 */
function readingBand(stage: HTMLElement | null): string {
  const covering =
    stage !== null &&
    window.matchMedia(NARROW).matches &&
    getComputedStyle(stage).position === 'sticky';
  if (!covering) return '-49% 0px -49% 0px';
  const viewport = document.documentElement.clientHeight;
  const covered = (parseFloat(getComputedStyle(stage).top) || 0) + stage.offsetHeight;
  const middle = Math.round((Math.min(covered, viewport * 0.8) + viewport) / 2);
  const half = Math.max(1, Math.round(viewport * 0.01));
  return `-${middle - half}px 0px -${viewport - middle - half}px 0px`;
}

/**
 * Qual `[data-step]` de `container` está sendo lido. Sem ouvir a rolagem: só um observador, que
 * avisa quando um bloco chega à faixa de leitura. Sem ele no navegador, fica no primeiro.
 */
export function useActiveStep(
  container: RefObject<HTMLElement | null>,
  stage: RefObject<HTMLElement | null>,
): number {
  const [step, setStep] = useState(0);

  useEffect(() => {
    if (!('IntersectionObserver' in window)) return;
    let observer: IntersectionObserver | undefined;
    const observe = () => {
      observer?.disconnect();
      observer = new IntersectionObserver(
        (entries) => {
          for (const entry of entries) {
            if (entry.isIntersecting) setStep(Number((entry.target as HTMLElement).dataset.step));
          }
        },
        { rootMargin: readingBand(stage.current) },
      );
      container.current
        ?.querySelectorAll('[data-step]')
        .forEach((block) => observer?.observe(block));
    };
    observe();
    window.addEventListener('resize', observe);
    return () => {
      window.removeEventListener('resize', observe);
      observer?.disconnect();
    };
  }, [container, stage]);

  return step;
}
