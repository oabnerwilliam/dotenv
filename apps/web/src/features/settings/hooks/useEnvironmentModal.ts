import {
  environmentInputSchema,
  type Environment,
  type EnvironmentInput,
  type EnvironmentUpdate,
} from '@env/shared';
import { zodResolver } from '@hookform/resolvers/zod';
import { useCallback, useMemo, useState } from 'react';
import { useForm } from 'react-hook-form';
import { useModalClose } from '../../../components/ui/useModalClose';
import {
  ENVIRONMENT_CREATE_TEXTS,
  ENVIRONMENT_EDIT_TEXTS,
  ENVIRONMENT_FIELDS,
} from '../utils/constants';
import { environmentToValues } from '../utils/functions';
import type { EnvironmentModalProps, EnvironmentValues, Save } from '../utils/types';
import { useConflict } from './useConflict';
import { useEnvironments } from './useEnvironments';
import { useModalSubmit } from './useModalSubmit';
import { useSaveEnvironment } from './useSaveEnvironment';

export const useEnvironmentModal = ({
  environment,
  onClose,
  onSaved,
}: Pick<EnvironmentModalProps, 'environment' | 'onClose' | 'onSaved'>) => {
  const close = useModalClose(onClose);
  const form = useForm<EnvironmentValues, unknown, EnvironmentInput>({
    resolver: zodResolver(environmentInputSchema),
    defaultValues: environmentToValues(environment),
  });
  const { register, control, setFocus, reset } = form;
  const { errors } = form.formState;
  const save = useSaveEnvironment(environment?.slug, (saved) => {
    // Antes de fechar, e fora dele: `succeed` não faz nada num modal que já foi fechado.
    onSaved?.(saved);
    close.succeed(false);
  });
  const { mutate } = save;

  // O ambiente em que o formulário se baseia: a gravação leva a versão dele. Recarregar o troca
  // pelo que está salvo agora.
  const [base, setBase] = useState(environment);
  const { refetch } = useEnvironments();
  const fetchFresh = useCallback(async () => {
    const { data } = await refetch({ throwOnError: true });
    return data?.find(({ id }) => id === environment?.id);
  }, [refetch, environment?.id]);
  const applyFresh = useCallback(
    (fresh: Environment) => {
      setBase(fresh);
      reset(environmentToValues(fresh));
    },
    [reset],
  );
  const conflict = useConflict<Environment>({ fetchFresh, apply: applyFresh });

  const request = useMemo<Save<EnvironmentInput | EnvironmentUpdate>>(
    () => ({
      mutate: (input, options) =>
        mutate(base ? { ...input, version: base.settingsVersion } : input, options),
    }),
    [mutate, base],
  );
  const submit = useModalSubmit(form, request, ENVIRONMENT_FIELDS, conflict.show);
  const focusName = useCallback(() => setFocus('name'), [setFocus]);

  return {
    close,
    register,
    control,
    errors,
    save,
    conflict,
    submit,
    focusName,
    texts: environment ? ENVIRONMENT_EDIT_TEXTS : ENVIRONMENT_CREATE_TEXTS,
  };
};
