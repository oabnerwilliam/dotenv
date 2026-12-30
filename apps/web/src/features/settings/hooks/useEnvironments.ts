import { environmentListSchema } from '@env/shared';
import { useSettingsQuery } from './useSettingsQuery';

/** Os ambientes ativos do projeto, na ordem da API (por nome). */
export const useEnvironments = () => useSettingsQuery('environments', environmentListSchema);
