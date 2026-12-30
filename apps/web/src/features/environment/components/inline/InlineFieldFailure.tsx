import { Button } from '../../../../components/ui/Button';
import { FieldError } from '../../../../components/ui/fieldParts';
import type { InlineFieldFailureProps } from '../../utils/types';

/** O envio falhou: tentar de novo ou descartar o que foi digitado. */
export const InlineFieldFailure = ({
  id,
  message,
  onRetry,
  onDiscard,
}: InlineFieldFailureProps) => (
  <>
    <div id={id} role="alert">
      <FieldError id={`${id}-text`}>{message}</FieldError>
    </div>
    <div className="flex flex-wrap gap-2">
      <Button variant="accent" size="row" prompt onClick={onRetry}>
        Tentar de novo
      </Button>
      <Button variant="ghost" size="row" onClick={onDiscard}>
        Descartar
      </Button>
    </div>
  </>
);
