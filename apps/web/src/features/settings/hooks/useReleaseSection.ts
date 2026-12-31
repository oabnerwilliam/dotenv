import { useId } from 'react';
import { useWatch } from 'react-hook-form';
import { useProjectConnections } from '../../projects/hooks/useProjectConnections';
import { NO_KEY, NO_TRACKER, RELEASE_FIELDS } from '../utils/constants';
import type { SectionProps } from '../utils/types';
import { useRulesSection } from './useRulesSection';

export const useReleaseSection = ({ canEdit, ...options }: SectionProps) => {
  const section = useRulesSection(RELEASE_FIELDS, options);
  const { control, stored } = section;
  const releaseOnStatus = useWatch({ control, name: 'releaseOnStatus' });
  const reasonId = useId();

  // Sem a chave salva ou sem a conexão não há status para escolher. A conexão vence: sem ela,
  // salvar a chave não adianta. Enquanto a consulta não chega, só a chave é conferida.
  const noTracker = useProjectConnections().data?.tracker === null;
  const reason = noTracker ? NO_TRACKER : stored.trackerProjectKey === '' ? NO_KEY : null;
  // Ligado (agora ou no que está salvo), continua podendo ser desligado e religado.
  const locked = canEdit && reason !== null && !releaseOnStatus && !stored.releaseOnStatus;

  return { section, releaseOnStatus, reasonId, reason, locked };
};
