import {
  connectionCreateSchema,
  connectionUpdateSchema,
  type ConnectionCreate,
  type ConnectionUpdate,
  type ProviderInfo,
} from '@env/shared';
import { zodResolver } from '@hookform/resolvers/zod';
import { useCallback, useMemo } from 'react';
import { useForm, useWatch, type Resolver } from 'react-hook-form';
import { useModalClose } from '../../../components/ui/useModalClose';
import { useModalSubmit } from '../../settings/hooks/useModalSubmit';
import {
  CONNECTION_CREATE_TEXTS,
  CONNECTION_EDIT_TEXTS,
  CONNECTION_FIELDS,
} from '../utils/constants';
import { tokenFieldHint } from '../utils/functions';
import type { ConnectionModalProps, ConnectionValues } from '../utils/types';
import { useProviders } from './useProviders';
import { useSaveConnection } from './useSaveConnection';

export const useConnectionModal = ({
  connection,
  onClose,
}: Pick<ConnectionModalProps, 'connection' | 'onClose'>) => {
  const close = useModalClose(onClose);
  const providers = useProviders();
  const form = useForm<ConnectionValues, unknown, ConnectionCreate | ConnectionUpdate>({
    // Criar e editar aceitam corpos diferentes; o formulário é o mesmo.
    resolver: zodResolver(
      connection ? connectionUpdateSchema : connectionCreateSchema,
    ) as unknown as Resolver<ConnectionValues, unknown, ConnectionCreate | ConnectionUpdate>,
    defaultValues: {
      kind: connection?.kind ?? 'code',
      provider: connection?.provider ?? '',
      name: connection?.name ?? '',
      baseUrl: connection?.baseUrl ?? '',
      token: '',
    },
  });
  const { register, control, setFocus, setValue } = form;
  const { errors } = form.formState;
  const save = useSaveConnection(connection?.id, () => close.succeed(false));
  const submit = useModalSubmit(form, save, CONNECTION_FIELDS);

  const kind = useWatch({ control, name: 'kind' });
  const provider = useWatch({ control, name: 'provider' });
  const all = useMemo(() => providers.data ?? [], [providers.data]);
  const providerOptions = useMemo(
    () =>
      all
        .filter((item) => item.kind === kind)
        .map((item) => ({ value: item.id, label: item.displayName })),
    [all, kind],
  );
  const chosen: ProviderInfo | undefined = all.find((item) => item.id === provider);
  // Sem a plataforma na lista (removida do registro), o endereço continua editável.
  const showBaseUrl = chosen ? chosen.acceptsBaseUrl : Boolean(connection?.baseUrl);
  const baseUrlRequired = chosen?.requiresBaseUrl ?? false;

  const focusFirst = useCallback(
    () => setFocus(connection ? 'name' : 'provider'),
    [connection, setFocus],
  );
  const changeKind = useCallback(
    (value: string, onChange: (value: string) => void) => {
      onChange(value);
      // A plataforma escolhida pode não ser do tipo novo.
      setValue('provider', '');
      setValue('baseUrl', '');
    },
    [setValue],
  );
  const changeProvider = useCallback(
    (value: string, onChange: (value: string) => void) => {
      onChange(value);
      if (!all.find((item) => item.id === value)?.acceptsBaseUrl) {
        setValue('baseUrl', '');
      }
    },
    [all, setValue],
  );

  return {
    close,
    register,
    control,
    errors,
    save,
    submit,
    focusFirst,
    providerOptions,
    changeKind,
    changeProvider,
    showBaseUrl,
    baseUrlLabel: baseUrlRequired ? 'Endereço base' : 'Endereço base (opcional)',
    tokenLabel: connection ? 'Novo token (opcional)' : 'Token de acesso',
    tokenHint: tokenFieldHint(!!connection, chosen?.tokenHint ?? null),
    texts: connection ? CONNECTION_EDIT_TEXTS : CONNECTION_CREATE_TEXTS,
  };
};
