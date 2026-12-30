import { expiresAtFor, reserveSchema, type ReserveInput, type TrackerTicket } from '@env/shared';
import { zodResolver } from '@hookform/resolvers/zod';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { useForm, useWatch } from 'react-hook-form';
import type { LinkedTicket } from '../../../components/env/TicketField';
import { useModalClose } from '../../../components/ui/useModalClose';
import { dataHora } from '../../../lib/tempo';
import { useModalSubmit } from '../../settings/hooks/useModalSubmit';
import { useRules } from '../../settings/hooks/useRules';
import type { ActionModalProps, ReserveValues } from '../utils/types';
import { useReserve } from './useReserve';

export const useReserveModal = ({ environment, onClose, onChanged }: ActionModalProps) => {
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
  const deadline = useMemo(() => {
    const until = expiresAtFor(duration, openedAt);
    return until ? `até ${dataHora(until, openedAt)}` : 'até você liberar';
  }, [duration, openedAt]);

  const focusTicket = useCallback(() => setFocus('ticketKey'), [setFocus]);
  const link = useCallback(
    (ticket: TrackerTicket) => {
      setValue('ticketKey', ticket.key, { shouldDirty: true });
      setValue('ticketTitle', ticket.title, { shouldDirty: true });
      setValue('ticketLinked', true);
      setLinked({ key: ticket.key, title: ticket.title || null, status: ticket.status });
    },
    [setValue],
  );
  const unlink = useCallback(() => {
    setValue('ticketLinked', false);
    setLinked(null);
  }, [setValue]);

  return {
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
  };
};
