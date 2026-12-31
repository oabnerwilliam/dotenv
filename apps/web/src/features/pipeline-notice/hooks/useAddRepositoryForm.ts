import { addIngestRepositorySchema, type AddIngestRepository } from '@env/shared';
import { zodResolver } from '@hookform/resolvers/zod';
import { useCallback, useMemo, useRef, type FormEvent } from 'react';
import { useForm, useWatch } from 'react-hook-form';
import { applyApiErrors } from '../../../lib/forms';
import type { AddRepositoryFormProps } from '../utils/types';
import { useAddRepository } from './useAddRepository';

export const useAddRepositoryForm = ({ identity }: AddRepositoryFormProps) => {
  const form = useForm<AddIngestRepository>({
    resolver: zodResolver(addIngestRepositorySchema),
    defaultValues: { provider: identity.providers[0]?.id ?? '', name: '' },
  });
  const { register, control, handleSubmit, getValues, setValue, clearErrors } = form;
  const { reset, setError, setFocus, formState } = form;
  const { errors } = formState;
  const provider = useWatch({ control, name: 'provider' });
  // Uma referência, e não `add.isPending`: vale já no segundo clique de um clique duplo.
  const sending = useRef(false);
  const add = useAddRepository(() => {
    // O foco antes do `reset`, que solta por um instante a referência ao campo.
    setFocus('name');
    reset({ provider: getValues('provider'), name: '' });
  });

  const { mutate } = add;
  const submit = useCallback(
    (event: FormEvent) => {
      event.preventDefault();
      if (sending.current) return;
      void handleSubmit((input) => {
        if (sending.current) return;
        sending.current = true;
        mutate(input, {
          onError: (error) => {
            applyApiErrors(error, setError);
            setFocus('name');
          },
          onSettled: () => {
            sending.current = false;
          },
        });
      })(event);
    },
    [handleSubmit, mutate, setError, setFocus],
  );

  const providerOptions = useMemo(
    () => identity.providers.map((item) => ({ value: item.id, label: item.label })),
    [identity.providers],
  );

  const pickRepository = useCallback(
    (name: string) => {
      setValue('name', name, { shouldDirty: true });
      // O que o campo dizia era sobre o texto de antes. A recusa do envio continua valendo.
      clearErrors('name');
    },
    [setValue, clearErrors],
  );

  return {
    register,
    control,
    errors,
    provider,
    providerOptions,
    sending: add.isPending,
    submit,
    pickRepository,
  };
};
