import { Button } from '../../../components/ui/Button';
import { Field } from '../../../components/ui/Field';
import { Modal } from '../../../components/ui/Modal';
import { ModalFailure } from '../../../components/ui/ModalFailure';
import { ModalFooter } from '../../../components/ui/ModalFooter';
import { useProjectCreateModal } from '../hooks/useProjectCreateModal';
import type { ProjectCreateModalProps } from '../utils/types';

/** Quem usa monta o modal só enquanto ele está aberto: assim cada abertura começa limpa. */
export const ProjectCreateModal = (props: ProjectCreateModalProps) => {
  const {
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
  } = useProjectCreateModal(props);

  return (
    <Modal
      open
      onOpenChange={dismiss}
      title="Novo projeto"
      focusOnOpen={focusName}
      focusOnClose={returnFocus}
      footer={
        <ModalFooter onCancel={dismiss} status={sending ? 'Criando o projeto…' : null}>
          {/* Fica fora do `<form>`, no rodapé: o atributo `form` liga um ao outro. */}
          <Button
            type="submit"
            form={formId}
            variant="accent"
            prompt
            disabled={sending}
            className="flex-auto"
          >
            Criar projeto
          </Button>
        </ModalFooter>
      }
    >
      {/* `noValidate`: quem valida é o schema, com as mensagens em português. */}
      <form id={formId} noValidate onSubmit={submit} className="flex flex-col gap-[18px]">
        <Field
          label="Nome do projeto"
          autoComplete="off"
          error={errors.name?.message}
          {...register('name', { onChange: followName })}
        />
        <Field
          label="Endereço"
          mono
          autoComplete="off"
          autoCapitalize="none"
          spellCheck={false}
          hint="Letras minúsculas, números e hífens, de 2 a 40 caracteres. Não dá para mudar depois."
          error={errors.slug?.message}
          {...register('slug', { onChange: keepAddress })}
        />
      </form>
      {errors.root && (
        <ModalFailure title="Não foi possível criar o projeto">{errors.root.message}</ModalFailure>
      )}
    </Modal>
  );
};
