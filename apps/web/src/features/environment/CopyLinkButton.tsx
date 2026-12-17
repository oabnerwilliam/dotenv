import { Link as LinkIcon } from 'lucide-react';
import { useEffect, useState } from 'react';
import { IconButton } from '../../components/ui/IconButton';
import { copyText } from '../../lib/copyText';

const FEEDBACK_MS = 4000;
const LABEL = 'Copiar link do ambiente';

/**
 * Copia o endereço completo de `path`. Sem `?acao` nem `?destaque`: quem recebe o link vê o
 * ambiente, e não o que estava aberto na tela de quem mandou.
 */
export function CopyLinkButton({ path }: { path: string }) {
  const [result, setResult] = useState<'copied' | 'failed' | null>(null);

  // O aviso some sozinho, para não ficar na tela depois de a pessoa já ter colado.
  useEffect(() => {
    if (!result) return;
    const timer = setTimeout(() => setResult(null), FEEDBACK_MS);
    return () => clearTimeout(timer);
  }, [result]);

  async function copy() {
    setResult((await copyText(window.location.origin + path)) ? 'copied' : 'failed');
  }

  return (
    <>
      {/*
        Existe antes de ter texto, para o leitor de tela anunciar; vazia, não ocupa espaço. Abaixo
        de 768px, vai para uma linha própria, sem espremer o caminho ao lado.
      */}
      <p
        role="status"
        className="text-right text-[13.5px] text-fg-muted empty:sr-only max-md:order-last max-md:basis-full"
      >
        {result === 'copied' && 'Link copiado'}
        {result === 'failed' && 'Não foi possível copiar o link.'}
      </p>
      <IconButton label={LABEL} title={LABEL} onClick={() => void copy()}>
        <LinkIcon aria-hidden="true" size={18} strokeWidth={1.8} />
      </IconButton>
    </>
  );
}
