import type { OwnJoinRequest, ReceivedInvite, TeamSearchResult } from '@env/shared';
import type { RefObject } from 'react';

export type PendingRequestProps = { request: OwnJoinRequest };

export type ReceivedInvitesProps = {
  email: string;
  /** A busca está na tela (sem pedido pendente): o texto do vazio pode apontar para ela. */
  canSearch: boolean;
  headingRef: RefObject<HTMLHeadingElement | null>;
};

export type ReceivedInviteItemProps = { invite: ReceivedInvite };

export type RequestBadgeProps = { count: number; className?: string };

export type TeamResultItemProps = {
  team: TeamSearchResult;
  /** O pedido em andamento é o desta equipe. */
  pending: boolean;
  /** Há um pedido em andamento, de qualquer equipe. */
  locked: boolean;
  onRequest: () => void;
};
