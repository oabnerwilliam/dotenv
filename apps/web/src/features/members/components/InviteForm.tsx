import { Check, Info } from 'lucide-react';
import { Controller } from 'react-hook-form';
import { Banner } from '../../../components/ui/Banner';
import { Button } from '../../../components/ui/Button';
import { Field } from '../../../components/ui/Field';
import { Select } from '../../../components/ui/Select';
import { useInviteForm } from '../hooks/useInviteForm';
import { NO_EMAIL_NOTICE, ROLE_OPTIONS } from '../utils/constants';

export const InviteForm = () => {
  const { register, control, errors, submit, pending, created } = useInviteForm();

  return (
    // `noValidate`: quem valida é o schema, com as mensagens em português.
    <form noValidate onSubmit={submit} className="flex flex-col gap-4">
      <p className="text-sm leading-normal text-fg-soft">
        A pessoa vê o convite ao entrar com o Google e escolhe se aceita.
      </p>
      <div className="flex flex-wrap items-start gap-4">
        <Field
          label="E-mail"
          type="email"
          autoComplete="off"
          autoCapitalize="none"
          autoCorrect="off"
          spellCheck={false}
          className="flex-[1_1_280px] max-md:basis-full"
          hint={
            <span className="flex items-start gap-1.5 text-fg">
              <Info
                aria-hidden="true"
                size={14}
                strokeWidth={1.8}
                className="mt-0.5 shrink-0 text-fg-muted"
              />
              {NO_EMAIL_NOTICE}
            </span>
          }
          error={errors.email?.message}
          {...register('email')}
        />
        <div className="min-w-0 flex-[0_1_200px] max-md:basis-full">
          <Controller
            control={control}
            name="role"
            render={({ field }) => (
              <Select
                label="Papel"
                options={ROLE_OPTIONS}
                value={field.value}
                onValueChange={field.onChange}
                onBlur={field.onBlur}
                ref={field.ref}
                error={errors.role?.message}
              />
            )}
          />
        </div>
      </div>
      {errors.root && (
        <Banner status="bloqueado" title="Não foi possível criar o convite">
          {errors.root.message}
        </Banner>
      )}
      <Button
        type="submit"
        variant="accent"
        prompt
        aria-disabled={pending}
        className="md:self-start"
      >
        Convidar
      </Button>
      {/* Existe antes de ter texto, para o leitor de tela anunciar; vazia, não ocupa espaço. */}
      <p role="status" className="text-[13.5px] leading-normal wrap-anywhere empty:-mt-4">
        {pending && <span className="text-fg-muted">Criando o convite…</span>}
        {created && (
          <span className="flex items-start gap-2 text-fg">
            <Check
              aria-hidden="true"
              size={16}
              strokeWidth={1.8}
              className="mt-0.5 shrink-0 text-livre"
            />
            <span className="min-w-0">
              Convite criado para {created.email}. {NO_EMAIL_NOTICE}
            </span>
          </span>
        )}
      </p>
    </form>
  );
};
