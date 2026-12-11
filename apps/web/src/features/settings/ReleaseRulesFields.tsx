import type { Rules, RulesResponse } from '@env/shared';
import { TriangleAlert } from 'lucide-react';
import {
  Controller,
  useWatch,
  type Control,
  type FieldErrors,
  type UseFormRegister,
} from 'react-hook-form';
import { Button } from '../../components/ui/Button';
import { ChipCheckboxGroup, type ChipOption } from '../../components/ui/ChipCheckboxGroup';
import { Field } from '../../components/ui/Field';
import { FieldError } from '../../components/ui/fieldParts';
import { Skeleton } from '../../components/ui/Skeleton';
import { Switch } from '../../components/ui/Switch';
import { useRulesStatuses } from './useRulesStatuses';

const HINT_CLASS = 'text-[12.5px] leading-normal text-fg-muted wrap-anywhere';

type ReleaseRulesFieldsProps = {
  control: Control<Rules>;
  register: UseFormRegister<Rules>;
  errors: FieldErrors<Rules>;
  /** O que está salvo: a lista de status é a da chave gravada, não a que está sendo digitada. */
  rules: RulesResponse;
  /** Some a confirmação "Regras salvas." na próxima alteração. */
  onChange: () => void;
  /** Só admin lista os status da plataforma; quem só lê vê os escolhidos. */
  canEdit: boolean;
};

/**
 * A liberação automática (fase 2, história 12): desligada por padrão, só atinge ambiente "em uso"
 * e na dúvida não libera (o servidor decide; aqui só se escolhe o que dispara).
 */
export function ReleaseRulesFields({
  control,
  register,
  errors,
  rules,
  onChange,
  canEdit,
}: ReleaseRulesFieldsProps) {
  const releaseOnStatus = useWatch({ control, name: 'releaseOnStatus' });

  return (
    <fieldset className="flex min-w-0 flex-col gap-3 rounded-md border border-line-strong p-4">
      <legend className="px-2 text-sm font-semibold text-fg">Liberação automática</legend>
      <p className="text-[13.5px] leading-normal text-fg-muted">
        Desligada por padrão. Só libera ambiente <strong className="font-semibold">em uso</strong>;
        reservado e bloqueado ficam como estão, e na dúvida nada é liberado. Cada liberação aparece
        no Histórico.
      </p>
      <Controller
        control={control}
        name="releaseOnStatus"
        rules={{ onChange }}
        render={({ field }) => (
          <Switch
            label="Liberar quando o ticket mudar de status"
            checked={field.value}
            onCheckedChange={field.onChange}
            onBlur={field.onBlur}
            ref={field.ref}
          />
        )}
      />
      {/* A chave fica sempre à mostra: a lista de status vem da chave já salva, então é preciso
          poder salvá-la antes de ligar (ligado, o formulário exige ao menos um status). */}
      <Field
        label="Chave do projeto no gerenciador de tarefas"
        mono
        autoComplete="off"
        autoCapitalize="none"
        autoCorrect="off"
        spellCheck={false}
        hint="Os status vêm deste projeto no gerenciador de tarefas. Exemplo: ACME"
        error={errors.trackerProjectKey?.message}
        {...register('trackerProjectKey', { onChange })}
      />
      {releaseOnStatus && (
        <div className="flex min-w-0 flex-col gap-3 border-l-2 border-line-strong pl-4">
          <StatusChoice
            control={control}
            error={errors.releaseStatuses?.message}
            rules={rules}
            onChange={onChange}
            canEdit={canEdit}
          />
        </div>
      )}
      <Controller
        control={control}
        name="releaseOnMerge"
        rules={{ onChange }}
        render={({ field }) => (
          <Switch
            label="Liberar quando o PR/MR for mesclado"
            checked={field.value}
            onCheckedChange={field.onChange}
            onBlur={field.onBlur}
            ref={field.ref}
          />
        )}
      />
      <p className={HINT_CLASS}>
        Libera quando o pull request (ou merge request) de todos os serviços que estão fora da
        branch base foi mesclado na base, depois de o ambiente ficar em uso. Sem PR ou em caso de
        dúvida, não libera.
      </p>
    </fieldset>
  );
}

type StatusChoiceProps = {
  control: Control<Rules>;
  error: string | undefined;
  rules: RulesResponse;
  onChange: () => void;
  canEdit: boolean;
};

// Os chips dos status da plataforma, com tudo o que pode faltar antes deles: a chave ainda não
// gravada, a conexão, a lista.
function StatusChoice({ control, error, rules, onChange, canEdit }: StatusChoiceProps) {
  const typedKey = useWatch({ control, name: 'trackerProjectKey' }).trim();
  const chosen = useWatch({ control, name: 'releaseStatuses' });
  const query = useRulesStatuses(canEdit, rules.trackerProjectKey);

  const typedIsSaved = typedKey === rules.trackerProjectKey;
  const data = query.data;

  let body;
  if (!canEdit) {
    // A lista da plataforma é só do admin: quem lê vê o que está escolhido.
    body =
      chosen.length === 0 ? (
        <p className={HINT_CLASS}>Nenhum status escolhido.</p>
      ) : (
        <ChipCheckboxGroup
          label="Escolhidos agora"
          mono
          options={chosen.map((value) => ({ value }))}
          value={chosen}
          onValueChange={() => {}}
        />
      );
  } else if (typedKey === '') {
    body = <p className={HINT_CLASS}>Informe a chave do projeto para listar os status.</p>;
  } else if (!typedIsSaved) {
    // A lista vem da chave gravada: com outra digitada, só depois de salvar.
    body = <p className={HINT_CLASS}>Salve as regras para listar os status desta chave.</p>;
  } else if (query.isPending) {
    body = (
      <>
        <div aria-hidden="true" className="flex flex-wrap gap-2">
          <Skeleton className="h-11 w-24" />
          <Skeleton className="h-11 w-24" />
          <Skeleton className="h-11 w-24" />
        </div>
        <p role="status" className={HINT_CLASS}>
          Carregando os status…
        </p>
      </>
    );
  } else if (query.isError || data?.state === 'unavailable') {
    body = (
      <>
        <p
          role="status"
          className="flex items-start gap-2 text-[13.5px] leading-normal text-fg-soft"
        >
          <TriangleAlert
            aria-hidden="true"
            size={16}
            strokeWidth={1.8}
            className="mt-0.5 shrink-0 text-uso"
          />
          Não foi possível listar os status agora. Nada é liberado por status enquanto a lista não
          vier.
        </p>
        <Button variant="ghost" className="self-start" onClick={() => void query.refetch()}>
          Tentar de novo
        </Button>
        {/* Sem a lista, o que já está escolhido continua à vista e pode ser desmarcado. */}
        {chosen.length > 0 && (
          <Controller
            control={control}
            name="releaseStatuses"
            rules={{ onChange }}
            render={({ field }) => (
              <ChipCheckboxGroup
                label="Escolhidos agora"
                mono
                options={chosen.map((value) => ({ value }))}
                value={field.value}
                onValueChange={field.onChange}
                describedBy={error ? 'release-statuses-error' : undefined}
              />
            )}
          />
        )}
      </>
    );
  } else if (data?.state === 'no_tracker') {
    body = (
      // Sem link: sair daqui perderia o que não foi salvo.
      <p className={HINT_CLASS}>
        Este projeto ainda não tem conexão de tarefas. Escolha uma em Configurações &gt; Projeto.
      </p>
    );
  } else if (data?.state === 'no_key') {
    body = <p className={HINT_CLASS}>Informe a chave do projeto para listar os status.</p>;
  } else if (data) {
    // O que foi escolhido e a plataforma não tem mais continua na lista, avisando.
    const missing = chosen.filter((name) => !data.statuses.includes(name));
    const options: ChipOption[] = [
      ...data.statuses.map((value) => ({ value })),
      ...missing.map((value) => ({ value, missing: true })),
    ];
    body = (
      <>
        <Controller
          control={control}
          name="releaseStatuses"
          rules={{ onChange }}
          render={({ field }) => (
            <ChipCheckboxGroup
              label="Status que liberam"
              mono
              options={options}
              value={field.value}
              onValueChange={field.onChange}
              describedBy={error ? 'release-statuses-error' : undefined}
            />
          )}
        />
        {missing.length > 0 && (
          <p
            role="status"
            className="flex items-start gap-2 text-[13.5px] leading-normal text-fg-soft"
          >
            <TriangleAlert
              aria-hidden="true"
              size={16}
              strokeWidth={1.8}
              className="mt-0.5 shrink-0 text-uso"
            />
            <span>
              {missing.length === 1
                ? 'Um status escolhido não existe mais na plataforma: '
                : 'Alguns status escolhidos não existem mais na plataforma: '}
              <strong className="font-mono font-semibold">{missing.join(', ')}</strong>. Ele não
              libera nada até você escolher outro e salvar.
            </span>
          </p>
        )}
        {data.statuses.length === 0 && (
          <p className={HINT_CLASS}>A plataforma não listou nenhum status para esta chave.</p>
        )}
      </>
    );
  }

  return (
    <div className="flex min-w-0 flex-col gap-2">
      {/* Sem chips (lista ainda não veio), o título do grupo ainda diz o que se escolhe aqui. */}
      {!(data?.state === 'ok' && typedIsSaved && typedKey !== '') && (
        <span className="text-[13px] font-semibold text-fg-soft">Status que liberam</span>
      )}
      {body}
      {error && <FieldError id="release-statuses-error">{error}</FieldError>}
    </div>
  );
}
