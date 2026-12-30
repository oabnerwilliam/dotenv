import { USE_NEEDS_DEV, type EnvironmentView } from '@env/shared';
import { useCallback, useEffect, useId, useRef, useState } from 'react';
import type { FlushResult } from '../utils/types';
import { useInlineEdits } from './useInlineEdits';

export const useUsageMenu = ({ status, usage, dev }: EnvironmentView) => {
  const { save, register } = useInlineEdits();
  const id = useId();
  const trigger = useRef<HTMLButtonElement>(null);
  const inflight = useRef<Promise<FlushResult> | null>(null);
  // A recusa fica até outra tentativa, até o uso mudar ou, a do Dev que falta, até haver um Dev.
  // Não vai pela `version`: o 409 que leva à recusa, ou um deploy, a mudam logo antes.
  const [failure, setFailure] = useState<{
    message: string;
    usage: string;
    shown?: boolean;
  } | null>(null);
  const covered = status === 'reservado' || status === 'bloqueado';

  // Um botão que confere a versão, ou o fechamento do modal, espera o envio em andamento.
  useEffect(
    () =>
      register({
        isOpen: () => inflight.current !== null,
        flush: () => inflight.current ?? Promise.resolve('clean'),
        focus: () => trigger.current?.focus(),
      }),
    [register],
  );

  const choose = useCallback(
    (next: string) => {
      if (inflight.current || next === usage) return;
      setFailure(null);
      inflight.current = save({ kind: 'usage' }, usage, next).then((outcome) => {
        inflight.current = null;
        if (outcome.status === 'failed') {
          setFailure({ message: outcome.message, usage });
          return 'blocked';
        }
        return 'saved';
      });
    },
    [save, usage],
  );

  const holds =
    failure !== null && failure.usage === usage && !(failure.message === USE_NEEDS_DEV && dev);
  // Depois de aparecer, o que a desfaz a apaga, senão ela voltaria sozinha. Antes de aparecer,
  // não: o board já sem o Dev pode chegar um instante depois da recusa.
  if (failure && holds && !failure.shown) setFailure({ ...failure, shown: true });
  if (failure?.shown && !holds) setFailure(null);
  const refusal = holds ? failure.message : null;

  return {
    noteId: `${id}-note`,
    errorId: `${id}-error`,
    trigger,
    covered,
    choose,
    refusal,
  };
};
