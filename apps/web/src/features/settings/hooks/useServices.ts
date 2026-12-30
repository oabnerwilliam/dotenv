import { serviceListSchema } from '@env/shared';
import { useSettingsQuery } from './useSettingsQuery';

/** Os serviços do projeto, na ordem escolhida pela equipe. */
export const useServices = () => useSettingsQuery('services', serviceListSchema);
