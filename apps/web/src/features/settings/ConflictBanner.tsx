import { RefreshCw } from 'lucide-react';
import { useEffect, useRef } from 'react';
import { Banner } from '../../components/ui/Banner';
import { Button } from '../../components/ui/Button';
import type { useConflict } from './useConflict';

type ConflictBannerProps = {
  conflict: ReturnType<typeof useConflict>;
  /** O que mudou, como "Outra pessoa alterou este serviço". */
  changedTitle: string;
  /** O que aconteceu se sumiu, como "Este serviço não existe mais". */
  goneTitle: string;
};

/** A faixa do conflito, com "Recarregar". O foco vai ao botão quando ela aparece. */
export function ConflictBanner({ conflict, changedTitle, goneTitle }: ConflictBannerProps) {
  const reload = useRef<HTMLButtonElement>(null);
  const { visible, gone } = conflict;
  useEffect(() => {
    if (visible && !gone) reload.current?.focus();
  }, [visible, gone]);

  if (!visible) return null;
  if (gone) {
    return (
      <Banner status="bloqueado" title={goneTitle}>
        Feche esta janela para ver a lista atual. O que você digitou não será salvo.
      </Banner>
    );
  }
  return (
    <Banner
      status="bloqueado"
      title={changedTitle}
      actions={
        <Button
          ref={reload}
          variant="orange"
          size="sm"
          aria-disabled={conflict.reloading}
          onClick={() => {
            if (!conflict.reloading) void conflict.reload();
          }}
        >
          <RefreshCw aria-hidden="true" size={16} strokeWidth={1.8} />
          Recarregar
        </Button>
      }
    >
      {conflict.failed
        ? 'Não foi possível recarregar agora. Confira sua conexão e tente de novo. '
        : ''}
      Nada foi salvo. Seus campos ficam como estão até você recarregar; ao recarregar, eles passam a
      mostrar os dados atuais.
    </Banner>
  );
}
