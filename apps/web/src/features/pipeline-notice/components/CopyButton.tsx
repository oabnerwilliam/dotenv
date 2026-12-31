import { Copy } from 'lucide-react';
import { Button } from '../../../components/ui/Button';
import { useCopyButton } from '../hooks/useCopyButton';
import type { CopyButtonProps } from '../utils/types';

/** O botão e o aviso dele ("Copiado."), numa região `status` que o leitor de tela anuncia. */
export const CopyButton = ({ text, label, className }: CopyButtonProps) => {
  const { result, copy } = useCopyButton({ text });

  return (
    <div className={className ?? 'flex flex-wrap items-center gap-3'}>
      <Button variant="ghost" size="sm" onClick={copy}>
        <Copy aria-hidden="true" size={16} strokeWidth={1.8} />
        {label}
      </Button>
      <p role="status" className="text-[13px] text-fg-muted">
        {result === 'copied' && <span className="text-livre">Copiado.</span>}
        {result === 'failed' && 'Não foi possível copiar. Selecione o texto e copie à mão.'}
      </p>
    </div>
  );
};
