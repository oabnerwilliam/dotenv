import { releaseSchema, type EnvironmentView, type ReleaseInput } from '@env/shared';
import { zodResolver } from '@hookform/resolvers/zod';
import { useState, type RefObject } from 'react';
import { useForm } from 'react-hook-form';
import type { z } from 'zod';
import { EnvName } from '../../components/env/EnvName';
import { Field } from '../../components/ui/Field';
import { useModalClose } from '../../components/ui/useModalClose';
import { FormModal, useModalSubmit } from '../settings/FormModal';
import { useRelease } from './useEnvironmentAction';

type ReleaseValues = z.input<typeof releaseSchema>;

type ReleaseModalProps = {
  environment: EnvironmentView;
  sectionHeading: RefObject<HTMLElement | null>;
  onClose: () => void;
  /** O ambiente mudou enquanto a pessoa decidia. */
  onChanged: () => void;
};

export function ReleaseModal({
  environment,
  sectionHeading,
  onClose,
  onChanged,
}: ReleaseModalProps) {
  const close = useModalClose(onClose);
  // O que a pessoa viu ao abrir: uma atualização do board com o modal aberto não troca estes
  // valores, e é a API que recusa se algo mudou desde então.
  const [seen] = useState(() => ({
    reservationId: environment.reservation?.id ?? null,
    version: environment.version,
    reservedBy: environment.reservation?.by.name ?? null,
  }));
  const form = useForm<ReleaseValues, unknown, ReleaseInput>({
    resolver: zodResolver(releaseSchema),
    defaultValues: {
      expectedReservationId: seen.reservationId,
      version: seen.version,
      note: '',
    },
  });
  const { register, setFocus } = form;
  const { errors } = form.formState;
  const save = useRelease(environment, {
    // O botão que abriu o modal some: o ambiente deixa de ser liberável.
    onDone: () => close.succeed(false),
    onChanged: () => {
      close.succeed(false);
      onChanged();
    },
  });
  const submit = useModalSubmit(form, save, ['note']);

  return (
    <FormModal
      title={
        <>
          Liberar <EnvName name={environment.name} size="md" />
        </>
      }
      actionLabel="Liberar ambiente"
      sendingText="Liberando o ambiente…"
      errorTitle="Não foi possível liberar o ambiente"
      request={save}
      failure={errors.root?.message}
      onSubmit={submit}
      onOpenFocus={() => setFocus('note')}
      close={close}
      sectionHeading={sectionHeading}
    >
      <p className="text-sm text-fg-soft">
        {seen.reservedBy
          ? `A reserva de ${seen.reservedBy} termina agora e o `
          : 'O uso termina agora e o '}
        <EnvName name={environment.name} size="inline" /> volta para{' '}
        <strong className="text-livre">Livre</strong>. O ticket, o Dev e o QA deixam de aparecer no
        card; as branches ficam.
      </p>
      <Field
        label="Nota (opcional)"
        multiline
        placeholder="Ex.: validação concluída, pode usar"
        error={errors.note?.message}
        {...register('note')}
      />
    </FormModal>
  );
}
