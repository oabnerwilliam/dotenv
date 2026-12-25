// O formulário de uma seção das Regras. As três gravam no mesmo `PUT rules`: cada uma envia as
// regras salvas com os seus campos por cima, na versão em que se baseia.
import { rulesSchema, type Rules, type RulesResponse } from '@env/shared';
import { zodResolver } from '@hookform/resolvers/zod';
import { useEffect, useRef, useState, type FormEvent } from 'react';
import { useForm, type Resolver } from 'react-hook-form';
import { ApiError } from '../../lib/api';
import { applyApiErrors } from '../../lib/forms';
import { displayError, isVersionConflict } from '../../lib/mutations';
import { useConflict } from './useConflict';
import { useSaveRules, type useRules } from './useRules';

/** O que o painel dá a cada seção. */
export type RulesSectionOptions = {
  /** O que está salvo no servidor, como a última consulta o trouxe. */
  rules: RulesResponse;
  /** O último salvo por qualquer seção desta tela. */
  savedByMe: RulesResponse | null;
  onSaved: (saved: RulesResponse) => void;
  refetch: ReturnType<typeof useRules>['refetch'];
  /** Alguma seção está enviando: os botões das outras esperam. */
  busy: boolean;
  /** Toma a vez de enviar. Vale já no segundo envio, antes de a tela mudar. */
  takeTurn: () => boolean;
  endTurn: () => void;
  /** A pergunta ao sair é uma só, do painel: cada seção conta se tem algo não salvo. */
  onDirtyChange: (section: string, dirty: boolean) => void;
};

const validate = zodResolver(rulesSchema);

// Os status são uma lista: duas listas com os mesmos nomes na mesma ordem são o mesmo valor.
const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);

const only = (values: Rules, fields: readonly (keyof Rules)[]) =>
  Object.fromEntries(fields.map((name) => [name, values[name]])) as Partial<Rules>;

/** `fields`: os campos da seção, na ordem da tela (o foco vai ao primeiro recusado). */
export function useRulesSection(
  fields: readonly (keyof Rules)[],
  {
    rules,
    savedByMe,
    onSaved,
    refetch,
    busy,
    takeTurn,
    endTurn,
    onDirtyChange,
  }: RulesSectionOptions,
) {
  // A resposta de uma gravação chega à consulta um instante depois de chegar aqui.
  const latest = savedByMe && savedByMe.version > rules.version ? savedByMe : rules;
  // Aquilo em que o formulário se baseia: os campos das outras seções e a versão que ele envia.
  const base = useRef(latest);

  // O que se valida é o que vai ser gravado: o salvo, com os campos desta seção por cima.
  const resolver: Resolver<Rules> = (values, context, options) =>
    validate({ ...base.current, ...only(values, fields) }, context, options);

  const { formState, reset, getValues, setValue, setError, clearErrors, setFocus, ...form } =
    useForm<Rules>({ resolver, defaultValues: latest });
  const { errors, isDirty } = formState;
  const [saved, setSaved] = useState(false);

  // Outra pessoa gravou antes: o formulário fica como está até a pessoa recarregar.
  const conflict = useConflict<RulesResponse>({
    fetchFresh: async () => (await refetch({ throwOnError: true })).data,
    apply: (fresh) => {
      base.current = fresh;
      reset(fresh);
      setSaved(false);
    },
  });

  // Uma busca nova só muda o formulário sem alteração: o que está sendo editado nunca é
  // sobrescrito. Alterado, só uma gravação desta tela muda a base, e só se os campos daqui
  // continuam iguais no servidor; senão a versão velha leva ao aviso de "outra pessoa alterou".
  const { visible: conflicted, clear: clearConflict } = conflict;
  useEffect(() => {
    if (isDirty) {
      if (
        savedByMe &&
        !conflicted &&
        savedByMe.version > base.current.version &&
        same(only(savedByMe, fields), only(base.current, fields))
      ) {
        base.current = savedByMe;
        // Um erro sobre o campo de outra seção valia para a base anterior.
        const others = (Object.keys(savedByMe) as (keyof Rules)[]).filter(
          (name) => !fields.includes(name),
        );
        clearErrors(others);
      }
      return;
    }
    if (latest === base.current || latest.version < base.current.version) return;
    base.current = latest;
    reset(latest);
    clearConflict();
  }, [latest, savedByMe, isDirty, conflicted, reset, clearErrors, clearConflict, fields]);

  const id = fields[0]!;
  useEffect(() => onDirtyChange(id, isDirty), [id, isDirty, onDirtyChange]);

  // O formulário como estava no envio, para saber na resposta o que mudou desde então.
  const sent = useRef<Rules>(latest);
  const save = useSaveRules((next) => {
    const now = getValues();
    // As regras salvas passam a ser a base, mesmo que a pessoa já esteja mexendo de novo.
    base.current = next;
    conflict.clear();
    reset(next);
    // O que a pessoa mudou durante o envio continua na tela, como alteração não salva.
    for (const name of fields) {
      if (!same(now[name], sent.current[name])) {
        setValue(name, now[name], { shouldDirty: true });
      }
    }
    setSaved(true);
    onSaved(next);
  });
  const sending = save.isPending;
  const idle = !isDirty || sending || busy;

  // Um campo de outra seção pode ser recusado (a chave apagada depois de a liberação ser ligada
  // aqui): não há onde marcá-lo, então a mensagem vai para a faixa.
  const outside = Object.entries(errors).filter(
    ([name]) => name !== 'root' && !fields.includes(name as keyof Rules),
  );
  const failure = errors.root?.message ?? outside[0]?.[1]?.message;

  /** A cada alteração feita pela pessoa: a confirmação e o erro de outra seção ficaram velhos. */
  function changed() {
    setSaved(false);
    clearErrors(outside.map(([name]) => name as keyof Rules));
  }

  function submit(event: FormEvent) {
    event.preventDefault();
    // Os botões não usam `disabled` (perderiam o foco): quem barra é o formulário.
    if (busy || !isDirty) return;
    void form.handleSubmit((input) => {
      if (!takeTurn()) return;
      sent.current = getValues();
      setSaved(false);
      save.mutate(
        { ...input, version: base.current.version },
        {
          onError: (error) => {
            if (isVersionConflict(error)) {
              clearErrors('root');
              conflict.show();
              return;
            }
            applyApiErrors(displayError(error), setError);
            const refused = error instanceof ApiError ? error.fields : undefined;
            const first = fields.find((name) => refused?.[name]);
            if (first) setFocus(first);
          },
          onSettled: endTurn,
        },
      );
    })();
  }

  function discard() {
    if (idle) return;
    base.current = latest;
    reset(latest);
    conflict.clear();
    setSaved(false);
  }

  return {
    control: form.control,
    register: form.register,
    setValue,
    setFocus,
    errors,
    isDirty,
    /** A última consulta ou o último salvo: o que está no servidor. */
    stored: latest,
    conflict,
    failure,
    saved,
    sending,
    idle,
    changed,
    submit,
    discard,
  };
}

export type RulesSectionState = ReturnType<typeof useRulesSection>;
