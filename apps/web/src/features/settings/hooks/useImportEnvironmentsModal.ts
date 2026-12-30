import { ENVIRONMENT_LIMIT, type EnvType } from '@env/shared';
import { useCallback, useMemo, useState } from 'react';
import { useModalClose } from '../../../components/ui/useModalClose';
import { displayError } from '../../../lib/mutations';
import type { ImportModalProps } from '../utils/types';
import { useEnvironments } from './useEnvironments';
import { useEnvironmentSuggestions } from './useEnvironmentSuggestions';
import { useImportEnvironments } from './useImportEnvironments';

export const useImportEnvironmentsModal = ({ sectionHeading, onClose }: ImportModalProps) => {
  const close = useModalClose(onClose);
  const suggestions = useEnvironmentSuggestions();
  const existing = useEnvironments().data;
  const importer = useImportEnvironments(() => close.succeed(false));
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [types, setTypes] = useState<Record<string, EnvType>>({});

  const { data, refetch } = suggestions;
  const fresh = useMemo(
    () => data?.environments.filter((environment) => !environment.imported) ?? [],
    [data],
  );
  const vacancies = Math.max(0, ENVIRONMENT_LIMIT - (existing?.length ?? 0));
  const over = selected.size > vacancies;
  const sending = importer.isPending || importer.isSuccess;
  const blocked = selected.size === 0 || over;

  const toggle = useCallback((name: string, on: boolean) => {
    setSelected((current) => {
      const next = new Set(current);
      if (on) next.add(name);
      else next.delete(name);
      return next;
    });
  }, []);

  const setType = useCallback((name: string, type: string) => {
    setTypes((current) => ({ ...current, [name]: type as EnvType }));
  }, []);

  const { mutate } = importer;
  const submit = useCallback(() => {
    if (blocked || sending) return;
    mutate(
      fresh
        .filter(({ name }) => selected.has(name))
        .map(({ name }) => ({ name, type: types[name] ?? 'internal' })),
    );
  }, [blocked, sending, mutate, fresh, selected, types]);

  const retry = useCallback(() => void refetch(), [refetch]);
  const focusOnClose = useCallback(
    (opener: HTMLElement | null) => (opener?.isConnected ? opener : sectionHeading.current),
    [sectionHeading],
  );

  const count = selected.size === 1 ? '1 ambiente' : `${selected.size} ambientes`;

  return {
    close,
    suggestions,
    data,
    fresh,
    vacancies,
    selected,
    types,
    sending,
    blocked,
    actionLabel: selected.size === 0 ? 'Importar ambientes' : `Importar ${count}`,
    cancelLabel: data && fresh.length > 0 ? 'Cancelar' : 'Fechar',
    loadFailure: suggestions.isError ? displayError(suggestions.error).message : null,
    importFailure: importer.error ? displayError(importer.error).message : null,
    toggle,
    setType,
    submit,
    retry,
    focusOnClose,
  };
};
