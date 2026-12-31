import { inviteSchema, type InviteInput } from '@env/shared';
import { zodResolver } from '@hookform/resolvers/zod';
import { useCallback, useRef, type FormEvent } from 'react';
import { useForm } from 'react-hook-form';
import { ApiError } from '../../../lib/api';
import { applyApiErrors, UNKNOWN_FAILURE } from '../../../lib/forms';
import { displayError } from '../../../lib/mutations';
import type { InviteValues } from '../utils/types';
import { useInvite } from './useInvite';

export const useInviteForm = () => {
  const { register, control, handleSubmit, getValues, reset, setError, setFocus, formState } =
    useForm<InviteValues, unknown, InviteInput>({
      resolver: zodResolver(inviteSchema),
      defaultValues: { email: '', role: 'member' },
    });
  const { errors } = formState;
  // O e-mail como estava digitado no envio, para saber na resposta se o campo mudou desde então.
  const sentEmail = useRef('');

  const invite = useInvite(() => {
    // O foco antes do `reset`, que solta por um instante a referência ao campo.
    setFocus('email');
    const email = getValues('email');
    if (email === sentEmail.current) return reset();
    // A pessoa já está escrevendo o próximo: o texto fica; o papel e os erros voltam ao começo.
    // `keepDefaultValues`: o próximo `reset()` continua limpando o campo.
    reset({ email, role: 'member' }, { keepDefaultValues: true });
  });
  const { mutate, reset: resetInvite } = invite;

  // Uma referência, e não `invite.isPending`: vale já no segundo envio, antes de a tela mudar.
  const sending = useRef(false);

  /** `email` é o endereço enviado, já normalizado. */
  const showFailure = useCallback(
    (error: unknown, email: string) => {
      const failure = displayError(error);
      const fields = error instanceof ApiError ? error.fields : undefined;

      if (getValues('email') === sentEmail.current) {
        applyApiErrors(failure, setError);
        setFocus(fields?.role && !fields.email ? 'role' : 'email');
        return;
      }

      // A pessoa já escreveu outra coisa: o erro não é do que está no campo. O foco vem antes do
      // `reset`, que solta por um instante a referência ao campo.
      setFocus('email');
      // Mantém o digitado e tira as marcas; o formulário volta a "não enviado".
      reset(getValues(), { keepDefaultValues: true });
      const reason =
        failure instanceof ApiError
          ? (fields?.email ?? fields?.role ?? failure.message)
          : UNKNOWN_FAILURE;
      setError('root', { type: 'api', message: `O convite para ${email} falhou. ${reason}` });
    },
    [getValues, reset, setError, setFocus],
  );

  const submit = useCallback(
    (event: FormEvent) => {
      event.preventDefault();
      // O botão não usa `disabled` (perderia o foco): quem barra o envio repetido é o formulário.
      if (sending.current) return;
      void handleSubmit(
        (input) => {
          if (sending.current) return;
          sending.current = true;
          // O valor cru: o do `input` já vem normalizado pelo schema.
          sentEmail.current = getValues('email');
          mutate(input, {
            onError: (error) => showFailure(error, input.email),
            onSettled: () => {
              sending.current = false;
            },
          });
        },
        // A confirmação do convite anterior some também quando o envio para na validação.
        () => resetInvite(),
      )(event);
    },
    [handleSubmit, getValues, mutate, resetInvite, showFailure],
  );

  return { register, control, errors, submit, pending: invite.isPending, created: invite.data };
};
