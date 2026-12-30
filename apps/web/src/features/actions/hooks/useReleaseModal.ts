import { releaseSchema, type ReleaseInput } from '@env/shared';
import { zodResolver } from '@hookform/resolvers/zod';
import { useCallback, useState } from 'react';
import { useForm } from 'react-hook-form';
import { useModalClose } from '../../../components/ui/useModalClose';
import { useModalSubmit } from '../../settings/hooks/useModalSubmit';
import type { ActionModalProps, ReleaseValues } from '../utils/types';
import { useRelease } from './useRelease';

export const useReleaseModal = ({ environment, onClose, onChanged }: ActionModalProps) => {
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
  const focusNote = useCallback(() => setFocus('note'), [setFocus]);

  return { close, save, submit, register, errors, focusNote, reservedBy: seen.reservedBy };
};
