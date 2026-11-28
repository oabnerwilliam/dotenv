import { inviteSchema, type InviteInput } from '@env/shared';
import { zodResolver } from '@hookform/resolvers/zod';
import { Check, Info } from 'lucide-react';
import { useRef, type FormEvent } from 'react';
import { Controller, useForm } from 'react-hook-form';
import type { z } from 'zod';
import { Banner } from '../../components/ui/Banner';
import { Button } from '../../components/ui/Button';
import { Field } from '../../components/ui/Field';
import { Select } from '../../components/ui/Select';
import { ApiError } from '../../lib/api';
import { applyApiErrors, UNKNOWN_FAILURE } from '../../lib/forms';
import { displayError } from '../../lib/mutations';
import { TERMO_EQUIPE } from '../../lib/termos';
import { ROLE_OPTIONS } from './roles';
import { useInvite } from './useMemberMutations';

const NO_EMAIL_NOTICE = 'Nenhum e-mail é enviado; avise a pessoa.';

/** O que está digitado, antes de o schema normalizar o e-mail. */
type InviteValues = z.input<typeof inviteSchema>;

export function InviteForm() {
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

  // Uma referência, e não `invite.isPending`: vale já no segundo envio, antes de a tela mudar.
  const sending = useRef(false);

  /** `email` é o endereço enviado, já normalizado. */
  function showFailure(error: unknown, email: string) {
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
  }

  function submit(event: FormEvent) {
    event.preventDefault();
    // O botão não usa `disabled` (perderia o foco): quem barra o envio repetido é o formulário.
    if (sending.current) return;
    void handleSubmit(
      (input) => {
        if (sending.current) return;
        sending.current = true;
        // O valor cru: o do `input` já vem normalizado pelo schema.
        sentEmail.current = getValues('email');
        invite.mutate(input, {
          onError: (error) => showFailure(error, input.email),
          onSettled: () => {
            sending.current = false;
          },
        });
      },
      // A confirmação do convite anterior some também quando o envio para na validação.
      () => invite.reset(),
    )(event);
  }

  return (
    // `noValidate`: quem valida é o schema, com as mensagens em português.
    <form noValidate onSubmit={submit} className="flex flex-col gap-4">
      <p className="text-sm leading-normal text-fg-soft">
        A pessoa entra na {TERMO_EQUIPE} no primeiro login com o Google, usando o e-mail convidado.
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
        aria-disabled={invite.isPending}
        className="md:self-start"
      >
        Convidar
      </Button>
      {/* Existe antes de ter texto, para o leitor de tela anunciar; vazia, não ocupa espaço. */}
      <p role="status" className="text-[13.5px] leading-normal wrap-anywhere empty:-mt-4">
        {invite.isPending && <span className="text-fg-muted">Criando o convite…</span>}
        {invite.data && (
          <span className="flex items-start gap-2 text-fg">
            <Check
              aria-hidden="true"
              size={16}
              strokeWidth={1.8}
              className="mt-0.5 shrink-0 text-livre"
            />
            <span className="min-w-0">
              Convite criado para {invite.data.email}. {NO_EMAIL_NOTICE}
            </span>
          </span>
        )}
      </p>
    </form>
  );
}
