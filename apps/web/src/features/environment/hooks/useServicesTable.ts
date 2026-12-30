import type { EnvironmentView } from '@env/shared';
import { useCallback, useMemo } from 'react';
import { useRescueFocus } from '../../../lib/useRescueFocus';

export const useServicesTable = ({ services, consistency }: EnvironmentView) => {
  const now = new Date();
  // "Restaurar" deu certo e o botão sumiu com o foco nele: o foco vai ao nome do serviço.
  const rescueTarget = useCallback((lost: Element) => {
    const id = lost.getAttribute('data-restore');
    return id ? document.querySelector<HTMLElement>(`th[data-service="${CSS.escape(id)}"]`) : null;
  }, []);
  const rescue = useRescueFocus(rescueTarget);
  const rows = useMemo(
    () =>
      services.map((service) => ({
        service,
        diverges: consistency?.divergentes.includes(service.name) ?? false,
      })),
    [services, consistency],
  );

  return { rows, rescue, now };
};
