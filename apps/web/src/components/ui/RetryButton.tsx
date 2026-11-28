import { RefreshCw } from 'lucide-react';
import { Button } from './Button';

export type RetryProps = { retrying: boolean; onRetry: () => void };

/** A ação das faixas de falha de carregamento. Fica desativada durante a nova tentativa. */
export function RetryButton({ retrying, onRetry }: RetryProps) {
  return (
    <Button variant="orange" size="sm" disabled={retrying} onClick={onRetry}>
      <RefreshCw aria-hidden="true" size={16} strokeWidth={1.8} />
      Tentar de novo
    </Button>
  );
}
