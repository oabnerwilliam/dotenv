import { useConnectionPicker } from '../hooks/useConnectionPicker';
import type { ConnectionPickerProps } from '../utils/types';
import { ConnectionShortcut } from './ConnectionShortcut';

/**
 * "Escolher da conexão": um atalho que preenche o campo "Repositório", como no modal de serviço. O
 * campo segue livre, porque a autorização não depende de conexão: sem ela, nada aparece aqui.
 */
export const ConnectionPicker = (props: ConnectionPickerProps) => {
  const { connectionId } = useConnectionPicker(props);
  if (connectionId === null) return null;
  return <ConnectionShortcut connectionId={connectionId} {...props} />;
};
