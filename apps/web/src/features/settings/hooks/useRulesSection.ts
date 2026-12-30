// O formulário de uma seção das Regras. Todas gravam no mesmo `PUT rules`: cada uma envia as
// regras salvas com os seus campos por cima, na versão em que se baseia.
import type { Rules, RulesResponse } from '@env/shared';
import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react';
import { useForm, type Resolver } from 'react-hook-form';
import { ApiError } from '../../../lib/api';
import { applyApiErrors } from '../../../lib/forms';
import { displayError, isVersionConflict } from '../../../lib/mutations';
import { only, same, validateRules } from '../utils/functions';
import type { RulesSectionOptions } from '../utils/types';
import { useConflict } from './useConflict';
import { useSaveRules } from './useSaveRules';

/** `fields`: os campos da seção, na ordem da tela (o foco vai ao primeiro recusado). */
export const useRulesSection = (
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
) => {
  // A resposta de uma gravação chega à consulta um instante depois de chegar aqui.
  const latest = savedByMe && savedByMe.version > rules.version ? savedByMe : rules;
  // Aquilo em que o formulário se baseia: os campos das outras seções e a versão que ele envia.
  const base = useRef(latest);

  // O que se valida é o que vai ser gravado: o salvo, com os campos desta seção por cima.
  const resolver = useCallback<Resolver<Rules>>(
    (values, context, options) =>
      validateRules({ ...base.current, ...only(values, fields) }, context, options),
    [fields],
  );

  const {
    control,
    register,
    handleSubmit,
    formState,
    reset,
    getValues,
    setValue,
    setError,
    clearErrors,
    setFocus,
  } = useForm<Rules>({ resolver, defaultValues: latest });
  const { errors, isDirty } = formState;
  const [saved, setSaved] = useState(false);

  // Outra pessoa gravou antes: o formulário fica como está até a pessoa recarregar.
  const fetchFresh = useCallback(
    async () => (await refetch({ throwOnError: true })).data,
    [refetch],
  );
  const applyFresh = useCallback(
    (fresh: RulesResponse) => {
      base.current = fresh;
      reset(fresh);
      setSaved(false);
    },
    [reset],
  );
  const conflict = useConflict<RulesResponse>({ fetchFresh, apply: applyFresh });

  // Uma busca nova só muda o formulário sem alteração: o que está sendo editado nunca é
  // sobrescrito. Alterado, só uma gravação desta tela muda a base, e só se os campos daqui
  // continuam iguais no servidor; senão a versão velha leva ao aviso de "outra pessoa alterou".
  const { visible: conflicted, clear: clearConflict, show: showConflict } = conflict;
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
  const { mutate } = save;
  const sending = save.isPending;
  const idle = !isDirty || sending || busy;

  // Um campo de outra seção pode ser recusado (a chave apagada depois de a liberação ser ligada
  // aqui): não há onde marcá-lo, então a mensagem vai para a faixa.
  // Sem `useMemo`: o React Hook Form altera `errors` no lugar, e o valor guardado ficaria velho.
  const outside = Object.entries(errors).filter(
    ([name]) => name !== 'root' && !fields.includes(name as keyof Rules),
  );
  const failure = errors.root?.message ?? outside[0]?.[1]?.message;

  /** A cada alteração feita pela pessoa: a confirmação e o erro de outra seção ficaram velhos. */
  const changed = useCallback(() => {
    setSaved(false);
    clearErrors(outside.map(([name]) => name as keyof Rules));
  }, [outside, clearErrors]);

  const submit = useCallback(
    (event: FormEvent) => {
      event.preventDefault();
      // Os botões não usam `disabled` (perderiam o foco): quem barra é o formulário.
      if (busy || !isDirty) return;
      void handleSubmit((input) => {
        if (!takeTurn()) return;
        sent.current = getValues();
        setSaved(false);
        mutate(
          { ...input, version: base.current.version },
          {
            onError: (error) => {
              if (isVersionConflict(error)) {
                clearErrors('root');
                showConflict();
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
    },
    [
      busy,
      isDirty,
      handleSubmit,
      takeTurn,
      getValues,
      mutate,
      clearErrors,
      showConflict,
      setError,
      fields,
      setFocus,
      endTurn,
    ],
  );

  const discard = useCallback(() => {
    if (idle) return;
    base.current = latest;
    reset(latest);
    clearConflict();
    setSaved(false);
  }, [idle, latest, reset, clearConflict]);

  return {
    control,
    register,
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
};
