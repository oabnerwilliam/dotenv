import { ENV_TYPE_LABEL, ENVIRONMENT_LIMIT, envTypeSchema, type EnvType } from '@env/shared';
import { useState, type RefObject } from 'react';
import { EnvName } from '../../components/env/EnvName';
import { Banner } from '../../components/ui/Banner';
import { Button } from '../../components/ui/Button';
import { Modal } from '../../components/ui/Modal';
import { ModalFailure } from '../../components/ui/ModalFailure';
import { ModalFooter } from '../../components/ui/ModalFooter';
import { RetryButton } from '../../components/ui/RetryButton';
import { Select } from '../../components/ui/Select';
import { Skeleton } from '../../components/ui/Skeleton';
import { useModalClose } from '../../components/ui/useModalClose';
import { displayError } from '../../lib/mutations';
import { useEnvironments } from './useEnvironments';
import { CheckRow, LIST_CLASS, SelectionSummary } from './ImportParts';
import { useEnvironmentSuggestions, useImportEnvironments } from './useImport';

type Props = {
  /** O título do painel: recebe o foco se o botão que abriu o modal sumir. */
  sectionHeading: RefObject<HTMLHeadingElement | null>;
  onClose: () => void;
};

const TYPE_OPTIONS = envTypeSchema.options.map((value) => ({
  value,
  label: ENV_TYPE_LABEL[value],
}));

/**
 * Os ambientes que a plataforma tem nos repositórios dos serviços viram ambientes, com o tipo
 * escolhido em cada linha. Nada vem marcado: só é criado o que a pessoa confirma.
 */
export function ImportEnvironmentsModal({ sectionHeading, onClose }: Props) {
  const close = useModalClose(onClose);
  const suggestions = useEnvironmentSuggestions();
  const existing = useEnvironments().data ?? [];
  const importer = useImportEnvironments(() => close.succeed(false));
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [types, setTypes] = useState<Record<string, EnvType>>({});

  const { data } = suggestions;
  const fresh = data?.environments.filter((environment) => !environment.imported) ?? [];
  const vacancies = Math.max(0, ENVIRONMENT_LIMIT - existing.length);
  const over = selected.size > vacancies;
  const sending = importer.isPending || importer.isSuccess;
  const blocked = selected.size === 0 || over;

  function toggle(name: string, on: boolean) {
    setSelected((current) => {
      const next = new Set(current);
      if (on) next.add(name);
      else next.delete(name);
      return next;
    });
  }

  function submit() {
    if (blocked || sending) return;
    importer.mutate(
      fresh
        .filter(({ name }) => selected.has(name))
        .map(({ name }) => ({ name, type: types[name] ?? 'internal' })),
    );
  }

  const label = selected.size === 1 ? 'Importar 1 ambiente' : `Importar ${selected.size} ambientes`;

  return (
    <Modal
      open
      onOpenChange={close.dismiss}
      title="Importar ambientes da plataforma"
      focusOnClose={(opener) => (opener?.isConnected ? opener : sectionHeading.current)}
      footer={
        <ModalFooter
          onCancel={close.dismiss}
          cancelLabel={data && fresh.length > 0 ? 'Cancelar' : 'Fechar'}
          status={sending ? 'Importando os ambientes…' : null}
        >
          {data && fresh.length > 0 && (
            <Button
              variant="accent"
              prompt
              disabled={sending}
              aria-disabled={blocked ? true : undefined}
              onClick={submit}
              className="flex-auto"
            >
              {selected.size === 0 ? 'Importar ambientes' : label}
            </Button>
          )}
        </ModalFooter>
      }
    >
      <div className="flex flex-col gap-3.5">
        <p className="text-[13.5px] text-fg-muted">
          Estes são os ambientes que a plataforma tem nos repositórios dos serviços do projeto.
          Marque os que quer cadastrar e escolha o tipo de cada um.
        </p>
        {suggestions.isPending && (
          <div role="status" aria-busy="true" className="flex flex-col gap-3">
            <span className="sr-only">Carregando os ambientes</span>
            <Skeleton className="h-4 w-3/5" />
            <Skeleton className="h-4 w-2/5" />
            <Skeleton className="h-4 w-3/4" />
          </div>
        )}
        {suggestions.isError && (
          <Banner
            status="bloqueado"
            title="Não foi possível ler os ambientes"
            actions={
              <RetryButton
                retrying={suggestions.isFetching}
                onRetry={() => void suggestions.refetch()}
              />
            }
          >
            {displayError(suggestions.error).message}
          </Banner>
        )}
        {data && data.failed.length > 0 && (
          <Banner status="bloqueado" title="Não foi possível ler todos os serviços">
            Sem resposta da plataforma para: {data.failed.join(', ')}. A lista vale só para os
            outros.
          </Banner>
        )}
        {data && data.ignored > 0 && (
          <p role="note" className="text-[13px] text-fg-muted">
            {data.ignored === 1
              ? '1 nome da plataforma não serve como nome de ambiente e foi deixado de fora.'
              : `${data.ignored} nomes da plataforma não servem como nome de ambiente e foram deixados de fora.`}
          </p>
        )}
        {data && data.environments.length === 0 && (
          <p className="py-4 text-center text-sm text-fg-muted">
            A plataforma não tem ambientes nos repositórios dos serviços.
          </p>
        )}
        {data && data.environments.length > 0 && fresh.length === 0 && (
          <p className="text-sm text-fg-muted">
            Todos os ambientes da plataforma já estão cadastrados.
          </p>
        )}
        {data && fresh.length > 0 && (
          <SelectionSummary
            selected={selected.size}
            total={fresh.length}
            vacancies={vacancies}
            noun="ambientes"
          />
        )}
        {data && data.environments.length > 0 && (
          <ul aria-label="Ambientes da plataforma" className={LIST_CLASS}>
            {data.environments.map((environment) => (
              <CheckRow
                key={environment.name}
                done={environment.imported}
                checked={selected.has(environment.name)}
                onChange={(on) => toggle(environment.name, on)}
                aside={
                  !environment.imported && (
                    <div className="w-full sm:w-36">
                      <Select
                        hideLabel
                        label={`Tipo de ${environment.name}`}
                        value={types[environment.name] ?? 'internal'}
                        options={TYPE_OPTIONS}
                        onValueChange={(value) =>
                          setTypes((current) => ({
                            ...current,
                            [environment.name]: value as EnvType,
                          }))
                        }
                      />
                    </div>
                  )
                }
              >
                <span className="block text-sm">
                  <EnvName name={environment.name} size="inline" />
                </span>
                <span className="block text-[12.5px] text-fg-muted">
                  {environment.imported ? 'Já cadastrado · ' : 'Em: '}
                  <span className="font-mono">{environment.services.join(', ')}</span>
                </span>
              </CheckRow>
            ))}
          </ul>
        )}
        {importer.error && (
          <ModalFailure title="Não foi possível importar os ambientes">
            {displayError(importer.error).message}
          </ModalFailure>
        )}
      </div>
    </Modal>
  );
}
