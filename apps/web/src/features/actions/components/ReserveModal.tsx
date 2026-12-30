import { Controller } from 'react-hook-form';
import { EnvName } from '../../../components/env/EnvName';
import { TicketField } from '../../../components/env/TicketField';
import { ChipRadioGroup } from '../../../components/ui/ChipRadioGroup';
import { Field } from '../../../components/ui/Field';
import { FormModal } from '../../settings/components/FormModal';
import { useReserveModal } from '../hooks/useReserveModal';
import { DURATION_OPTIONS } from '../utils/constants';
import type { ActionModalProps } from '../utils/types';

/** Quem usa monta o modal só enquanto ele está aberto: assim cada abertura começa limpa. */
export const ReserveModal = (props: ActionModalProps) => {
  const { environment, sectionHeading } = props;
  const {
    close,
    save,
    submit,
    register,
    control,
    errors,
    linked,
    link,
    unlink,
    focusTicket,
    deadline,
  } = useReserveModal(props);

  return (
    <FormModal
      title={
        <>
          Reservar <EnvName name={environment.name} size="md" />
        </>
      }
      actionLabel="Confirmar reserva"
      sendingText="Reservando o ambiente…"
      errorTitle="Não foi possível reservar o ambiente"
      request={save}
      failure={errors.root?.message}
      onSubmit={submit}
      onOpenFocus={focusTicket}
      close={close}
      sectionHeading={sectionHeading}
    >
      <Controller
        control={control}
        name="ticketKey"
        render={({ field }) => (
          <TicketField
            label="Ticket (opcional)"
            placeholder="AC-1234"
            hint="Busque pela chave ou pelo título, ou digite. Sem ticket, o ambiente fica reservado só no seu nome."
            name={field.name}
            value={field.value ?? ''}
            onChange={field.onChange}
            onBlur={field.onBlur}
            inputRef={field.ref}
            error={errors.ticketKey?.message}
            linked={linked}
            onLink={link}
            onUnlink={unlink}
          />
        )}
      />
      {!linked && (
        <Field
          label="Título do ticket (opcional)"
          autoComplete="off"
          error={errors.ticketTitle?.message}
          {...register('ticketTitle')}
        />
      )}
      <Controller
        control={control}
        name="duration"
        render={({ field }) => (
          <ChipRadioGroup
            label="Prazo"
            options={DURATION_OPTIONS}
            value={field.value}
            onValueChange={field.onChange}
            onBlur={field.onBlur}
            ref={field.ref}
          />
        )}
      />
      <Field
        label="Nota (opcional)"
        multiline
        placeholder="Ex.: validando a correção do relatório"
        error={errors.note?.message}
        {...register('note')}
      />
      <p className="text-sm text-fg-soft">
        O ambiente passa a <strong className="text-reservado">Reservado</strong> no seu nome{' '}
        {deadline}.
      </p>
    </FormModal>
  );
};
