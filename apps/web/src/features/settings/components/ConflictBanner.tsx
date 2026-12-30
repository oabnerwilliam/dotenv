import { RefreshCw } from 'lucide-react';
import { Banner } from '../../../components/ui/Banner';
import { Button } from '../../../components/ui/Button';
import { useConflictBanner } from '../hooks/useConflictBanner';
import type { ConflictBannerProps } from '../utils/types';

/** A faixa do conflito, com "Recarregar". O foco vai ao botão quando ela aparece. */
export const ConflictBanner = ({ conflict, changedTitle, goneTitle }: ConflictBannerProps) => {
  const { reloadButton, reloadOnce } = useConflictBanner(conflict);

  if (!conflict.visible) return null;
  if (conflict.gone) {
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
          ref={reloadButton}
          variant="orange"
          size="sm"
          aria-disabled={conflict.reloading}
          onClick={reloadOnce}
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
};
