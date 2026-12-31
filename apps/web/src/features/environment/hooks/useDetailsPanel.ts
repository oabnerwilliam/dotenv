import { devDetectadoDiverge, type EnvironmentView } from '@env/shared';
import { useCallback, useId, useMemo } from 'react';
import { tempoRelativo } from '../../../lib/tempo';
import { useRescueFocus } from '../../../lib/useRescueFocus';
import { useMembers } from '../../members/hooks/useMembers';
import { dateLabel } from '../utils/functions';

export const useDetailsPanel = (environment: EnvironmentView) => {
  const { dev, qa, devDetected, reservation, block, statusSince, lastDeployAt } = environment;
  const headingId = useId();
  const now = new Date();
  const showDetected =
    devDetected !== null &&
    devDetectadoDiverge(dev?.name ?? null, dev?.origin ?? 'manual', devDetected);
  // "Restaurar" deu certo e o botão sumiu com o foco nele: o foco vai ao nome do Dev.
  const rescueTarget = useCallback(
    (lost: Element) =>
      lost.getAttribute('data-restore') === 'dev'
        ? document.querySelector<HTMLElement>('[data-person="Dev"]')
        : null,
    [],
  );
  const rescue = useRescueFocus(rescueTarget);

  const members = useMembers();
  const memberNames = useMemo(
    () => members.data?.members.map((member) => member.name) ?? [],
    [members.data],
  );
  const people = useMemo(
    () =>
      [
        { role: 'Dev', kind: 'dev', who: dev },
        { role: 'QA', kind: 'qa', who: qa },
      ] as const,
    [dev, qa],
  );

  const expires =
    reservation && (reservation.expiresAt ? dateLabel(reservation.expiresAt, now) : 'até liberar');
  const forecast = block?.forecast && dateLabel(block.forecast, now);
  const since = dateLabel(statusSince, now);
  const lastDeployTitle = lastDeployAt ? dateLabel(lastDeployAt, now) : '';
  const lastDeployAgo = lastDeployAt ? tempoRelativo(new Date(lastDeployAt), now) : '';

  return {
    headingId,
    rescue,
    people,
    memberNames,
    showDetected,
    expires,
    forecast,
    since,
    lastDeployTitle,
    lastDeployAgo,
  };
};
