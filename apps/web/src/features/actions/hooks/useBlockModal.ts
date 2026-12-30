import { blockSchema, type BlockInput } from '@env/shared';
import { zodResolver } from '@hookform/resolvers/zod';
import { useCallback } from 'react';
import { useForm } from 'react-hook-form';
import { useModalClose } from '../../../components/ui/useModalClose';
import { useModalSubmit } from '../../settings/hooks/useModalSubmit';
import type { ActionModalProps, BlockValues } from '../utils/types';
import { useBlock } from './useBlock';

export const useBlockModal = ({ environment, onClose, onChanged }: ActionModalProps) => {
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
  const focusDescription = useCallback(() => setFocus('description'), [setFocus]);

  return { close, save, submit, register, control, errors, below, focusDescription };
};
