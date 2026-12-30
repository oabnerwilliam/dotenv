import { detectadoDiverge } from '@env/shared';
import { Check, TriangleAlert } from 'lucide-react';
import { useCallback, useState } from 'react';
import { tempoRelativo } from '../../../lib/tempo';
import { dateLabel } from '../utils/functions';
import type { ServiceEditing, ServiceRowProps } from '../utils/types';

export const useServiceRow = ({ service, now, checked, diverges }: ServiceRowProps) => {
  const { deployedAt, detected } = service;
  const state = diverges ? 'Diverge' : 'Alinhado';
  const StateIcon = diverges ? TriangleAlert : Check;
  // O campo aberto na linha ocupa as colunas de branch, deploy e situação.
  const [editing, setEditing] = useState<ServiceEditing>(null);
  const span = checked ? 3 : 2;
  const editBranch = useCallback((open: boolean) => setEditing(open ? 'branch' : null), []);
  const editDeploy = useCallback((open: boolean) => setEditing(open ? 'deployedAt' : null), []);
  const describeDate = useCallback(
    (value: string | null) => (value ? dateLabel(value, now) : ''),
    [now],
  );

  const deployTitle = deployedAt ? dateLabel(deployedAt, now) : '';
  const deployAgo = deployedAt ? tempoRelativo(new Date(deployedAt), now) : '';
  const showDetected = Boolean(detected && detectadoDiverge(service));
  const detectedTitle = detected ? dateLabel(detected.deployedAt, now) : '';
  const detectedAgo = detected ? tempoRelativo(new Date(detected.deployedAt), now) : '';

  return {
    state,
    StateIcon,
    editing,
    span,
    editBranch,
    editDeploy,
    describeDate,
    deployTitle,
    deployAgo,
    showDetected,
    detectedTitle,
    detectedAgo,
  };
};
