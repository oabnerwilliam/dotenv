import { useEffect, useRef } from 'react';
import { Banner } from '../../components/ui/Banner';
import { Button } from '../../components/ui/Button';
import { useSubmitFailure } from '../../lib/useSubmitFailure';

/** A faixa de um envio que falhou depois de o modal (ou a página) que o fez ter saído. */
export function SubmitFailureNotice() {
  const { failure, dismiss } = useSubmitFailure();
  const box = useRef<HTMLDivElement>(null);

  // A faixa fica no alto da página: com ela rolada, o aviso nasceria fora da vista.
  useEffect(() => {
    if (failure) box.current?.scrollIntoView?.({ block: 'nearest' });
  }, [failure]);

  if (!failure) return null;

  return (
    <div ref={box}>
      <Banner
        status="bloqueado"
        title={failure.title}
        actions={
          <Button variant="ghost" size="sm" aria-label="Fechar aviso" onClick={dismiss}>
            Fechar
          </Button>
        }
      >
        {failure.message}
      </Banner>
    </div>
  );
}
