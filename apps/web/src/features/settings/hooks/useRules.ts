import { rulesResponseSchema } from '@env/shared';
import { useSettingsQuery } from './useSettingsQuery';

/** As regras do projeto. */
export const useRules = () => useSettingsQuery('rules', rulesResponseSchema);
