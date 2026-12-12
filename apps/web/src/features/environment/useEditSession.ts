// Tudo o que o formulário de edição precisa além dos campos: abrir, enviar, conflito, recarregar
// e cancelar. Quem usa é o `EnvironmentDrawer`, que desenha o rodapé e o aviso de descarte.
import { editEnvironmentSchema, type EditEnvironment, type EnvironmentView } from '@env/shared';
import { zodResolver } from '@hookform/resolvers/zod';
import { useId, useRef, useState, type FormEvent } from 'react';
import { useForm } from 'react-hook-form';
import { ApiError, WRITE_TIMEOUT_MESSAGE } from '../../lib/api';
import { applyApiErrors } from '../../lib/forms';
import { displayError } from '../../lib/mutations';
import { toEditValues, type EditValues } from './editValues';
import { useSaveEnvironment } from './useSaveEnvironment';

type EditSessionOptions = {
  environment: EnvironmentView;
  /** O formulário abre e fecha pelo endereço (`?acao=editar`). */
  onEditingChange: (editing: boolean) => void;
  /** Busca o board de novo e devolve o ambiente como o servidor o tem agora. */
  onReload: () => Promise<EnvironmentView | undefined>;
};

/** O primeiro campo: o chip de uso marcado. */
export const firstField = (formId: string) =>
  document
    .getElementById(formId)
    ?.querySelector<HTMLElement>('[role="radio"][aria-checked="true"]');

export function useEditSession({ environment, onEditingChange, onReload }: EditSessionOptions) {
  const formId = useId();
  // Os `defaultValues` valem para a montagem; ao abrir o formulário de novo, `reset` os troca
  // pelos dados salvos. Uma atualização do board com o formulário aberto não os toca.
  const form = useForm<EditValues, unknown, EditEnvironment>({
    resolver: zodResolver(editEnvironmentSchema),
    defaultValues: toEditValues(environment),
  });
  const save = useSaveEnvironment(environment);
  const [conflict, setConflict] = useState(false);
  const [reloading, setReloading] = useState(false);
  const [saved, setSaved] = useState(false);
  // Uma referência, e não `save.isPending`: vale já no segundo envio, antes de a tela mudar.
  const locked = useRef(false);
  const [sending, setSending] = useState(false);

  function begin() {
    form.reset(toEditValues(environment));
    setConflict(false);
    setSaved(false);
    onEditingChange(true);
  }

  function cancel() {
    form.reset(toEditValues(environment));
    setConflict(false);
    onEditingChange(false);
  }

  function submit(event: FormEvent) {
    void form.handleSubmit((input) => {
      if (locked.current) return;
      locked.current = true;
      setSending(true);
      save.mutate(input, {
        onSuccess: () => {
          locked.current = false;
          setSending(false);
          setConflict(false);
          setSaved(true);
          onEditingChange(false);
        },
        onError: (error) => {
          locked.current = false;
          setSending(false);
          if (error instanceof ApiError && error.code === 'VERSION_CONFLICT') {
            setConflict(true);
            return;
          }
          setConflict(false);
          applyApiErrors(displayError(error), form.setError);
          const refused = error instanceof ApiError ? Object.keys(error.fields ?? {}) : [];
          // Só há o que focar nos campos que têm controle na tela.
          const first = refused.find((name) => !name.endsWith('.serviceId') && name !== '_');
          if (first) form.setFocus(first as Parameters<typeof form.setFocus>[0]);
        },
      });
    })(event);
  }

  async function reload() {
    if (reloading) return;
    setReloading(true);
    try {
      const fresh = await onReload();
      if (!fresh) return;
      form.reset(toEditValues(fresh));
      setConflict(false);
      // O botão "Recarregar" sai da tela com a faixa: o foco vai ao primeiro campo.
      requestAnimationFrame(() => firstField(formId)?.focus());
    } finally {
      setReloading(false);
    }
  }

  return {
    formId,
    form,
    dirty: form.formState.isDirty,
    sending,
    conflict,
    reloading,
    saved,
    failed: Boolean(form.formState.errors.root),
    timedOut: form.formState.errors.root?.message === WRITE_TIMEOUT_MESSAGE,
    begin,
    cancel,
    submit,
    reload,
  };
}
