// O aviso "outra pessoa alterou" de um formulário das Configurações: aparece quando a API recusa
// a gravação por versão velha (409) e some quando a pessoa recarrega os dados atuais.
import { useCallback, useState } from 'react';

type Options<T> = {
  /** Busca os dados atuais; `undefined` quando o item não existe mais. Falha se não houver rede. */
  fetchFresh: () => Promise<T | undefined>;
  /** Põe os dados atuais no formulário e os toma como base da próxima gravação. */
  apply: (fresh: T) => void;
};

export function useConflict<T>({ fetchFresh, apply }: Options<T>) {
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

  async function reload() {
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
  }

  return {
    /** A faixa está na tela. */
    visible: conflict,
    gone,
    failed,
    reloading,
    reload,
    show: () => {
      setConflict(true);
      setGone(false);
      setFailed(false);
    },
    clear,
  };
}
