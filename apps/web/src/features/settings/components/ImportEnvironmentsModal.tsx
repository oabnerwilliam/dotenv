import { EnvName } from '../../../components/env/EnvName';
import { Banner } from '../../../components/ui/Banner';
import { Button } from '../../../components/ui/Button';
import { Modal } from '../../../components/ui/Modal';
import { ModalFailure } from '../../../components/ui/ModalFailure';
import { ModalFooter } from '../../../components/ui/ModalFooter';
import { RetryButton } from '../../../components/ui/RetryButton';
import { Select } from '../../../components/ui/Select';
import { Skeleton } from '../../../components/ui/Skeleton';
import { useImportEnvironmentsModal } from '../hooks/useImportEnvironmentsModal';
import { ENV_TYPE_OPTIONS, LIST_CLASS } from '../utils/constants';
import { ignoredNamesNote } from '../utils/functions';
import type { ImportModalProps } from '../utils/types';
import { CheckRow } from './CheckRow';
import { SelectionSummary } from './SelectionSummary';

/**
 * Os ambientes que a plataforma tem nos repositórios dos serviços viram ambientes, com o tipo
 * escolhido em cada linha. Nada vem marcado: só é criado o que a pessoa confirma.
 */
export const ImportEnvironmentsModal = ({ sectionHeading, onClose }: ImportModalProps) => {
  const {
    close,
    suggestions,
    data,
    fresh,
    vacancies,
    selected,
    types,
    sending,
    blocked,
    actionLabel,
    cancelLabel,
    loadFailure,
    importFailure,
    toggle,
    setType,
    submit,
    retry,
    focusOnClose,
  } = useImportEnvironmentsModal({ sectionHeading, onClose });

  return (
    <Modal
      open
      onOpenChange={close.dismiss}
      title="Importar ambientes da plataforma"
      focusOnClose={focusOnClose}
      footer={
        <ModalFooter
          onCancel={close.dismiss}
          cancelLabel={cancelLabel}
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
              {actionLabel}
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
            actions={<RetryButton retrying={suggestions.isFetching} onRetry={retry} />}
          >
            {loadFailure}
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
            {ignoredNamesNote(data.ignored)}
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
                        options={ENV_TYPE_OPTIONS}
                        onValueChange={(value) => setType(environment.name, value)}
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
        {importFailure && (
          <ModalFailure title="Não foi possível importar os ambientes">
            {importFailure}
          </ModalFailure>
        )}
      </div>
    </Modal>
  );
};
