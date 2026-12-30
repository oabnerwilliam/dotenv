import { TriangleAlert } from 'lucide-react';
import { Button } from '../../../../components/ui/Button';
import type { InlineFieldTakenProps } from '../../utils/types';

/** Outra pessoa mudou o mesmo campo: a pessoa escolhe qual valor fica. */
export const InlineFieldTaken = ({ id, value, onSaveMine, onKeep }: InlineFieldTakenProps) => (
  <>
    <div
      id={id}
      role="alert"
      className="flex w-full gap-2.5 rounded-md border border-bloqueado/32 bg-bloqueado/10 px-3.5 py-3 text-[13.5px] leading-normal"
    >
      <TriangleAlert
        aria-hidden="true"
        size={18}
        strokeWidth={1.8}
        className="mt-0.5 shrink-0 text-bloqueado"
      />
      <p className="min-w-0 wrap-anywhere">
        Outra pessoa mudou este campo. Agora está <strong>{value || 'vazio'}</strong>
        {value.endsWith('.') ? '' : '.'}
      </p>
    </div>
    <div className="flex flex-wrap gap-2">
      <Button variant="orange" size="row" onClick={onSaveMine}>
        Salvar o meu
      </Button>
      <Button variant="ghost" size="row" onClick={onKeep}>
        Manter o atual
      </Button>
    </div>
  </>
);
