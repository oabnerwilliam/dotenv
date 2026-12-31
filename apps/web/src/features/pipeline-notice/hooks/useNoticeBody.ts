import type { IngestTokenCreated } from '@env/shared';
import { useCallback, useId, useMemo, useRef, useState, type RefObject } from 'react';
import { useMember } from '../../../lib/auth';
import { displayError } from '../../../lib/mutations';
import type { NoticeBodyProps } from '../utils/types';
import { useGenerateToken } from './useGenerateToken';

export const useNoticeBody = ({ heading }: Pick<NoticeBodyProps, 'heading'>) => {
  const member = useMember();
  // Sem a sessão carregada (`member` vazio), não se afirma nada sobre o papel.
  const canGenerate = member?.role === 'admin';
  const repositoriesId = useId();
  const listHeading = useRef<HTMLHeadingElement>(null);
  const repositoriesHeading = useRef<HTMLHeadingElement>(null);
  // O valor do token novo, só enquanto esta tela estiver aberta.
  const [created, setCreated] = useState<IngestTokenCreated | null>(null);
  const [replacing, setReplacing] = useState(false);
  const first = useGenerateToken(setCreated);
  // Uma referência, e não `first.isPending`: vale já no segundo clique de um clique duplo.
  const locked = useRef(false);
  const tokenBox = useRef<HTMLDivElement>(null);
  // Depois de trocar o token o foco vai para o valor novo; se ele não existir, para o título.
  const focusTarget = useMemo<RefObject<HTMLElement | null>>(
    () => ({
      get current() {
        return tokenBox.current ?? heading.current;
      },
    }),
    [heading],
  );

  const { mutate } = first;
  const generateFirst = useCallback(() => {
    if (locked.current) return;
    locked.current = true;
    // Só um erro libera a trava: com o token criado, o botão é trocado por "Gerar de novo".
    mutate(
      { replace: false },
      {
        onError: () => {
          locked.current = false;
        },
      },
    );
  }, [mutate]);

  const openReplace = useCallback(() => setReplacing(true), []);
  const closeReplace = useCallback(() => setReplacing(false), []);

  return {
    canGenerate,
    roleKnown: Boolean(member),
    repositoriesId,
    listHeading,
    repositoriesHeading,
    tokenBox,
    focusTarget,
    created,
    setCreated,
    generating: first.isPending,
    generateFailure: first.isError ? displayError(first.error).message : null,
    generateFirst,
    replacing,
    openReplace,
    closeReplace,
  };
};
