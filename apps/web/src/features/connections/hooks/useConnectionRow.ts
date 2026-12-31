import { useCallback } from 'react';
import { displayError } from '../../../lib/mutations';
import { DATE } from '../utils/constants';
import type { ConnectionRowProps } from '../utils/types';
import { useProviders } from './useProviders';
import { useTestConnection } from './useTestConnection';

export const useConnectionRow = ({ connection }: Pick<ConnectionRowProps, 'connection'>) => {
  const { baseUrl, lastCheckedAt } = connection;
  const test = useTestConnection(connection.id);
  // Sem a lista de plataformas (ainda carregando ou com erro), o teste fica indisponível.
  const providers = useProviders();
  const canTest = providers.data?.find((p) => p.id === connection.provider)?.canTest === true;
  const { mutate, isPending } = test;
  const runTest = useCallback(() => {
    if (canTest && !isPending) mutate();
  }, [canTest, isPending, mutate]);

  return {
    address: baseUrl?.replace(/^https:\/\//, ''),
    checkedOn: lastCheckedAt ? DATE.format(new Date(lastCheckedAt)) : null,
    testError: test.error ? displayError(test.error).message : null,
    testedState: test.data?.state,
    testBlocked: !canTest || isPending,
    testTitle: canTest ? undefined : 'Em breve',
    testLabel: !canTest ? 'Testar (em breve)' : isPending ? 'Testando…' : 'Testar',
    runTest,
  };
};
