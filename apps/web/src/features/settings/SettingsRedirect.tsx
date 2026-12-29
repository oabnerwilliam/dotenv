import { Navigate, useLocation } from 'react-router';
import { useProject } from '../projects/ProjectScope';
import { settingsPath, type SettingsPageSlug } from './settingsPages';

/**
 * Leva a uma subpágina sem deixar o endereço de origem no histórico (o "Voltar" não volta a ele).
 * Com `page`, é o endereço antigo de uma página renomeada: a query segue junto, para o link salvo
 * abrir o mesmo conteúdo. Sem ela, vale a primeira subpágina.
 */
export function SettingsRedirect({ page }: { page?: SettingsPageSlug }) {
  const { slug } = useProject();
  const { search } = useLocation();
  return (
    <Navigate to={{ pathname: settingsPath(slug, page), search: page ? search : '' }} replace />
  );
}
