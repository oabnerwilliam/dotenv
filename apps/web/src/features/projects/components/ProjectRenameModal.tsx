import { Button } from '../../../components/ui/Button';
import { Field } from '../../../components/ui/Field';
import { Modal } from '../../../components/ui/Modal';
import { ModalFailure } from '../../../components/ui/ModalFailure';
import { ModalFooter } from '../../../components/ui/ModalFooter';
import { useProjectRenameModal } from '../hooks/useProjectRenameModal';
import type { ProjectRenameModalProps } from '../utils/types';

/** Salvar é a confirmação. Montado só enquanto aberto: cada abertura começa do nome atual. */
export const ProjectRenameModal = (props: ProjectRenameModalProps) => {
  const { project } = props;
  const { formId, register, errors, sending, submit, dismiss, focusName } =
    useProjectRenameModal(props);

  return (
    <Modal
      open
      onOpenChange={dismiss}
      title="Renomear projeto"
      focusOnOpen={focusName}
      footer={
        <ModalFooter onCancel={dismiss} status={sending ? 'Salvando o nome…' : null}>
          <Button
            type="submit"
            form={formId}
            variant="accent"
            prompt
            disabled={sending}
            className="flex-auto"
          >
            Salvar
          </Button>
        </ModalFooter>
      }
    >
      <form id={formId} noValidate onSubmit={submit}>
        <Field
          label="Nome do projeto"
          autoComplete="off"
          hint={
            <span className="wrap-anywhere">
              O endereço <span className="font-mono text-[0.93em]">{project.slug}</span> não muda.
            </span>
          }
          error={errors.name?.message}
          {...register('name')}
        />
      </form>
      {errors.root && (
        <ModalFailure title="Não foi possível renomear o projeto">
          {errors.root.message}
        </ModalFailure>
      )}
    </Modal>
  );
};
