import { useConnections } from '../../connections/hooks/useConnections';

export const useConnectionShortcut = (connectionId: string) => {
  const connections = useConnections().data;
  // Sem a lista das conexões não se sabe o endereço: não se oferece nada.
  const offered = connections?.find(({ id }) => id === connectionId)?.baseUrl === null;

  return { offered };
};
