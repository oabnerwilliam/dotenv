import { Controller } from 'react-hook-form';
import { EnvName } from '../../../components/env/EnvName';
import { Field } from '../../../components/ui/Field';
import { Select } from '../../../components/ui/Select';
import { useEnvironmentModal } from '../hooks/useEnvironmentModal';
import { ENV_TYPE_OPTIONS } from '../utils/constants';
import type { EnvironmentModalProps } from '../utils/types';
import { ConflictBanner } from './ConflictBanner';
import { FormModal } from './FormModal';

/** Quem usa monta o modal só enquanto ele está aberto: assim cada abertura começa limpa. */
export const EnvironmentModal = ({
  environment,
  sectionHeading,
  onClose,
  onSaved,
}: EnvironmentModalProps) => {
  const { close, register, control, errors, save, conflict, submit, focusName, texts } =
    useEnvironmentModal({ environment, onClose, onSaved });

  return (
    <FormModal
      title={
        environment ? (
          <>
            Editar <EnvName name={environment.name} size="md" />
          </>
        ) : (
          'Novo ambiente'
        )
      }
      {...texts}
      request={save}
      failure={errors.root?.message}
      onSubmit={submit}
      onOpenFocus={focusName}
      close={close}
      sectionHeading={sectionHeading}
      conflict={
        <ConflictBanner
          conflict={conflict}
          changedTitle="Outra pessoa alterou este ambiente"
          goneTitle="Este ambiente não existe mais"
        />
      }
    >
      <Field
        label="Nome do ambiente"
        mono
        autoComplete="off"
        autoCapitalize="none"
        autoCorrect="off"
        spellCheck={false}
        hint="Não pode repetir no projeto. Nas telas, aparece em minúsculas."
        error={errors.name?.message}
        {...register('name')}
      />
      <Controller
        control={control}
        name="type"
        render={({ field }) => (
          <Select
            label="Tipo"
            options={ENV_TYPE_OPTIONS}
            value={field.value}
            onValueChange={field.onChange}
            onBlur={field.onBlur}
            ref={field.ref}
            error={errors.type?.message}
          />
        )}
      />
      <Field
        label="Ambiente no pipeline (opcional)"
        mono
        autoComplete="off"
        autoCapitalize="none"
        autoCorrect="off"
        spellCheck={false}
        hint="Nome do ambiente como o pipeline o chama."
        error={errors.pipelineEnvironment?.message}
        {...register('pipelineEnvironment')}
      />
    </FormModal>
  );
};
