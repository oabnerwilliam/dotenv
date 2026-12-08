import {
  ENV_TYPE_LABEL,
  environmentInputSchema,
  envTypeSchema,
  type Environment,
  type EnvironmentInput,
} from '@env/shared';
import { zodResolver } from '@hookform/resolvers/zod';
import { useState, type RefObject } from 'react';
import { Controller, useForm } from 'react-hook-form';
import type { z } from 'zod';
import { EnvName } from '../../components/env/EnvName';
import { Field } from '../../components/ui/Field';
import { Select } from '../../components/ui/Select';
import { useModalClose } from '../../components/ui/useModalClose';
import { ConflictBanner } from './ConflictBanner';
import { FormModal, useModalSubmit } from './FormModal';
import { useConflict } from './useConflict';
import { useEnvironments, useSaveEnvironment } from './useEnvironments';

const TYPE_OPTIONS = envTypeSchema.options.map((value) => ({
  value,
  label: ENV_TYPE_LABEL[value],
}));

/** O que está digitado, antes de o schema aparar os textos e trocar o vazio por `null`. */
type EnvironmentValues = z.input<typeof environmentInputSchema>;

/** Os campos do formulário a partir de um ambiente salvo; sem ele, os de um ambiente novo. */
const toValues = (environment?: Environment): EnvironmentValues => ({
  name: environment?.name ?? '',
  type: environment?.type ?? 'internal',
  pipelineEnvironment: environment?.pipelineEnvironment ?? '',
});

type EnvironmentModalProps = {
  /** O ambiente como estava na abertura; sem ele, o modal cria um. */
  environment?: Environment;
  sectionHeading: RefObject<HTMLHeadingElement | null>;
  onClose: () => void;
  /** O ambiente como a API o gravou. Chamado mesmo que o modal tenha sido fechado no envio. */
  onSaved?: (environment: Environment) => void;
};

/** Quem usa monta o modal só enquanto ele está aberto: assim cada abertura começa limpa. */
export function EnvironmentModal({
  environment,
  sectionHeading,
  onClose,
  onSaved,
}: EnvironmentModalProps) {
  const close = useModalClose(onClose);
  const form = useForm<EnvironmentValues, unknown, EnvironmentInput>({
    resolver: zodResolver(environmentInputSchema),
    defaultValues: toValues(environment),
  });
  const { register, control, setFocus } = form;
  const { errors } = form.formState;
  const save = useSaveEnvironment(environment?.slug, (saved) => {
    // Antes de fechar, e fora dele: `succeed` não faz nada num modal que já foi fechado.
    onSaved?.(saved);
    close.succeed(false);
  });

  // O ambiente em que o formulário se baseia: a gravação leva a versão dele. Recarregar o troca
  // pelo que está salvo agora.
  const [base, setBase] = useState(environment);
  const environments = useEnvironments();
  const conflict = useConflict<Environment>({
    fetchFresh: async () => {
      const { data } = await environments.refetch({ throwOnError: true });
      return data?.find(({ id }) => id === environment?.id);
    },
    apply: (fresh) => {
      setBase(fresh);
      form.reset(toValues(fresh));
    },
  });
  const submit = useModalSubmit(
    form,
    {
      mutate: (input, options) =>
        save.mutate(base ? { ...input, version: base.settingsVersion } : input, options),
    },
    ['name', 'type', 'pipelineEnvironment'],
    conflict.show,
  );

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
      actionLabel={environment ? 'Salvar' : 'Criar ambiente'}
      sendingText={environment ? 'Salvando o ambiente…' : 'Criando o ambiente…'}
      errorTitle={
        environment ? 'Não foi possível salvar o ambiente' : 'Não foi possível criar o ambiente'
      }
      request={save}
      failure={errors.root?.message}
      onSubmit={submit}
      onOpenFocus={() => setFocus('name')}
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
            options={TYPE_OPTIONS}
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
}
