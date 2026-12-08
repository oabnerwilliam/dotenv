import { useEffect, useRef, type ReactNode } from 'react';
import { Banner } from './Banner';

/**
 * A faixa de falha geral de um modal. O corpo do modal rola sozinho quando falta altura (tela
 * de 375×667, por exemplo), e a faixa nasce no fim dele: ao aparecer, ela é levada à vista.
 */
export function ModalFailure({ title, children }: { title: string; children: ReactNode }) {
  const box = useRef<HTMLDivElement>(null);

  useEffect(() => {
    // `nearest`: se já está visível, nada se mexe. Sem `scrollIntoView` (jsdom), nada a fazer.
    box.current?.scrollIntoView?.({ block: 'nearest' });
  }, []);

  return (
    <div ref={box}>
      <Banner status="bloqueado" title={title}>
        {children}
      </Banner>
    </div>
  );
}
