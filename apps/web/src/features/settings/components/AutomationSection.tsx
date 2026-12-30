import { useRulesSection } from '../hooks/useRulesSection';
import { AUTOMATION_FIELDS, AUTOMATION_OPTIONS } from '../utils/constants';
import type { SectionProps } from '../utils/types';
import { AutomationSwitch } from './AutomationSwitch';
import { RulesSection } from './RulesSection';

/**
 * As automações que preenchem o ambiente sozinhas (fase 2, história 26): ligadas por padrão, para a
 * equipe desligar o que prefere controlar à mão. Desligar vale dali em diante.
 */
export const AutomationSection = ({ canEdit, ...options }: SectionProps) => {
  const section = useRulesSection(AUTOMATION_FIELDS, options);

  return (
    <RulesSection
      title="Automações"
      section={section}
      canEdit={canEdit}
      save={{ label: 'Salvar automações' }}
      discardName="Descartar automações"
      sendingText="Salvando as automações…"
      savedText="Automações salvas."
      failureTitle="Não foi possível salvar as automações"
    >
      <p className="text-[13.5px] leading-normal text-fg-muted">
        Ligadas por padrão. Desligar não desfaz o que já foi preenchido.
      </p>
      {AUTOMATION_OPTIONS.map((option) => (
        <AutomationSwitch
          key={option.name}
          control={section.control}
          onChange={section.changed}
          {...option}
        />
      ))}
    </RulesSection>
  );
};
