import { useRef } from 'react';
import { useRules } from './useRules';

export const useRulesPanel = () => {
  const query = useRules();
  const heading = useRef<HTMLHeadingElement>(null);

  return { query, heading, loaded: query.data !== undefined };
};
