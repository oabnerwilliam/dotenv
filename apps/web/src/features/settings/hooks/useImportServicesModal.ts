import { SERVICE_LIMIT } from '@env/shared';
import { useCallback, useMemo, useState } from 'react';
import { useModalClose } from '../../../components/ui/useModalClose';
import { displayError } from '../../../lib/mutations';
import type { ImportModalProps } from '../utils/types';
import { useImportServices } from './useImportServices';
import { useRepositories } from './useRepositories';
import { useServices } from './useServices';

export const useImportServicesModal = ({ sectionHeading, onClose }: ImportModalProps) => {
  const close = useModalClose(onClose);
  const repos = useRepositories();
  const services = useServices().data;
  const importer = useImportServices(() => close.succeed(false));
  const [selected, setSelected] = useState<Set<string>>(new Set());

  // A plataforma não diferencia maiúsculas nos caminhos: compara sem elas, sem mudar o que se vê.
  const rows = useMemo(() => {
    const known = new Set((services ?? []).map((s) => s.repositoryExternalId?.toLowerCase()));
    return repos.repositories.map((repository) => ({
      ...repository,
      done: known.has(repository.externalId.toLowerCase()),
    }));
  }, [services, repos.repositories]);
  const fresh = useMemo(() => rows.filter((row) => !row.done), [rows]);
  const vacancies = Math.max(0, SERVICE_LIMIT - (services?.length ?? 0));
  const over = selected.size > vacancies;
  const sending = importer.isPending || importer.isSuccess;
  const blocked = selected.size === 0 || over;

  const toggle = useCallback((externalId: string, on: boolean) => {
    setSelected((current) => {
      const next = new Set(current);
      if (on) next.add(externalId);
      else next.delete(externalId);
      return next;
    });
  }, []);

  const { mutate } = importer;
  const submit = useCallback(() => {
    if (blocked || sending) return;
    // Na ordem da lista, que é a ordem em que os serviços entram.
    mutate(fresh.filter((r) => selected.has(r.externalId)).map((r) => r.externalId));
  }, [blocked, sending, mutate, fresh, selected]);

  const focusOnClose = useCallback(
    (opener: HTMLElement | null) => (opener?.isConnected ? opener : sectionHeading.current),
    [sectionHeading],
  );

  const count = selected.size === 1 ? '1 serviço' : `${selected.size} serviços`;

  return {
    close,
    repos,
    rows,
    fresh,
    loading: !repos.loaded && !repos.failed,
    vacancies,
    selected,
    sending,
    cancelLabel: repos.loaded ? 'Cancelar' : 'Fechar',
    blocked,
    actionLabel: selected.size === 0 ? 'Importar serviços' : `Importar ${count}`,
    loadFailure: repos.error ? displayError(repos.error).message : 'Tente de novo.',
    importFailure: importer.error ? displayError(importer.error).message : null,
    toggle,
    submit,
    focusOnClose,
  };
};
