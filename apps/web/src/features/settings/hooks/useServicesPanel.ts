import { SERVICE_LIMIT, type Service } from '@env/shared';
import { useCallback, useMemo, useRef, useState } from 'react';
import { displayError } from '../../../lib/mutations';
import { useRescueFocus } from '../../../lib/useRescueFocus';
import { useProjectConnections } from '../../projects/hooks/useProjectConnections';
import { SERVICE_LIMIT_MESSAGE } from '../utils/constants';
import type { ServicesOpen, Step } from '../utils/types';
import { useOrderServices } from './useOrderServices';
import { useRepositories } from './useRepositories';
import { useServices } from './useServices';

export const useServicesPanel = () => {
  const query = useServices();
  const heading = useRef<HTMLHeadingElement>(null);
  // Os modais ficam fora do painel: continuam abertos mesmo quando a linha de origem some.
  const [open, setOpen] = useState<ServicesOpen | null>(null);
  const close = useCallback(() => setOpen(null), []);
  // A linha com o foco saiu da lista numa atualização: ele vai para o título. Numa troca de
  // ordem a linha continua no documento, e o React mantém o foco no botão que se moveu.
  const rescueTarget = useCallback(() => heading.current, []);
  const rescueRow = useRescueFocus(rescueTarget);
  const order = useOrderServices();
  // Uma referência, e não `order.isPending`: vale já no segundo clique, antes de a tela mudar.
  const locked = useRef(false);
  const { data } = query;
  const { loaded, complete, repositories } = useRepositories();
  const hasCodeConnection = !!useProjectConnections().data?.code;

  // Só aponta quando a plataforma listou todos. Compara sem maiúsculas (a plataforma não as
  // distingue); o dado exibido não muda.
  const rows = useMemo(() => {
    const known =
      loaded && complete ? new Set(repositories.map((r) => r.externalId.toLowerCase())) : null;
    return (data ?? []).map((service) => ({
      service,
      missing:
        !!known &&
        service.repositoryExternalId !== null &&
        !known.has(service.repositoryExternalId.toLowerCase()),
    }));
  }, [data, loaded, complete, repositories]);

  const { mutate } = order;
  const move = useCallback(
    (from: number, step: Step) => {
      const list = data ?? [];
      const to = from + step;
      if (locked.current || to < 0 || to >= list.length) return;
      locked.current = true;
      const ids = list.map(({ id }) => id);
      [ids[from], ids[to]] = [ids[to]!, ids[from]!];
      mutate(
        { ids, movedId: list[from]!.id },
        {
          onSettled: () => {
            locked.current = false;
          },
        },
      );
    },
    [data, mutate],
  );

  // O nome e a posição vêm da resposta: é o que o servidor gravou.
  const position = order.data?.findIndex(({ id }) => id === order.variables?.movedId) ?? -1;
  const moved = order.data?.[position];

  const openCreate = useCallback(() => setOpen({ kind: 'create' }), []);
  const openImport = useCallback(() => setOpen({ kind: 'import' }), []);
  const openEdit = useCallback((service: Service) => setOpen({ kind: 'edit', service }), []);
  const openRemove = useCallback((service: Service) => setOpen({ kind: 'remove', service }), []);

  return {
    query,
    data,
    rows,
    heading,
    rescueRow,
    hasCodeConnection,
    addBlocked: !!data && data.length >= SERVICE_LIMIT ? SERVICE_LIMIT_MESSAGE : undefined,
    ordering: order.isPending,
    movedText: moved
      ? `${moved.name} movido para a posição ${position + 1} de ${order.data?.length}.`
      : null,
    orderFailure: order.error ? displayError(order.error).message : null,
    move,
    open,
    close,
    openCreate,
    openImport,
    openEdit,
    openRemove,
  };
};
