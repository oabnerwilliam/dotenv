import {
  DURATION_LABEL,
  durationSchema,
  expiresAtFor,
  reserveSchema,
  type EnvironmentView,
  type ReserveInput,
} from '@env/shared';
import { zodResolver } from '@hookform/resolvers/zod';
import { useEffect, useState, type RefObject } from 'react';
import { Controller, useForm, useWatch } from 'react-hook-form';
import type { z } from 'zod';
import { EnvName } from '../../components/env/EnvName';
import { type LinkedTicket, TicketField } from '../../components/env/TicketField';
import { ChipRadioGroup } from '../../components/ui/ChipRadioGroup';
import { Field } from '../../components/ui/Field';
import { useModalClose } from '../../components/ui/useModalClose';
import { dataHora } from '../../lib/tempo';
import { FormModal, useModalSubmit } from '../settings/FormModal';
import { useRules } from '../settings/useRules';
import { useReserve } from './useEnvironmentAction';

const DURATION_OPTIONS = durationSchema.options.map((value) => ({
  value,
  label: DURATION_LABEL[value],
}));

/** O que está digitado, antes de o schema aparar os textos e trocar o vazio por `null`. */
type ReserveValues = z.input<typeof reserveSchema>;

type ReserveModalProps = {
  environment: EnvironmentView;
  sectionHeading: RefObject<HTMLElement | null>;
  onClose: () => void;
  /** O ambiente mudou enquanto a pessoa decidia. */
  onChanged: () => void;
};

/** Quem usa monta o modal só enquanto ele está aberto: assim cada abertura começa limpa. */
export function ReserveModal({
  environment,
  sectionHeading,
  onClose,
  onChanged,
}: ReserveModalProps) {
  const close = useModalClose(onClose);
  // O prazo padrão vem das Configurações do projeto. Enquanto elas não chegam, vale "1 dia".
  const defaultDuration = useRules().data?.defaultDuration;
  const form = useForm<ReserveValues, unknown, ReserveInput>({
    resolver: zodResolver(reserveSchema),
    defaultValues: {
      duration: defaultDuration ?? 'D1',
      ticketKey: '',
      ticketTitle: '',
      ticketLinked: false,
      note: '',
    },
  });
  const { register, control, setFocus, setValue } = form;
  const { errors, dirtyFields } = form.formState;
  const duration = useWatch({ control, name: 'duration' });
  // Ticket escolhido na busca: o status só serve para mostrar (a API relê tudo na plataforma).
  const [linked, setLinked] = useState<LinkedTicket | null>(null);
  // A hora em que o modal abriu: o "até ..." da prévia não anda sozinho.
  const [openedAt] = useState(() => new Date());

  // As Configurações chegaram depois de o modal abrir: vale o padrão, se a pessoa não escolheu.
  useEffect(() => {
    if (defaultDuration && !dirtyFields.duration) setValue('duration', defaultDuration);
  }, [defaultDuration, dirtyFields.duration, setValue]);

  const save = useReserve(environment, {
    onDone: () => close.succeed(false),
    onChanged: () => {
      close.succeed(false);
      onChanged();
    },
  });
  const submit = useModalSubmit(form, save, ['duration', 'ticketKey', 'ticketTitle', 'note']);
  const until = expiresAtFor(duration, openedAt);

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
      onOpenFocus={() => setFocus('ticketKey')}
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
            onLink={(ticket) => {
              setValue('ticketKey', ticket.key, { shouldDirty: true });
              setValue('ticketTitle', ticket.title, { shouldDirty: true });
              setValue('ticketLinked', true);
              setLinked({ key: ticket.key, title: ticket.title || null, status: ticket.status });
            }}
            onUnlink={() => {
              setValue('ticketLinked', false);
              setLinked(null);
            }}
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
        {until ? `até ${dataHora(until, openedAt)}` : 'até você liberar'}.
      </p>
    </FormModal>
  );
}
