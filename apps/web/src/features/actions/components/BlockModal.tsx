import { BLOCK_DESCRIPTION_MAX } from '@env/shared';
import { Controller } from 'react-hook-form';
import { EnvName } from '../../../components/env/EnvName';
import { Field } from '../../../components/ui/Field';
import { Select } from '../../../components/ui/Select';
import { fromLocalInput, toLocalInput } from '../../../lib/tempo';
import { FormModal } from '../../settings/components/FormModal';
import { useBlockModal } from '../hooks/useBlockModal';
import { REASON_OPTIONS } from '../utils/constants';
import type { ActionModalProps } from '../utils/types';

/** Quem usa monta o modal só enquanto ele está aberto: assim cada abertura começa limpa. */
export const BlockModal = (props: ActionModalProps) => {
  const { environment, sectionHeading } = props;
  const { close, save, submit, register, control, errors, below, focusDescription } =
    useBlockModal(props);

  return (
    <FormModal
      title={
        <>
          Bloquear <EnvName name={environment.name} size="md" />
        </>
      }
      actionLabel="Bloquear ambiente"
      actionVariant="orange"
      sendingText="Bloqueando o ambiente…"
      errorTitle="Não foi possível bloquear o ambiente"
      request={save}
      failure={errors.root?.message}
      onSubmit={submit}
      onOpenFocus={focusDescription}
      close={close}
      sectionHeading={sectionHeading}
    >
      <p className="text-sm text-fg-soft">
        {environment.status === 'livre' ? (
          <>
            O <EnvName name={environment.name} size="inline" /> passa a{' '}
            <strong className="text-bloqueado">Bloqueado</strong> e ninguém o reserva até o
            desbloqueio.
          </>
        ) : (
          <>
            O <EnvName name={environment.name} size="inline" /> passa a{' '}
            <strong className="text-bloqueado">Bloqueado</strong>. {below} por baixo e volta quando
            você desbloquear.
          </>
        )}
      </p>
      <Controller
        control={control}
        name="reason"
        render={({ field }) => (
          <Select
            label="Motivo"
            options={REASON_OPTIONS}
            value={field.value}
            onValueChange={field.onChange}
            onBlur={field.onBlur}
            ref={field.ref}
            error={errors.reason?.message}
          />
        )}
      />
      <Field
        label="Descrição"
        multiline
        maxLength={BLOCK_DESCRIPTION_MAX}
        placeholder="Ex.: migração do banco em andamento"
        hint="Aparece no card do ambiente."
        error={errors.description?.message}
        {...register('description')}
      />
      <Controller
        control={control}
        name="forecast"
        render={({ field, fieldState }) => (
          <Field
            type="datetime-local"
            label="Previsão de liberação, horário local (opcional)"
            hint="Só informa: o ambiente não desbloqueia sozinho."
            error={fieldState.error?.message}
            name={field.name}
            ref={field.ref}
            onBlur={field.onBlur}
            value={toLocalInput(field.value ?? null)}
            onChange={(event) => field.onChange(fromLocalInput(event.target.value))}
          />
        )}
      />
    </FormModal>
  );
};
