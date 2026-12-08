import { SERVICE_LIMIT } from '@env/shared';
import { useState, type RefObject } from 'react';
import { Banner } from '../../components/ui/Banner';
import { Button } from '../../components/ui/Button';
import { Modal } from '../../components/ui/Modal';
import { ModalFailure } from '../../components/ui/ModalFailure';
import { ModalFooter } from '../../components/ui/ModalFooter';
import { RetryButton } from '../../components/ui/RetryButton';
import { Skeleton } from '../../components/ui/Skeleton';
import { useModalClose } from '../../components/ui/useModalClose';
import { displayError } from '../../lib/mutations';
import { CheckRow, LIST_CLASS, SelectionSummary } from './ImportParts';
import { useImportServices } from './useImport';
import { useRepositories } from './useRepositories';
import { useServices } from './useServices';

type Props = {
  /** O título do painel: recebe o foco se o botão que abriu o modal sumir. */
  sectionHeading: RefObject<HTMLHeadingElement | null>;
  onClose: () => void;
};

/**
 * Os repositórios da conexão de código viram serviços. Nada vem marcado: só é criado o que a
 * pessoa confirma. Quem usa monta o modal só enquanto ele está aberto.
 */
export function ImportServicesModal({ sectionHeading, onClose }: Props) {
  const close = useModalClose(onClose);
  const repos = useRepositories();
  const services = useServices().data ?? [];
  const importer = useImportServices(() => close.succeed(false));
  const [selected, setSelected] = useState<Set<string>>(new Set());

  // A plataforma não diferencia maiúsculas nos caminhos: compara sem elas, sem mudar o que se vê.
  const known = new Set(services.map((s) => s.repositoryExternalId?.toLowerCase()));
  const isDone = (externalId: string) => known.has(externalId.toLowerCase());
  const fresh = repos.repositories.filter((r) => !isDone(r.externalId));
  const vacancies = Math.max(0, SERVICE_LIMIT - services.length);
  const over = selected.size > vacancies;
  const sending = importer.isPending || importer.isSuccess;
  const blocked = selected.size === 0 || over;

  function toggle(externalId: string, on: boolean) {
    setSelected((current) => {
      const next = new Set(current);
      if (on) next.add(externalId);
      else next.delete(externalId);
      return next;
    });
  }

  function submit() {
    if (blocked || sending) return;
    // Na ordem da lista, que é a ordem em que os serviços entram.
    importer.mutate(fresh.filter((r) => selected.has(r.externalId)).map((r) => r.externalId));
  }

  const loading = !repos.loaded && !repos.failed;
  const label = selected.size === 1 ? 'Importar 1 serviço' : `Importar ${selected.size} serviços`;

  return (
    <Modal
      open
      onOpenChange={close.dismiss}
      title="Importar serviços da plataforma"
      focusOnClose={(opener) => (opener?.isConnected ? opener : sectionHeading.current)}
      footer={
        <ModalFooter
          onCancel={close.dismiss}
          cancelLabel={repos.loaded ? 'Cancelar' : 'Fechar'}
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
              {selected.size === 0 ? 'Importar serviços' : label}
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
            {repos.error ? displayError(repos.error).message : 'Tente de novo.'}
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
              {repos.repositories.map((repository) => {
                const done = isDone(repository.externalId);
                return (
                  <CheckRow
                    key={repository.externalId}
                    done={done}
                    checked={selected.has(repository.externalId)}
                    onChange={(on) => toggle(repository.externalId, on)}
                  >
                    <span className="block font-mono text-sm">{repository.externalId}</span>
                    <span className="block text-[12.5px] text-fg-muted">
                      {done ? (
                        'Já é um serviço do projeto'
                      ) : (
                        <>
                          Branch base <span className="font-mono">{repository.defaultBranch}</span>
                        </>
                      )}
                    </span>
                  </CheckRow>
                );
              })}
            </ul>
          </>
        )}
        {importer.error && (
          <ModalFailure title="Não foi possível importar os serviços">
            {displayError(importer.error).message}
          </ModalFailure>
        )}
      </div>
    </Modal>
  );
}
