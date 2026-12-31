import { updateProjectSchema, type UpdateProjectInput } from '@env/shared';
import { zodResolver } from '@hookform/resolvers/zod';
import { useCallback, useId, useRef, type FormEvent } from 'react';
import { useForm } from 'react-hook-form';
import { ApiError } from '../../../lib/api';
import { applyApiErrors } from '../../../lib/forms';
import { displayError } from '../../../lib/mutations';
import type { ProjectRenameModalProps } from '../utils/types';
import { useRenameProject } from './useRenameProject';

export const useProjectRenameModal = ({ project, onClose }: ProjectRenameModalProps) => {
  const formId = useId();
  // Se a pessoa fechou durante o envio, o sucesso não pode fechar o que ela abrir depois.
  const dismissed = useRef(false);
  const dismiss = useCallback(() => {
    dismissed.current = true;
    onClose();
  }, [onClose]);
  const { register, handleSubmit, setError, setFocus, formState } = useForm<UpdateProjectInput>({
    resolver: zodResolver(updateProjectSchema),
    defaultValues: { name: project.name },
  });
  const { errors } = formState;

  const rename = useRenameProject(project.slug, () => {
    if (!dismissed.current) onClose();
  });
  const { mutate } = rename;
  const sending = rename.isPending || rename.isSuccess;
  // Uma referência, e não `sending`: vale já no segundo envio, antes de a tela mudar. Só a falha
  // libera: no sucesso o modal fecha.
  const locked = useRef(false);

  const submit = useCallback(
    (event: FormEvent) => {
      void handleSubmit((input) => {
        if (locked.current) return;
        locked.current = true;
        mutate(input, {
          onError: (error) => {
            locked.current = false;
            applyApiErrors(displayError(error), setError);
            if (error instanceof ApiError && error.fields?.name) setFocus('name');
          },
        });
      })(event);
    },
    [handleSubmit, mutate, setError, setFocus],
  );
  const focusName = useCallback(() => setFocus('name'), [setFocus]);

  return { formId, register, errors, sending, submit, dismiss, focusName };
};
