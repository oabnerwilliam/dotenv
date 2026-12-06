import { Copy } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Button } from '../../components/ui/Button';

const FEEDBACK_MS = 4000;

/** Copia para a área de transferência; `false` se o navegador não deixou (ex.: sem https). */
async function copyText(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    return false;
  }
}

type CopyButtonProps = {
  text: string;
  label: string;
  /** Marca o botão que fica logo abaixo de outro botão, na mesma linha. */
  className?: string;
};

/** O botão e o aviso dele ("Copiado."), numa região `status` que o leitor de tela anuncia. */
export function CopyButton({ text, label, className }: CopyButtonProps) {
  const [result, setResult] = useState<'copied' | 'failed' | null>(null);

  // O aviso some sozinho, para não ficar na tela depois de a pessoa já ter colado.
  useEffect(() => {
    if (!result) return;
    const timer = setTimeout(() => setResult(null), FEEDBACK_MS);
    return () => clearTimeout(timer);
  }, [result]);

  async function copy() {
    setResult((await copyText(text)) ? 'copied' : 'failed');
  }

  return (
    <div className={className ?? 'flex flex-wrap items-center gap-3'}>
      <Button variant="ghost" size="sm" onClick={() => void copy()}>
        <Copy aria-hidden="true" size={16} strokeWidth={1.8} />
        {label}
      </Button>
      <p role="status" className="text-[13px] text-fg-muted">
        {result === 'copied' && <span className="text-livre">Copiado.</span>}
        {result === 'failed' && 'Não foi possível copiar. Selecione o texto e copie à mão.'}
      </p>
    </div>
  );
}
