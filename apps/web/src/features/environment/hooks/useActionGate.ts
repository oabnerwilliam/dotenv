// A ação do endereço (`?acao`) vale agora?
import type { EnvironmentView } from '@env/shared';
import { useEffect, useState } from 'react';
import type { EnvAction } from '../../actions/utils/types';
import { isActionAllowed } from '../utils/functions';

type Gate = {
  action: EnvAction | null;
  status: EnvironmentView['status'];
  mayRelease: boolean;
  /** `/me` já carregou. */
  knowsMember: boolean;
  onChanged: () => void;
};

/** Devolve a ação cujo modal deve estar aberto, ou `null`. */
export const useActionGate = ({ action, status, mayRelease, knowsMember, onChanged }: Gate) => {
  // O modal da ação só abre se a ação vale agora. Um link direto (`?acao=liberar`) de quem não
  // pode liberar, ou de um ambiente que já mudou, não abre o modal: avisa que mudou. Depois de
  // aberto, o modal fica mesmo que o ambiente mude: quem decide é a API (`STATE_CHANGED`).
  const allowed = isActionAllowed(action, status, mayRelease);
  const [accepted, setAccepted] = useState<EnvAction | null>(null);
  if (action && allowed && accepted !== action) setAccepted(action);
  if (!action && accepted) setAccepted(null);
  // Sem `/me` carregado ainda não dá para saber se pode liberar: espera.
  const refused =
    action !== null && !allowed && accepted !== action && (action !== 'liberar' || knowsMember);
  useEffect(() => {
    if (refused) onChanged();
  }, [refused, onChanged]);

  return action !== null && (allowed || accepted === action) ? action : null;
};
