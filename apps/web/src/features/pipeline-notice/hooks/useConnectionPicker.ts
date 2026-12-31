import { useProjectConnections } from '../../projects/hooks/useProjectConnections';
import type { ConnectionPickerProps } from '../utils/types';

export const useConnectionPicker = ({ provider }: Pick<ConnectionPickerProps, 'provider'>) => {
  const connection = useProjectConnections().data?.code;
  // Os nomes de outra plataforma não servem para autorizar nesta.
  const connectionId = connection?.provider === provider ? connection.id : null;

  return { connectionId };
};
