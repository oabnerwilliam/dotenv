import { Link as LinkIcon } from 'lucide-react';
import { IconButton } from '../../../components/ui/IconButton';
import { useCopyLinkButton } from '../hooks/useCopyLinkButton';
import { COPY_LINK_LABEL } from '../utils/constants';
import type { CopyLinkButtonProps } from '../utils/types';

/**
 * Copia o endereço completo de `path`. Sem `?acao` nem `?destaque`: quem recebe o link vê o
 * ambiente, e não o que estava aberto na tela de quem mandou.
 */
export const CopyLinkButton = ({ path }: CopyLinkButtonProps) => {
  const { result, copy } = useCopyLinkButton(path);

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
      <IconButton label={COPY_LINK_LABEL} title={COPY_LINK_LABEL} onClick={copy}>
        <LinkIcon aria-hidden="true" size={18} strokeWidth={1.8} />
      </IconButton>
    </>
  );
};
