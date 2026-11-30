import { useState } from 'react';
import { Banner } from '../../components/ui/Banner';
import { RetryButton, type RetryProps } from '../../components/ui/RetryButton';
import { ApiError } from '../../lib/api';
import { AuthLayout } from './AuthLayout';
import { SigningOutStatus, SignOutButton } from './SignOutButton';

type SessionErrorProps = RetryProps & {
  /** A falha do `/me`; `null` enquanto a nova tentativa corre. */
  error: Error | null;
};

/** O `/me` falhou por um motivo que não é a sessão: dá para tentar de novo. */
export function SessionError({ error, retrying, onRetry }: SessionErrorProps) {
  // Durante a nova tentativa o React Query zera o erro: guardamos o último, para o texto não piscar.
  const [lastError, setLastError] = useState(error);
  if (error && error !== lastError) setLastError(error);
  const rateLimited = lastError instanceof ApiError && lastError.status === 429;

  return (
    <AuthLayout>
      <h1 className="sr-only">Falha ao carregar a conta</h1>
      <div className="flex w-full max-w-[560px] flex-col gap-2">
        <Banner
          status="bloqueado"
          title="Não foi possível carregar sua conta"
          actions={
            <>
              <RetryButton retrying={retrying} onRetry={onRetry} />
              {/* Saída para quem não consegue carregar a conta, ou quer entrar com outra. */}
              <SignOutButton size="sm" />
            </>
          }
        >
          {rateLimited
            ? 'Muitas requisições. Aguarde um instante e tente de novo.'
            : 'Confira sua conexão e tente de novo.'}
        </Banner>
        <SigningOutStatus />
      </div>
    </AuthLayout>
  );
}
