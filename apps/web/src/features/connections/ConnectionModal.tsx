import {
  CONNECTION_KIND_LABEL,
  connectionCreateSchema,
  connectionUpdateSchema,
  type ConnectionCreate,
  type ConnectionKind,
  type ConnectionUpdate,
  type ConnectionView,
  type ProviderInfo,
} from '@env/shared';
import { zodResolver } from '@hookform/resolvers/zod';
import type { RefObject } from 'react';
import { Controller, useForm, useWatch, type Resolver } from 'react-hook-form';
import { Field } from '../../components/ui/Field';
import { Select } from '../../components/ui/Select';
import { useModalClose } from '../../components/ui/useModalClose';
import { FormModal } from '../settings/components/FormModal';
import { useModalSubmit } from '../settings/hooks/useModalSubmit';
import { useProviders, useSaveConnection } from './useConnections';

/** O que está digitado, antes de o schema aparar os textos e trocar o vazio por `null`. */
type Values = {
  kind: ConnectionKind;
  provider: string;
  name: string;
  baseUrl: string;
  token: string;
};

/** Campos de dado: sem correção, maiúscula automática nem autocompletar. */
const DATA_FIELD = {
  autoComplete: 'off',
  autoCapitalize: 'none',
  autoCorrect: 'off',
  spellCheck: false,
} as const;

const KIND_OPTIONS = (Object.keys(CONNECTION_KIND_LABEL) as ConnectionKind[]).map((value) => ({
  value,
  label: CONNECTION_KIND_LABEL[value],
}));

type ConnectionModalProps = {
  /** A conexão como estava na abertura; sem ela, o modal cria uma. */
  connection?: ConnectionView;
  sectionHeading: RefObject<HTMLHeadingElement | null>;
  onClose: () => void;
};

/** Quem usa monta o modal só enquanto ele está aberto: assim cada abertura começa limpa. */
export function ConnectionModal({ connection, sectionHeading, onClose }: ConnectionModalProps) {
  const close = useModalClose(onClose);
  const providers = useProviders();
  const form = useForm<Values, unknown, ConnectionCreate | ConnectionUpdate>({
    // Criar e editar aceitam corpos diferentes; o formulário é o mesmo.
    resolver: zodResolver(
      connection ? connectionUpdateSchema : connectionCreateSchema,
    ) as unknown as Resolver<Values, unknown, ConnectionCreate | ConnectionUpdate>,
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
  const submit = useModalSubmit(form, save, ['provider', 'name', 'baseUrl', 'token']);

  const kind = useWatch({ control, name: 'kind' });
  const provider = useWatch({ control, name: 'provider' });
  const all = providers.data ?? [];
  const available = all.filter((item) => item.kind === kind);
  const chosen: ProviderInfo | undefined = all.find((item) => item.id === provider);
  // Sem a plataforma na lista (removida do registro), o endereço continua editável.
  const showBaseUrl = chosen ? chosen.acceptsBaseUrl : Boolean(connection?.baseUrl);
  const baseUrlRequired = chosen?.requiresBaseUrl ?? false;
  const tokenHint = chosen?.tokenHint ?? null;

  return (
    <FormModal
      title={connection ? 'Editar conexão' : 'Nova conexão'}
      actionLabel={connection ? 'Salvar' : 'Criar conexão'}
      sendingText={connection ? 'Salvando a conexão…' : 'Criando a conexão…'}
      errorTitle={
        connection ? 'Não foi possível salvar a conexão' : 'Não foi possível criar a conexão'
      }
      request={save}
      failure={errors.root?.message}
      onSubmit={submit}
      onOpenFocus={() => setFocus(connection ? 'name' : 'provider')}
      close={close}
      sectionHeading={sectionHeading}
    >
      {!connection && (
        <>
          <Controller
            control={control}
            name="kind"
            render={({ field }) => (
              <Select
                label="Tipo"
                options={KIND_OPTIONS}
                value={field.value}
                onValueChange={(value) => {
                  field.onChange(value);
                  // A plataforma escolhida pode não ser do tipo novo.
                  setValue('provider', '');
                  setValue('baseUrl', '');
                }}
                onBlur={field.onBlur}
                ref={field.ref}
                error={errors.kind?.message}
              />
            )}
          />
          <Controller
            control={control}
            name="provider"
            render={({ field }) => (
              <Select
                label="Plataforma"
                placeholder="Escolha a plataforma"
                options={available.map((item) => ({ value: item.id, label: item.displayName }))}
                value={field.value}
                onValueChange={(value) => {
                  field.onChange(value);
                  if (!all.find((item) => item.id === value)?.acceptsBaseUrl) {
                    setValue('baseUrl', '');
                  }
                }}
                onBlur={field.onBlur}
                ref={field.ref}
                error={errors.provider?.message}
              />
            )}
          />
        </>
      )}
      <Field
        {...DATA_FIELD}
        label="Nome da conexão"
        hint="Por exemplo, “Código da Acme”. Não pode repetir na equipe."
        error={errors.name?.message}
        {...register('name')}
      />
      {showBaseUrl && (
        <Field
          {...DATA_FIELD}
          mono
          label={baseUrlRequired ? 'Endereço base' : 'Endereço base (opcional)'}
          hint="Só para instalações próprias. Precisa começar com https://."
          error={errors.baseUrl?.message}
          {...register('baseUrl')}
        />
      )}
      <Field
        {...DATA_FIELD}
        // Gerenciadores de senha ignoram `off`; `new-password` evita que preencham ou ofereçam salvar.
        autoComplete="new-password"
        mono
        type="password"
        label={connection ? 'Novo token (opcional)' : 'Token de acesso'}
        hint={
          connection
            ? `Deixe em branco para manter o token salvo.${tokenHint ? ` ${tokenHint}` : ''}`
            : `O token fica cifrado e nunca é mostrado depois. Use um com permissão somente de leitura, quando a plataforma permitir.${tokenHint ? ` ${tokenHint}` : ''}`
        }
        error={errors.token?.message}
        {...register('token')}
      />
    </FormModal>
  );
}
