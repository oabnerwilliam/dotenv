// O aviso "outra pessoa alterou" de um formulário das Configurações: aparece quando a API recusa
// a gravação por versão velha (409) e some quando a pessoa recarrega os dados atuais.
import { useCallback, useState } from 'react';
import type { UseConflictOptions } from '../utils/types';

export const useConflict = <T>({ fetchFresh, apply }: UseConflictOptions<T>) => {
  const [conflict, setConflict] = useState(false);
  const [reloading, setReloading] = useState(false);
  // O item sumiu enquanto a pessoa editava: recarregar não traz nada.
  const [gone, setGone] = useState(false);
  const [failed, setFailed] = useState(false);

  const clear = useCallback(() => {
    setConflict(false);
    setGone(false);
    setFailed(false);
  }, []);

  const show = useCallback(() => {
    setConflict(true);
    setGone(false);
    setFailed(false);
  }, []);

  const reload = useCallback(async () => {
    if (reloading) return;
    setReloading(true);
    setFailed(false);
    try {
      const fresh = await fetchFresh();
      if (fresh === undefined) {
        setGone(true);
        return;
      }
      apply(fresh);
      setConflict(false);
    } catch {
      setFailed(true);
    } finally {
      setReloading(false);
    }
  }, [reloading, fetchFresh, apply]);

  return {
    /** A faixa está na tela. */
    visible: conflict,
    gone,
    failed,
    reloading,
    reload,
    show,
    clear,
  };
};
