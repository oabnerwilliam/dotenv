import { Controller } from 'react-hook-form';
import { Banner } from '../../../components/ui/Banner';
import { Button } from '../../../components/ui/Button';
import { Field } from '../../../components/ui/Field';
import { Select } from '../../../components/ui/Select';
import { useAddRepositoryForm } from '../hooks/useAddRepositoryForm';
import type { AddRepositoryFormProps } from '../utils/types';
import { ConnectionPicker } from './ConnectionPicker';

export const AddRepositoryForm = ({ identity }: AddRepositoryFormProps) => {
  const { register, control, errors, provider, providerOptions, sending, submit, pickRepository } =
    useAddRepositoryForm({ identity });

  return (
    // `noValidate`: quem valida é o schema, com as mensagens em português.
    <form noValidate onSubmit={submit} className="flex flex-col gap-4">
      <div className="flex flex-wrap items-start gap-4">
        {identity.providers.length > 1 && (
          <div className="min-w-0 flex-[0_1_220px] max-md:basis-full">
            <Controller
              control={control}
              name="provider"
              render={({ field }) => (
                <Select
                  label="Plataforma"
                  options={providerOptions}
                  value={field.value}
                  onValueChange={field.onChange}
                  onBlur={field.onBlur}
                  ref={field.ref}
                  error={errors.provider?.message}
                />
              )}
            />
          </div>
        )}
        <ConnectionPicker
          provider={provider}
          authorized={identity.repositories}
          onPick={pickRepository}
        />
        <Field
          label="Repositório"
          mono
          autoComplete="off"
          autoCapitalize="none"
          autoCorrect="off"
          spellCheck={false}
          className="flex-[1_1_280px] max-md:basis-full"
          hint="No formato dono/nome, por exemplo acme/atlas-api."
          error={errors.name?.message}
          {...register('name')}
        />
      </div>
      {errors.root && (
        <Banner status="bloqueado" title="Não foi possível autorizar o repositório">
          {errors.root.message}
        </Banner>
      )}
      <Button
        type="submit"
        variant="accent"
        prompt
        aria-disabled={sending}
        className="md:self-start"
      >
        Autorizar repositório
      </Button>
    </form>
  );
};
