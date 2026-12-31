import { useConnectionShortcut } from '../hooks/useConnectionShortcut';
import type { ConnectionShortcutProps } from '../utils/types';
import { RepositoryShortcut } from './RepositoryShortcut';

/**
 * Só com a conexão do projeto na plataforma certa, para não pedir nada à toa. Instalação própria
 * (com endereço base) fica de fora: o job de lá não prova identidade para o .env.
 */
export const ConnectionShortcut = ({ connectionId, ...props }: ConnectionShortcutProps) => {
  const { offered } = useConnectionShortcut(connectionId);
  if (!offered) return null;
  return <RepositoryShortcut {...props} />;
};
