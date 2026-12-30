import { TriangleAlert } from 'lucide-react';
import { HINT_CLASS } from '../utils/constants';
import type { StatusChoiceNoticeProps } from '../utils/types';

/**
 * O que o leitor de tela anuncia sobre a lista. Um componente só, sempre no mesmo lugar: o React
 * reaproveita o elemento, e o aviso de status sumido é anunciado quando substitui o "Carregando".
 */
export const StatusChoiceNotice = ({ view, missing }: StatusChoiceNoticeProps) => {
  if (view === 'loading') {
    return (
      <p role="status" className={HINT_CLASS}>
        Carregando os status…
      </p>
    );
  }
  if (view !== 'list' || missing.length === 0) return null;

  return (
    <p role="status" className="flex items-start gap-2 text-[13.5px] leading-normal text-fg-soft">
      <TriangleAlert
        aria-hidden="true"
        size={16}
        strokeWidth={1.8}
        className="mt-0.5 shrink-0 text-uso"
      />
      <span>
        {missing.length === 1
          ? 'Um status escolhido não existe mais na plataforma: '
          : 'Alguns status escolhidos não existem mais na plataforma: '}
        <strong className="font-mono font-semibold">{missing.join(', ')}</strong>. Ele não libera
        nada até você escolher outro e salvar.
      </span>
    </p>
  );
};
