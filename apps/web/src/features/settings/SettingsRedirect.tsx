import { Navigate } from 'react-router';
import { useProject } from '../projects/ProjectScope';
import { settingsPath } from './settingsPages';

/** Leva à primeira subpágina sem deixar o endereço de origem no histórico (o "Voltar" não volta a ele). */
export function SettingsRedirect() {
  const { slug } = useProject();
  return <Navigate to={settingsPath(slug)} replace />;
}
