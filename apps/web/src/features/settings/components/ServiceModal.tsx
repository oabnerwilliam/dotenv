import { Field } from '../../../components/ui/Field';
import { Select } from '../../../components/ui/Select';
import { useServiceModal } from '../hooks/useServiceModal';
import { DATA_FIELD } from '../utils/constants';
import type { ServiceModalProps } from '../utils/types';
import { ConflictBanner } from './ConflictBanner';
import { FormModal } from './FormModal';

/** Quem usa monta o modal só enquanto ele está aberto: assim cada abertura começa limpa. */
export const ServiceModal = ({ service, sectionHeading, onClose }: ServiceModalProps) => {
  const {
    close,
    register,
    errors,
    save,
    conflict,
    submit,
    focusName,
    noCodeConnection,
    canChoose,
    repositoryOptions,
    chooseRepository,
    listNote,
    pathHint,
    texts,
  } = useServiceModal({ service, onClose });

  return (
    <FormModal
      {...texts}
      request={save}
      failure={errors.root?.message}
      onSubmit={submit}
      onOpenFocus={focusName}
      close={close}
      sectionHeading={sectionHeading}
      conflict={
        <ConflictBanner
          conflict={conflict}
          changedTitle="Outra pessoa alterou este serviço"
          goneTitle="Este serviço não existe mais"
        />
      }
    >
      <Field
        {...DATA_FIELD}
        label="Nome do serviço"
        hint="Por exemplo, ui ou server. Não pode repetir no projeto."
        error={errors.name?.message}
        {...register('name')}
      />
      {canChoose && (
        <Select
          mono
          label="Escolher da conexão"
          // Sempre sem valor: é um atalho que preenche os campos abaixo, que seguem editáveis.
          value=""
          placeholder="Escolha um repositório da conexão"
          options={repositoryOptions}
          onValueChange={chooseRepository}
        />
      )}
      {listNote && (
        <p role="note" className="text-[13px] text-fg-muted">
          {listNote}
        </p>
      )}
      <Field
        {...DATA_FIELD}
        label="Caminho do repositório (opcional)"
        hint={pathHint}
        // `readOnly`, e não `disabled`: o formulário não deve perder o valor salvo no envio.
        readOnly={noCodeConnection}
        error={errors.repositoryExternalId?.message}
        {...register('repositoryExternalId')}
      />
      <Field
        {...DATA_FIELD}
        label="Endereço do repositório (opcional)"
        hint="O endereço da página do repositório, com https."
        inputMode="url"
        readOnly={noCodeConnection}
        error={errors.repositoryUrl?.message}
        {...register('repositoryUrl')}
      />
      <Field
        {...DATA_FIELD}
        label="Branch base"
        hint="Branch em que o serviço fica quando o ambiente está livre."
        error={errors.baseBranch?.message}
        {...register('baseBranch')}
      />
    </FormModal>
  );
};
