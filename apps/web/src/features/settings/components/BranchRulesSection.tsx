import { Controller } from 'react-hook-form';
import { Button } from '../../../components/ui/Button';
import { Field } from '../../../components/ui/Field';
import { Select } from '../../../components/ui/Select';
import { Switch } from '../../../components/ui/Switch';
import { useBranchRulesSection } from '../hooks/useBranchRulesSection';
import { DURATION_OPTIONS } from '../utils/constants';
import type { SectionProps } from '../utils/types';
import { RulesSection } from './RulesSection';

/** O que vale para as branches (consistência e ticket) e o prazo padrão da reserva. */
export const BranchRulesSection = (props: SectionProps) => {
  const { section, suggested, showSuggestion, applySuggestion } = useBranchRulesSection(props);
  const { control, register, errors, changed } = section;

  return (
    <RulesSection
      title="Branches e reserva"
      section={section}
      canEdit={props.canEdit}
      save={{ label: 'Salvar', name: 'Salvar branches e reserva' }}
      discardName="Descartar branches e reserva"
      sendingText="Salvando as regras…"
      savedText="Regras salvas."
      failureTitle="Não foi possível salvar as regras"
    >
      <Controller
        control={control}
        name="validateConsistency"
        rules={{ onChange: changed }}
        render={({ field }) => (
          <Switch
            label="Validar consistência de branch entre os serviços"
            checked={field.value}
            onCheckedChange={field.onChange}
            onBlur={field.onBlur}
            ref={field.ref}
          />
        )}
      />
      <Field
        label="Padrão do código do ticket na branch"
        mono
        autoComplete="off"
        autoCapitalize="none"
        autoCorrect="off"
        spellCheck={false}
        hint="Usado para achar o ticket quando as branches têm nomes diferentes"
        error={errors.ticketRegex?.message}
        {...register('ticketRegex', { onChange: changed })}
      />
      {showSuggestion && (
        <div className="-mt-2 flex flex-wrap items-center gap-x-3 gap-y-2 text-[13px] text-fg-muted">
          <span>
            A conexão de tarefas do projeto sugere{' '}
            <code className="font-mono text-fg wrap-anywhere">{suggested}</code>.
          </span>
          <Button variant="ghost" size="sm" onClick={applySuggestion}>
            Usar o padrão da plataforma
          </Button>
        </div>
      )}
      <div className="max-w-[260px]">
        <Controller
          control={control}
          name="defaultDuration"
          rules={{ onChange: changed }}
          render={({ field }) => (
            <Select
              label="Prazo padrão da reserva"
              options={DURATION_OPTIONS}
              value={field.value}
              onValueChange={field.onChange}
              onBlur={field.onBlur}
              ref={field.ref}
              error={errors.defaultDuration?.message}
            />
          )}
        />
      </div>
    </RulesSection>
  );
};
