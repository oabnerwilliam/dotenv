import { useEffect, useState } from 'react';
import { Navigate, useLocation } from 'react-router';
import { SessionLoading } from '../app/layout/SessionLoading';
import { clearAddFailure, hasAddFailure, hasAuthError } from '../lib/accounts';
import { useSession } from '../lib/auth';
import { clearReturnPath, readReturnPath } from '../lib/returnPath';
import { activeAccount } from '../lib/supabase';

/** Volta do Google. A troca do código pela sessão é do `supabase-js`; aqui só se espera. */
export function AuthCallbackPage() {
  const session = useSession();
  const location = useLocation();
  // Lidos na primeira renderização, antes de a conta nova ser registrada e de o aviso consumir a
  // marca. Uma conta adicionada começa em `/`: o destino guardado seria de outra.
  const [destination] = useState(() => (activeAccount.adding ? '/' : readReturnPath()));
  const [addFailed] = useState(hasAddFailure);
  const failed = hasAuthError(location);
  const done = !failed && session.status === 'signed_in';
  const nobody = failed && session.status === 'signed_out';

  useEffect(() => {
    if (done) clearReturnPath();
  }, [done]);

  // Sem conta anterior, a faixa é a do login: o aviso da casca não aparece depois.
  useEffect(() => {
    if (nobody) clearAddFailure();
  }, [nobody]);

  // Falhou ao adicionar uma conta: a anterior continua valendo, e a casca mostra o aviso.
  if (failed && addFailed) {
    if (session.status === 'loading') return <SessionLoading />;
    if (session.status === 'signed_in') return <Navigate to="/" replace />;
  }
  if (failed || session.status === 'signed_out') {
    return <Navigate to="/login" replace state={{ loginFailed: true }} />;
  }
  if (session.status === 'loading') return <SessionLoading />;
  return <Navigate to={destination} replace />;
}
