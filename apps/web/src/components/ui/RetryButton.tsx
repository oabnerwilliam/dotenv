import { RefreshCw } from 'lucide-react';
import { Button } from './Button';

export type RetryProps = { retrying: boolean; onRetry: () => void };

/**
 * A ação das faixas de falha de carregamento. Durante a nova tentativa fica desativada só por
 * `aria-disabled`: `disabled` tiraria o foco do botão e o jogaria no `body`.
 */
export function RetryButton({ retrying, onRetry }: RetryProps) {
  return (
    <Button
      variant="orange"
      size="sm"
      aria-disabled={retrying}
      onClick={() => {
        if (!retrying) onRetry();
      }}
    >
      <RefreshCw aria-hidden="true" size={16} strokeWidth={1.8} />
      Tentar de novo
    </Button>
  );
}
