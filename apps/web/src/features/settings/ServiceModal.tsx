import { serviceInputSchema, type Service, type ServiceInput } from '@env/shared';
import { zodResolver } from '@hookform/resolvers/zod';
import type { RefObject } from 'react';
import { useForm } from 'react-hook-form';
import type { z } from 'zod';
import { Field } from '../../components/ui/Field';
import { Select } from '../../components/ui/Select';
import { useModalClose } from '../../components/ui/useModalClose';
import { FormModal, useModalSubmit } from './FormModal';
import { useProjectConnections } from '../projects/useProjectConnections';
import { useRepositories } from './useRepositories';
import { useSaveService } from './useServices';

/** O que está digitado, antes de o schema aparar os textos e trocar o vazio por `null`. */
type ServiceValues = z.input<typeof serviceInputSchema>;

/** Campos de dado: sem correção, maiúscula automática nem autocompletar. */
const DATA_FIELD = {
  mono: true,
  autoComplete: 'off',
  autoCapitalize: 'none',
  autoCorrect: 'off',
  spellCheck: false,
} as const;

type ServiceModalProps = {
  /** O serviço como estava na abertura; sem ele, o modal cria um. */
  service?: Service;
  sectionHeading: RefObject<HTMLHeadingElement | null>;
  onClose: () => void;
};

/** Quem usa monta o modal só enquanto ele está aberto: assim cada abertura começa limpa. */
export function ServiceModal({ service, sectionHeading, onClose }: ServiceModalProps) {
  const close = useModalClose(onClose);
  // Só sabemos que não há conexão quando a resposta chegou: antes disso o campo fica livre.
  const noCodeConnection = useProjectConnections().data?.code === null;
  const form = useForm<ServiceValues, unknown, ServiceInput>({
    resolver: zodResolver(serviceInputSchema),
    defaultValues: {
      name: service?.name ?? '',
      repositoryExternalId: service?.repositoryExternalId ?? '',
      repositoryUrl: service?.repositoryUrl ?? '',
      baseBranch: service?.baseBranch ?? 'main',
    },
  });
  const { register, setFocus, setValue } = form;
  const repos = useRepositories();
  const { errors } = form.formState;
  const save = useSaveService(service?.id, () => close.succeed(false));
  const submit = useModalSubmit(form, save, [
    'name',
    'repositoryExternalId',
    'repositoryUrl',
    'baseBranch',
  ]);

  return (
    <FormModal
      title={service ? 'Editar serviço' : 'Novo serviço'}
      actionLabel={service ? 'Salvar' : 'Criar serviço'}
      sendingText={service ? 'Salvando o serviço…' : 'Criando o serviço…'}
      errorTitle={
        service ? 'Não foi possível salvar o serviço' : 'Não foi possível criar o serviço'
      }
      request={save}
      failure={errors.root?.message}
      onSubmit={submit}
      onOpenFocus={() => setFocus('name')}
      close={close}
      sectionHeading={sectionHeading}
    >
      <Field
        {...DATA_FIELD}
        label="Nome do serviço"
        hint="Por exemplo, ui ou server. Não pode repetir no projeto."
        error={errors.name?.message}
        {...register('name')}
      />
      {repos.repositories.length > 0 && !noCodeConnection && (
        <Select
          mono
          label="Escolher da conexão"
          // Sempre sem valor: é um atalho que preenche os campos abaixo, que seguem editáveis.
          value=""
          placeholder="Escolha um repositório da conexão"
          options={repos.repositories.map(({ externalId }) => ({
            value: externalId,
            label: externalId,
          }))}
          onValueChange={(externalId) => {
            const chosen = repos.repositories.find((item) => item.externalId === externalId);
            if (!chosen) return;
            setValue('repositoryExternalId', chosen.externalId, { shouldDirty: true });
            setValue('repositoryUrl', chosen.url, { shouldDirty: true });
          }}
        />
      )}
      {!noCodeConnection && (repos.failed || (repos.loaded && !repos.complete)) && (
        <p role="note" className="text-[13px] text-fg-muted">
          {repos.failed
            ? 'Não foi possível ler a lista da conexão agora. Digite o caminho do repositório.'
            : 'Há mais repositórios do que os listados. Se não achar o seu, digite o caminho.'}
        </p>
      )}
      <Field
        {...DATA_FIELD}
        label="Caminho do repositório (opcional)"
        hint={
          noCodeConnection
            ? 'Escolha a conexão de código do projeto em Configurações > Projeto para informar o repositório.'
            : 'Na conexão de código do projeto, como a plataforma o chama. Por exemplo, acme/atlas-ui.'
        }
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
}
