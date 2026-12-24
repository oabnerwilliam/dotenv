// O que os campos editáveis de um ambiente dividem entre si (história 30): o envio em fila, o
// anúncio para o leitor de tela e o "salve o que está aberto antes de seguir", pedido por quem
// fecha o modal ou por um botão que confere a `version`.
import type { Board, EnvironmentView } from '@env/shared';
import { useQueryClient } from '@tanstack/react-query';
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { useSession } from '../../../lib/auth';
import { queryKeys } from '../../../lib/queryKeys';
import { useProject } from '../../projects/ProjectScope';
import { InlineEditsContext, type FieldHandle, type InlineEdits } from './inlineEditsContext';
import { useFieldSave, type SaveField } from './useFieldSave';

/**
 * `present`: `false` quando o modal está saindo (o endereço já mudou). Aí ninguém deve mais
 * agir sobre o ambiente.
 */
export function useInlineEditsController(
  environment: EnvironmentView,
  onReload: () => Promise<EnvironmentView | undefined>,
  present: boolean,
) {
  const { userId } = useSession();
  const { slug } = useProject();
  const queryClient = useQueryClient();
  const send = useFieldSave(environment, onReload);
  const fields = useRef(new Set<FieldHandle>());
  const [announcement, setAnnouncement] = useState<string | null>(null);
  const sending = useRef(0);
  const alive = useRef(present);
  useEffect(() => {
    alive.current = present;
    return () => {
      alive.current = false;
    };
  }, [present]);

  const save = useCallback<SaveField>(
    async (field, seen, next) => {
      sending.current += 1;
      setAnnouncement('Salvando o ambiente…');
      const outcome = await send(field, seen, next);
      sending.current -= 1;
      if (!sending.current) {
        setAnnouncement(outcome.status === 'saved' ? 'Ambiente salvo.' : null);
      }
      return outcome;
    },
    [send],
  );

  const register = useCallback((handle: FieldHandle) => {
    fields.current.add(handle);
    return () => void fields.current.delete(handle);
  }, []);

  const hasOpen = useCallback(() => [...fields.current].some((handle) => handle.isOpen()), []);

  const settle = useCallback(
    async (seen: EnvironmentView) => {
      const open = [...fields.current];
      const results = await Promise.all(open.map((handle) => handle.flush()));
      if (!alive.current) return null;
      const blocked = results.indexOf('blocked');
      if (blocked >= 0) {
        // O erro está no campo: levar o foco a ele também o traz para a tela.
        open[blocked]!.focus();
        return null;
      }
      // Sem nada gravado vale o que a pessoa via: a API recusa se outro mudou o ambiente.
      if (!results.includes('saved')) return seen;
      const board = queryClient.getQueryData<Board>(queryKeys.board(userId, slug));
      return board?.environments.find((item) => item.id === seen.id) ?? seen;
    },
    [queryClient, userId, slug],
  );

  const value = useMemo<InlineEdits>(
    () => ({ save, register, hasOpen, settle }),
    [save, register, hasOpen, settle],
  );
  return { value, announcement };
}

export function InlineEditsProvider({
  value,
  children,
}: {
  value: InlineEdits;
  children: ReactNode;
}) {
  return <InlineEditsContext.Provider value={value}>{children}</InlineEditsContext.Provider>;
}
