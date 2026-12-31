import { createProjectSchema, slugify, type CreateProjectInput } from '@env/shared';
import { zodResolver } from '@hookform/resolvers/zod';
import { useCallback, useId, useRef, useState, type FormEvent } from 'react';
import { useForm } from 'react-hook-form';
import { useNavigate } from 'react-router';
import { ApiError } from '../../../lib/api';
import { applyApiErrors } from '../../../lib/forms';
import { displayError } from '../../../lib/mutations';
import { focusTitleOn } from '../../../lib/titleFocus';
import type { ProjectCreateModalProps } from '../utils/types';
import { useCreateProject } from './useCreateProject';

export const useProjectCreateModal = ({ onClose }: ProjectCreateModalProps) => {
  const formId = useId();
  const navigate = useNavigate();
  // Fechar não cancela o pedido enviado, mas quem fechou não é levado ao projeto novo.
  const dismissed = useRef(false);
  const dismiss = useCallback(() => {
    dismissed.current = true;
    onClose();
  }, [onClose]);
  // Criado o projeto, o foco é do título da página nova: o modal não o devolve a quem abriu.
  const created = useRef(false);
  const { register, handleSubmit, setValue, setError, setFocus, formState } =
    useForm<CreateProjectInput>({
      resolver: zodResolver(createProjectSchema),
      defaultValues: { name: '', slug: '' },
    });
  const { errors, isSubmitted } = formState;
  // Depois que a pessoa mexe no endereço, ele para de acompanhar o nome.
  const [addressEdited, setAddressEdited] = useState(false);

  const create = useCreateProject((project) => {
    if (dismissed.current) return;
    created.current = true;
    onClose();
    // `flushSync`: a tela nova entra antes de a antiga reagir à lista que acabou de mudar.
    const board = `/p/${project.slug}`;
    focusTitleOn(board);
    void navigate(board, { flushSync: true });
  });
  const { mutate } = create;
  const sending = create.isPending || create.isSuccess;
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
            const fields = error instanceof ApiError ? error.fields : undefined;
            if (fields?.name) setFocus('name');
            else if (fields?.slug) setFocus('slug');
          },
        });
      })(event);
    },
    [handleSubmit, mutate, setError, setFocus],
  );

  const followName = useCallback(
    (event: { target: { value: string } }) => {
      if (addressEdited) return;
      // Antes do primeiro envio ninguém vê erro; depois, o valor é revalidado.
      setValue('slug', slugify(event.target.value), { shouldValidate: isSubmitted });
    },
    [addressEdited, isSubmitted, setValue],
  );
  const keepAddress = useCallback(() => setAddressEdited(true), []);
  const focusName = useCallback(() => setFocus('name'), [setFocus]);
  // O seletor de projeto da nav, que abriu o modal, continua na tela e tiraria o foco do título.
  const returnFocus = useCallback(
    (opener: HTMLElement | null) => (created.current ? null : opener),
    [],
  );

  return {
    formId,
    register,
    errors,
    sending,
    submit,
    dismiss,
    followName,
    keepAddress,
    focusName,
    returnFocus,
  };
};
