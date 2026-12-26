import type { Rules } from '@env/shared';
import { useId } from 'react';
import { Controller, type Control } from 'react-hook-form';
import { Switch } from '../../components/ui/Switch';
import { RulesSection } from './RulesSection';
import { useRulesSection, type RulesSectionOptions } from './useRulesSection';

const HINT_CLASS = 'text-[12.5px] leading-normal text-fg-muted wrap-anywhere';

type Automation = 'autoMarkInUse' | 'autoFillTicket' | 'autoFollowAssignee';

const OPTIONS: readonly { name: Automation; label: string; hint?: string }[] = [
  { name: 'autoMarkInUse', label: 'Deploy marca o ambiente livre como em uso' },
  {
    name: 'autoFillTicket',
    label: 'Preencher o ticket pela branch do deploy',
    hint: 'Só em ambiente que não está livre e ainda sem ticket. Vale no deploy, no “Usar” e no fim de uma reserva.',
  },
  {
    name: 'autoFollowAssignee',
    label: 'Dev acompanha o responsável do ticket',
    hint: 'Desligado, o responsável aparece ao lado do Dev, com Restaurar.',
  },
];

const FIELDS: readonly (keyof Rules)[] = OPTIONS.map(({ name }) => name);

/**
 * As automações que preenchem o ambiente sozinhas (fase 2, história 26): ligadas por padrão, para a
 * equipe desligar o que prefere controlar à mão. Desligar vale dali em diante.
 */
export function AutomationSection({
  canEdit,
  ...options
}: RulesSectionOptions & { canEdit: boolean }) {
  const section = useRulesSection(FIELDS, options);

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
      {OPTIONS.map((option) => (
        <AutomationSwitch
          key={option.name}
          control={section.control}
          onChange={section.changed}
          {...option}
        />
      ))}
    </RulesSection>
  );
}

type AutomationSwitchProps = {
  control: Control<Rules>;
  onChange: () => void;
  name: Automation;
  label: string;
  hint?: string;
};

function AutomationSwitch({ control, onChange, name, label, hint }: AutomationSwitchProps) {
  const hintId = useId();

  return (
    <div className="flex min-w-0 flex-col gap-0.5">
      <Controller
        control={control}
        name={name}
        rules={{ onChange }}
        render={({ field }) => (
          <Switch
            label={label}
            checked={field.value}
            onCheckedChange={field.onChange}
            onBlur={field.onBlur}
            ref={field.ref}
            describedBy={hint ? hintId : undefined}
          />
        )}
      />
      {hint && (
        <p id={hintId} className={HINT_CLASS}>
          {hint}
        </p>
      )}
    </div>
  );
}
