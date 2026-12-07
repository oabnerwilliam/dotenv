import {
  BLOCK_DESCRIPTION_MAX,
  BLOCK_REASON_LABEL,
  blockReasonSchema,
  blockSchema,
  type BlockInput,
  type EnvironmentView,
} from '@env/shared';
import { zodResolver } from '@hookform/resolvers/zod';
import type { RefObject } from 'react';
import { Controller, useForm } from 'react-hook-form';
import type { z } from 'zod';
import { EnvName } from '../../components/env/EnvName';
import { Field } from '../../components/ui/Field';
import { Select } from '../../components/ui/Select';
import { useModalClose } from '../../components/ui/useModalClose';
import { fromLocalInput, toLocalInput } from '../../lib/tempo';
import { FormModal, useModalSubmit } from '../settings/FormModal';
import { useBlock } from './useEnvironmentAction';

const REASON_OPTIONS = blockReasonSchema.options.map((value) => ({
  value,
  label: BLOCK_REASON_LABEL[value],
}));

/** O que está digitado, antes de o schema aparar o texto e trocar a previsão vazia por `null`. */
type BlockValues = z.input<typeof blockSchema>;

type BlockModalProps = {
  environment: EnvironmentView;
  sectionHeading: RefObject<HTMLElement | null>;
  onClose: () => void;
  /** O ambiente mudou enquanto a pessoa decidia. */
  onChanged: () => void;
};

/** Quem usa monta o modal só enquanto ele está aberto: assim cada abertura começa limpa. */
export function BlockModal({ environment, sectionHeading, onClose, onChanged }: BlockModalProps) {
  const close = useModalClose(onClose);
  const form = useForm<BlockValues, unknown, BlockInput>({
    resolver: zodResolver(blockSchema),
    defaultValues: { reason: 'db_migration', description: '', forecast: null },
  });
  const { register, control, setFocus } = form;
  const { errors } = form.formState;
  const save = useBlock(environment, {
    // O botão que abriu o modal some: o ambiente deixa de ser bloqueável.
    onDone: () => close.succeed(false),
    onChanged: () => {
      close.succeed(false);
      onChanged();
    },
  });
  const submit = useModalSubmit(form, save, ['reason', 'description', 'forecast']);
  // O que fica por baixo do bloqueio, para a frase dizer o que volta no desbloqueio.
  const below = environment.status === 'reservado' ? 'A reserva fica' : 'O uso fica';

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
      onOpenFocus={() => setFocus('description')}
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
}
