import { useCallback } from 'react';
import { useWatch } from 'react-hook-form';
import { BRANCH_RULES_FIELDS } from '../utils/constants';
import type { RulesSectionOptions } from '../utils/types';
import { useRulesSection } from './useRulesSection';

export const useBranchRulesSection = (options: RulesSectionOptions) => {
  const section = useRulesSection(BRANCH_RULES_FIELDS, options);
  const { control, changed, setValue, setFocus, stored } = section;

  // O padrão que a conexão de tarefas do projeto sugere, enquanto o campo ainda for outro.
  const typedRegex = useWatch({ control, name: 'ticketRegex' });
  const suggested = stored.suggestedTicketRegex;
  const showSuggestion = suggested !== null && typedRegex.trim() !== suggested;
  const applySuggestion = useCallback(() => {
    if (suggested === null) return;
    // Só preenche o campo: ainda é preciso salvar.
    setValue('ticketRegex', suggested, { shouldDirty: true, shouldValidate: true });
    changed();
    setFocus('ticketRegex');
  }, [suggested, setValue, changed, setFocus]);

  return { section, suggested, showSuggestion, applySuggestion };
};
