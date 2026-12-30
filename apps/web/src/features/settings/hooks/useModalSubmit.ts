import { useCallback, useRef, type FormEvent } from 'react';
import type { FieldValues, Path, UseFormReturn } from 'react-hook-form';
import { ApiError } from '../../../lib/api';
import { applyApiErrors } from '../../../lib/forms';
import { displayError, isVersionConflict } from '../../../lib/mutations';
import type { Save } from '../utils/types';

/**
 * O envio do formulário: um pedido por vez, os erros da API nos campos e o foco no primeiro
 * deles. `fields` são os campos na ordem da tela. `onConflict` roda quando outra pessoa gravou
 * antes (versão velha): o aviso é da tela, e o que foi digitado fica.
 */
export const useModalSubmit = <Values extends FieldValues, Input>(
  form: UseFormReturn<Values, unknown, Input>,
  save: Save<Input>,
  fields: Path<Values>[],
  onConflict?: () => void,
) => {
  // Uma referência, e não a situação da mutação: vale já no segundo envio, antes de a tela
  // mudar. Só a falha libera: no sucesso o modal fecha.
  const locked = useRef(false);

  return useCallback(
    (event: FormEvent) => {
      void form.handleSubmit((input) => {
        if (locked.current) return;
        locked.current = true;
        save.mutate(input, {
          onError: (error) => {
            locked.current = false;
            if (onConflict && isVersionConflict(error)) {
              form.clearErrors('root');
              return onConflict();
            }
            applyApiErrors(displayError(error), form.setError);
            const refused = error instanceof ApiError ? error.fields : undefined;
            const first = fields.find((name) => refused?.[name]);
            if (first) form.setFocus(first);
          },
        });
      })(event);
    },
    [form, save, fields, onConflict],
  );
};
