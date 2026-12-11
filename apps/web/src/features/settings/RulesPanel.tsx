import {
  DURATION_LABEL,
  durationSchema,
  rulesSchema,
  type Rules,
  type RulesResponse,
} from '@env/shared';
import { zodResolver } from '@hookform/resolvers/zod';
import { Check } from 'lucide-react';
import { useEffect, useRef, useState, type FormEvent, type RefObject } from 'react';
import { Controller, useForm, useWatch } from 'react-hook-form';
import { Banner } from '../../components/ui/Banner';
import { Button } from '../../components/ui/Button';
import { DiscardDialog } from '../../components/ui/DiscardDialog';
import { Field } from '../../components/ui/Field';
import { Select } from '../../components/ui/Select';
import { Switch } from '../../components/ui/Switch';
import { ApiError } from '../../lib/api';
import { applyApiErrors } from '../../lib/forms';
import { useMember } from '../../lib/auth';
import { displayError, isVersionConflict } from '../../lib/mutations';
import { ConflictBanner } from './ConflictBanner';
import { ReleaseRulesFields } from './ReleaseRulesFields';
import { SettingsPanel } from './SettingsPanel';
import { PanelStates } from './SettingsStates';
import { useConflict } from './useConflict';
import { useLeaveGuard } from './useLeaveGuard';
import { useRules, useSaveRules } from './useRules';

const DURATION_OPTIONS = durationSchema.options.map((value) => ({
  value,
  label: DURATION_LABEL[value],
}));

/** Os campos na ordem da tela: o foco vai ao primeiro que a API recusar. */
const FIELDS = [
  'validateConsistency',
  'ticketRegex',
  'defaultDuration',
  'releaseOnStatus',
  'trackerProjectKey',
  'releaseStatuses',
  'releaseOnMerge',
] as const;

// Os status são uma lista: duas listas com os mesmos nomes na mesma ordem são o mesmo valor.
const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);

export function RulesPanel() {
  const query = useRules();
  const heading = useRef<HTMLHeadingElement>(null);

  return (
    <SettingsPanel page="regras" headingRef={heading}>
      {() => (
        <>
          <PanelStates query={query} subject="as regras" skeleton="rules" heading={heading} />
          {query.data && <RulesForm rules={query.data} refetch={query.refetch} heading={heading} />}
        </>
      )}
    </SettingsPanel>
  );
}

type RulesFormProps = {
  /** O que está salvo no servidor, como a última consulta o trouxe. */
  rules: RulesResponse;
  refetch: ReturnType<typeof useRules>['refetch'];
  /** O título da página: recebe o foco quando quem o tinha some. */
  heading: RefObject<HTMLHeadingElement | null>;
};

/** Nasce das regras carregadas. */
function RulesForm({ rules, refetch, heading }: RulesFormProps) {
  const {
    register,
    control,
    handleSubmit,
    getValues,
    setValue,
    setError,
    clearErrors,
    setFocus,
    reset,
    formState,
  } = useForm<Rules>({ resolver: zodResolver(rulesSchema), defaultValues: rules });
  const { errors, isDirty } = formState;
  const [saved, setSaved] = useState(false);
  // Só admin grava as regras (a API recusa o resto); sem a sessão carregada, nada é afirmado.
  const member = useMember();
  const canEdit = member?.role === 'admin';

  // Uma busca nova só muda o formulário sem alteração: o que está sendo editado nunca é
  // sobrescrito. Se a pessoa voltar ao valor antigo, o que chegou entra nessa hora. `applied` é
  // também a versão em que o formulário se baseia: é a que a gravação envia.
  const applied = useRef(rules);
  useEffect(() => {
    if (isDirty || applied.current === rules) return;
    applied.current = rules;
    reset(rules);
  }, [rules, isDirty, reset]);

  // Outra pessoa gravou antes: o formulário fica como está até a pessoa recarregar.
  const conflict = useConflict<RulesResponse>({
    fetchFresh: async () => (await refetch({ throwOnError: true })).data,
    apply: (fresh) => {
      applied.current = fresh;
      reset(fresh);
      setSaved(false);
    },
  });

  // A confirmação some na próxima alteração feita pela pessoa.
  const forgetSaved = () => setSaved(false);

  // O padrão que a conexão de tarefas do projeto sugere, enquanto o campo ainda for outro.
  const typedRegex = useWatch({ control, name: 'ticketRegex' });
  const suggested = rules.suggestedTicketRegex;
  const showSuggestion = suggested !== null && typedRegex.trim() !== suggested;
  function applySuggestion() {
    if (suggested === null) return;
    // Só preenche o campo: ainda é preciso salvar.
    setValue('ticketRegex', suggested, { shouldDirty: true, shouldValidate: true });
    forgetSaved();
    setFocus('ticketRegex');
  }

  // O formulário como estava no envio, para saber na resposta o que mudou desde então.
  const sent = useRef<Rules>(rules);
  const save = useSaveRules((next) => {
    const now = getValues();
    // As regras salvas passam a ser a base, mesmo que a pessoa já esteja mexendo de novo.
    applied.current = next;
    conflict.clear();
    reset(next);
    // O que a pessoa mudou durante o envio continua na tela, como alteração não salva.
    for (const name of FIELDS) {
      if (!same(now[name], sent.current[name])) {
        setValue(name, now[name], { shouldDirty: true });
      }
    }
    setSaved(true);
  });
  const sending = save.isPending;
  // Sair por um link com algo não salvo pergunta antes.
  const leaving = useLeaveGuard(isDirty, sending, heading);
  const idle = !isDirty || sending;
  // Uma referência, e não `sending`: vale já no segundo envio, antes de a tela mudar.
  const locked = useRef(false);

  function submit(event: FormEvent) {
    event.preventDefault();
    // Os botões não usam `disabled` (perderiam o foco): quem barra é o formulário.
    if (locked.current || !isDirty) return;
    void handleSubmit((input) => {
      if (locked.current) return;
      locked.current = true;
      sent.current = getValues();
      setSaved(false);
      save.mutate(
        { ...input, version: applied.current.version },
        {
          onError: (error) => {
            if (isVersionConflict(error)) {
              clearErrors('root');
              conflict.show();
              return;
            }
            applyApiErrors(displayError(error), setError);
            const fields = error instanceof ApiError ? error.fields : undefined;
            const first = FIELDS.find((name) => fields?.[name]);
            if (first) setFocus(first);
          },
          onSettled: () => {
            locked.current = false;
          },
        },
      );
    })();
  }

  function discard() {
    if (idle) return;
    applied.current = rules;
    reset(rules);
    conflict.clear();
    setSaved(false);
  }

  return (
    // `noValidate`: quem valida é o schema, com as mensagens em português.
    <form noValidate onSubmit={submit} className="flex flex-col gap-4">
      {/* Membro vê as regras sem poder mudá-las: o `fieldset` desativa tudo o que há dentro. */}
      <fieldset disabled={!canEdit} className="m-0 flex min-w-0 flex-col gap-4 border-0 p-0">
        {/* Sem alteração (a pessoa desfez tudo), o aviso não tem mais o que proteger. */}
        {isDirty && (
          <ConflictBanner
            conflict={conflict}
            changedTitle="Outra pessoa alterou as regras"
            goneTitle="O projeto não existe mais"
          />
        )}
        <Controller
          control={control}
          name="validateConsistency"
          rules={{ onChange: forgetSaved }}
          render={({ field }) => (
            <Switch
              label="Validar consistência de branch entre os serviços"
              checked={field.value}
              onCheckedChange={field.onChange}
              onBlur={field.onBlur}
              ref={field.ref}
            />
          )}
        />
        <Field
          label="Padrão do código do ticket na branch"
          mono
          autoComplete="off"
          autoCapitalize="none"
          autoCorrect="off"
          spellCheck={false}
          hint="Usado para achar o ticket quando as branches têm nomes diferentes"
          error={errors.ticketRegex?.message}
          {...register('ticketRegex', { onChange: forgetSaved })}
        />
        {showSuggestion && (
          <div className="-mt-2 flex flex-wrap items-center gap-x-3 gap-y-2 text-[13px] text-fg-muted">
            <span>
              A conexão de tarefas do projeto sugere{' '}
              <code className="font-mono text-fg wrap-anywhere">{suggested}</code>.
            </span>
            <Button variant="ghost" size="sm" onClick={applySuggestion}>
              Usar o padrão da plataforma
            </Button>
          </div>
        )}
        <div className="max-w-[260px]">
          <Controller
            control={control}
            name="defaultDuration"
            rules={{ onChange: forgetSaved }}
            render={({ field }) => (
              <Select
                label="Prazo padrão da reserva"
                options={DURATION_OPTIONS}
                value={field.value}
                onValueChange={field.onChange}
                onBlur={field.onBlur}
                ref={field.ref}
                error={errors.defaultDuration?.message}
              />
            )}
          />
        </div>
        <ReleaseRulesFields
          control={control}
          register={register}
          errors={errors}
          rules={rules}
          onChange={forgetSaved}
          canEdit={canEdit}
        />
        {errors.root && (
          <Banner status="bloqueado" title="Não foi possível salvar as regras">
            {errors.root.message}
          </Banner>
        )}
      </fieldset>
      {canEdit ? (
        <div className="flex flex-wrap gap-2">
          <Button
            type="submit"
            variant="accent"
            prompt
            aria-disabled={idle}
            className="flex-auto md:flex-none"
          >
            Salvar alterações
          </Button>
          <Button variant="ghost" aria-disabled={idle} onClick={discard}>
            Descartar
          </Button>
        </div>
      ) : (
        member && (
          <p className="text-[13px] text-fg-muted">
            Só administradores alteram as regras. Você pode ver como estão.
          </p>
        )
      )}
      {/* Existe antes de ter texto, para o leitor de tela anunciar; vazia, não ocupa espaço. */}
      <p role="status" className="text-[13.5px] leading-normal empty:-mt-4">
        {sending && <span className="text-fg-muted">Salvando as regras…</span>}
        {saved && (
          <span className="flex items-start gap-2 text-fg">
            <Check
              aria-hidden="true"
              size={16}
              strokeWidth={1.8}
              className="mt-0.5 shrink-0 text-livre"
            />
            Regras salvas.
          </span>
        )}
      </p>
      {leaving.asking && (
        <DiscardDialog {...leaving.dialog}>
          O que você alterou nas regras ainda não foi salvo e será perdido.
        </DiscardDialog>
      )}
    </form>
  );
}
