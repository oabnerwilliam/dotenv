import {
  serviceInputSchema,
  type Service,
  type ServiceInput,
  type ServiceUpdate,
} from '@env/shared';
import { zodResolver } from '@hookform/resolvers/zod';
import { useCallback, useMemo, useState } from 'react';
import { useForm } from 'react-hook-form';
import { useModalClose } from '../../../components/ui/useModalClose';
import { useProjectConnections } from '../../projects/hooks/useProjectConnections';
import { SERVICE_CREATE_TEXTS, SERVICE_EDIT_TEXTS, SERVICE_FIELDS } from '../utils/constants';
import { serviceToValues } from '../utils/functions';
import type { Save, ServiceModalProps, ServiceValues } from '../utils/types';
import { useConflict } from './useConflict';
import { useModalSubmit } from './useModalSubmit';
import { useRepositories } from './useRepositories';
import { useSaveService } from './useSaveService';
import { useServices } from './useServices';

export const useServiceModal = ({
  service,
  onClose,
}: Pick<ServiceModalProps, 'service' | 'onClose'>) => {
  const close = useModalClose(onClose);
  // Só sabemos que não há conexão quando a resposta chegou: antes disso o campo fica livre.
  const noCodeConnection = useProjectConnections().data?.code === null;
  const form = useForm<ServiceValues, unknown, ServiceInput>({
    resolver: zodResolver(serviceInputSchema),
    defaultValues: serviceToValues(service),
  });
  const { register, setFocus, setValue, reset } = form;
  const { loaded, complete, failed, repositories } = useRepositories();
  const { errors } = form.formState;
  const save = useSaveService(service?.id, () => close.succeed(false));
  const { mutate } = save;

  // O serviço em que o formulário se baseia: a gravação leva a versão dele. Recarregar o troca
  // pelo que está salvo agora.
  const [base, setBase] = useState(service);
  const { refetch } = useServices();
  const fetchFresh = useCallback(async () => {
    const { data } = await refetch({ throwOnError: true });
    return data?.find(({ id }) => id === service?.id);
  }, [refetch, service?.id]);
  const applyFresh = useCallback(
    (fresh: Service) => {
      setBase(fresh);
      reset(serviceToValues(fresh));
    },
    [reset],
  );
  const conflict = useConflict<Service>({ fetchFresh, apply: applyFresh });

  const request = useMemo<Save<ServiceInput | ServiceUpdate>>(
    () => ({
      mutate: (input, options) =>
        mutate(base ? { ...input, version: base.version } : input, options),
    }),
    [mutate, base],
  );
  const submit = useModalSubmit(form, request, SERVICE_FIELDS, conflict.show);
  const focusName = useCallback(() => setFocus('name'), [setFocus]);

  const repositoryOptions = useMemo(
    () => repositories.map(({ externalId }) => ({ value: externalId, label: externalId })),
    [repositories],
  );
  const chooseRepository = useCallback(
    (externalId: string) => {
      const chosen = repositories.find((item) => item.externalId === externalId);
      if (!chosen) return;
      setValue('repositoryExternalId', chosen.externalId, { shouldDirty: true });
      setValue('repositoryUrl', chosen.url, { shouldDirty: true });
    },
    [repositories, setValue],
  );

  // O que dizer quando a lista da conexão não veio inteira.
  let listNote: string | null = null;
  if (!noCodeConnection && failed) {
    listNote = 'Não foi possível ler a lista da conexão agora. Digite o caminho do repositório.';
  } else if (!noCodeConnection && loaded && !complete) {
    listNote = 'Há mais repositórios do que os listados. Se não achar o seu, digite o caminho.';
  }

  return {
    close,
    register,
    errors,
    save,
    conflict,
    submit,
    focusName,
    noCodeConnection,
    canChoose: repositories.length > 0 && !noCodeConnection,
    repositoryOptions,
    chooseRepository,
    listNote,
    pathHint: noCodeConnection
      ? 'Escolha a conexão de código do projeto em Configurações > Projeto para informar o repositório.'
      : 'Na conexão de código do projeto, como a plataforma o chama. Por exemplo, acme/atlas-ui.',
    texts: service ? SERVICE_EDIT_TEXTS : SERVICE_CREATE_TEXTS,
  };
};
