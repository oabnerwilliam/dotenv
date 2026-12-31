import type { ConnectionKind, ConnectionView } from '@env/shared';
import type { RefObject } from 'react';

/** O que está digitado, antes de o schema aparar os textos e trocar o vazio por `null`. */
export type ConnectionValues = {
  kind: ConnectionKind;
  provider: string;
  name: string;
  baseUrl: string;
  token: string;
};

/** O modal aberto, com a conexão como estava no momento do clique. */
export type ConnectionsOpen =
  { kind: 'create' } | { kind: 'edit' | 'remove'; connection: ConnectionView };

export type ConnectionModalProps = {
  /** A conexão como estava na abertura; sem ela, o modal cria uma. */
  connection?: ConnectionView;
  sectionHeading: RefObject<HTMLHeadingElement | null>;
  onClose: () => void;
};

export type RemoveConnectionModalProps = {
  /** A conexão como estava na abertura. */
  connection: ConnectionView;
  sectionHeading: RefObject<HTMLHeadingElement | null>;
  onClose: () => void;
};

export type ConnectionRowProps = {
  connection: ConnectionView;
  /** Só para admin: sem isto, a linha é só de leitura. */
  canManage: boolean;
  onEdit: () => void;
  onRemove: () => void;
};

export type ConnectionStateProps = {
  state: ConnectionView['state'];
  className?: string;
};
