// A cortina: o topo fica preso e esmaece enquanto o resto da página sobe por cima dele.
import { useScroll, useTransform } from 'motion/react';
import { useLayoutEffect, useState, type RefObject } from 'react';

/**
 * Quanto o elemento passa da altura da janela. O topo só pode prender depois dessa rolagem: preso
 * desde o começo, a parte de baixo dele nunca apareceria (celular, janela baixa).
 */
export function useStickyOverflow(ref: RefObject<HTMLElement | null>): number {
  const [overflow, setOverflow] = useState(0);

  useLayoutEffect(() => {
    const element = ref.current;
    if (!element) return;
    // `clientHeight`, e não `innerHeight`: no celular este muda quando a barra do navegador
    // recolhe, e o topo daria um pulo no meio da rolagem.
    const measure = () =>
      setOverflow(Math.max(0, element.offsetHeight - document.documentElement.clientHeight));
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(element);
    window.addEventListener('resize', measure);
    return () => {
      observer.disconnect();
      window.removeEventListener('resize', measure);
    };
  }, [ref]);

  return overflow;
}

/**
 * Opacidade e posição do conteúdo do topo, do começo ao fim do `marker`.
 *
 * A biblioteca só entrega a rolagem ao navegador (sem JavaScript por quadro) com `opacity` e
 * `transform` por extenso, sem função no `useTransform` e com um `offset` que o navegador conheça.
 */
export function useCurtain(marker: RefObject<HTMLElement | null>) {
  const { scrollYProgress } = useScroll({ target: marker, offset: ['start start', 'end start'] });
  const opacity = useTransform(scrollYProgress, [0, 1], [1, 0.12]);
  const transform = useTransform(
    scrollYProgress,
    [0, 1],
    ['scale(1) translateY(0px)', 'scale(0.93) translateY(-28px)'],
  );
  return { opacity, transform };
}
