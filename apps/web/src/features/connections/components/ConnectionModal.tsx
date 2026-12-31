import { Controller } from 'react-hook-form';
import { Field } from '../../../components/ui/Field';
import { Select } from '../../../components/ui/Select';
import { FormModal } from '../../settings/components/FormModal';
import { useConnectionModal } from '../hooks/useConnectionModal';
import { DATA_FIELD, KIND_OPTIONS } from '../utils/constants';
import type { ConnectionModalProps } from '../utils/types';

/** Quem usa monta o modal só enquanto ele está aberto: assim cada abertura começa limpa. */
export const ConnectionModal = ({ connection, sectionHeading, onClose }: ConnectionModalProps) => {
  const {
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
    baseUrlLabel,
    tokenLabel,
    tokenHint,
    texts,
  } = useConnectionModal({ connection, onClose });

  return (
    <FormModal
      {...texts}
      request={save}
      failure={errors.root?.message}
      onSubmit={submit}
      onOpenFocus={focusFirst}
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
                onValueChange={(value) => changeKind(value, field.onChange)}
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
                options={providerOptions}
                value={field.value}
                onValueChange={(value) => changeProvider(value, field.onChange)}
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
          label={baseUrlLabel}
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
        label={tokenLabel}
        hint={tokenHint}
        error={errors.token?.message}
        {...register('token')}
      />
    </FormModal>
  );
};
