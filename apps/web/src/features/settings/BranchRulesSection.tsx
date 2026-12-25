import { DURATION_LABEL, durationSchema, type Rules } from '@env/shared';
import { Controller, useWatch } from 'react-hook-form';
import { Button } from '../../components/ui/Button';
import { Field } from '../../components/ui/Field';
import { Select } from '../../components/ui/Select';
import { Switch } from '../../components/ui/Switch';
import { RulesSection } from './RulesSection';
import { useRulesSection, type RulesSectionOptions } from './useRulesSection';

const FIELDS: readonly (keyof Rules)[] = ['validateConsistency', 'ticketRegex', 'defaultDuration'];

const DURATION_OPTIONS = durationSchema.options.map((value) => ({
  value,
  label: DURATION_LABEL[value],
}));

/** O que vale para as branches (consistência e ticket) e o prazo padrão da reserva. */
export function BranchRulesSection({
  canEdit,
  ...options
}: RulesSectionOptions & { canEdit: boolean }) {
  const section = useRulesSection(FIELDS, options);
  const { control, register, errors, changed, setValue, setFocus, stored } = section;

  // O padrão que a conexão de tarefas do projeto sugere, enquanto o campo ainda for outro.
  const typedRegex = useWatch({ control, name: 'ticketRegex' });
  const suggested = stored.suggestedTicketRegex;
  const showSuggestion = suggested !== null && typedRegex.trim() !== suggested;
  function applySuggestion() {
    if (suggested === null) return;
    // Só preenche o campo: ainda é preciso salvar.
    setValue('ticketRegex', suggested, { shouldDirty: true, shouldValidate: true });
    changed();
    setFocus('ticketRegex');
  }

  return (
    <RulesSection
      title="Branches e reserva"
      section={section}
      canEdit={canEdit}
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
}
