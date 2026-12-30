import { Banner } from '../../../components/ui/Banner';
import { Button } from '../../../components/ui/Button';
import { Modal } from '../../../components/ui/Modal';
import { ModalFailure } from '../../../components/ui/ModalFailure';
import { ModalFooter } from '../../../components/ui/ModalFooter';
import { RetryButton } from '../../../components/ui/RetryButton';
import { Skeleton } from '../../../components/ui/Skeleton';
import { useImportServicesModal } from '../hooks/useImportServicesModal';
import { LIST_CLASS } from '../utils/constants';
import type { ImportModalProps } from '../utils/types';
import { CheckRow } from './CheckRow';
import { SelectionSummary } from './SelectionSummary';

/**
 * Os repositórios da conexão de código viram serviços. Nada vem marcado: só é criado o que a
 * pessoa confirma. Quem usa monta o modal só enquanto ele está aberto.
 */
export const ImportServicesModal = ({ sectionHeading, onClose }: ImportModalProps) => {
  const {
    close,
    repos,
    rows,
    fresh,
    loading,
    vacancies,
    selected,
    sending,
    cancelLabel,
    blocked,
    actionLabel,
    loadFailure,
    importFailure,
    toggle,
    submit,
    focusOnClose,
  } = useImportServicesModal({ sectionHeading, onClose });

  return (
    <Modal
      open
      onOpenChange={close.dismiss}
      title="Importar serviços da plataforma"
      focusOnClose={focusOnClose}
      footer={
        <ModalFooter
          onCancel={close.dismiss}
          cancelLabel={cancelLabel}
          status={sending ? 'Importando os serviços…' : null}
        >
          {repos.loaded && fresh.length > 0 && (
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
          Marque os repositórios da conexão de código que viram serviços. O nome e a branch base vêm
          da plataforma; dá para editar depois.
        </p>
        {loading && (
          <div role="status" aria-busy="true" className="flex flex-col gap-3">
            <span className="sr-only">Carregando os repositórios</span>
            <Skeleton className="h-4 w-3/5" />
            <Skeleton className="h-4 w-2/5" />
            <Skeleton className="h-4 w-3/4" />
          </div>
        )}
        {repos.failed && (
          <Banner
            status="bloqueado"
            title="Não foi possível ler os repositórios"
            actions={<RetryButton retrying={repos.fetching} onRetry={repos.refetch} />}
          >
            {loadFailure}
          </Banner>
        )}
        {repos.loaded && repos.repositories.length === 0 && (
          <p className="py-4 text-center text-sm text-fg-muted">
            A conexão não lista nenhum repositório.
          </p>
        )}
        {repos.loaded && repos.repositories.length > 0 && (
          <>
            {!repos.complete && (
              <p role="note" className="text-[13px] text-fg-muted">
                Há mais repositórios do que os listados. Se não achar o seu, cadastre-o à mão.
              </p>
            )}
            {fresh.length === 0 && (
              <p className="text-sm text-fg-muted">Todos os repositórios já são serviços.</p>
            )}
            {fresh.length > 0 && (
              <SelectionSummary
                selected={selected.size}
                total={fresh.length}
                vacancies={vacancies}
                noun="serviços"
              />
            )}
            <ul aria-label="Repositórios" className={LIST_CLASS}>
              {rows.map(({ externalId, defaultBranch, done }) => (
                <CheckRow
                  key={externalId}
                  done={done}
                  checked={selected.has(externalId)}
                  onChange={(on) => toggle(externalId, on)}
                >
                  <span className="block font-mono text-sm">{externalId}</span>
                  <span className="block text-[12.5px] text-fg-muted">
                    {done ? (
                      'Já é um serviço do projeto'
                    ) : (
                      <>
                        Branch base <span className="font-mono">{defaultBranch}</span>
                      </>
                    )}
                  </span>
                </CheckRow>
              ))}
            </ul>
          </>
        )}
        {importFailure && (
          <ModalFailure title="Não foi possível importar os serviços">{importFailure}</ModalFailure>
        )}
      </div>
    </Modal>
  );
};
