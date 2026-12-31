import { useMemo } from 'react';
import { useRepositories } from '../../settings/hooks/useRepositories';
import type { ConnectionPickerProps } from '../utils/types';

export const useRepositoryShortcut = ({
  provider,
  authorized,
}: Pick<ConnectionPickerProps, 'provider' | 'authorized'>) => {
  const { repositories, failed, loaded, complete } = useRepositories();
  const options = useMemo(() => {
    const taken = new Set(
      authorized
        .filter((item) => item.provider === provider)
        .map((item) => item.name.toLowerCase()),
    );
    return repositories
      .filter(({ externalId }) => !taken.has(externalId.toLowerCase()))
      .map(({ externalId }) => ({ value: externalId, label: externalId }));
  }, [repositories, authorized, provider]);
  const warning = failed
    ? 'Não foi possível ler a lista da conexão agora. Digite o repositório.'
    : loaded && !complete
      ? 'Há mais repositórios do que os listados. Se não achar o seu, digite.'
      : null;

  return { options, warning };
};
