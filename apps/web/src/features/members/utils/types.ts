import type { inviteSchema, JoinRequest, Member, PendingInvite, Role } from '@env/shared';
import type { ReactNode, RefObject } from 'react';
import type { z } from 'zod';

/** A confirmação aberta, com o alvo como estava no momento do clique. */
export type Confirmation =
  | { kind: 'cancel'; invite: PendingInvite }
  | { kind: 'remove' | 'role'; member: Member }
  | { kind: 'approve' | 'reject'; request: JoinRequest };

/** O que está digitado, antes de o schema normalizar o e-mail. */
export type InviteValues = z.input<typeof inviteSchema>;

export type MemberActions = {
  onChangeRole: (member: Member) => void;
  onRemove: (member: Member) => void;
};

export type MemberListProps = {
  members: Member[];
  /** O `userId` de quem está olhando, para marcar a própria linha. */
  selfId: string;
  headingRef: RefObject<HTMLHeadingElement | null>;
  /** Só para admin: sem elas, a lista é só de leitura. */
  actions?: MemberActions;
};

export type MemberRowProps = {
  member: Member;
  /** A linha é a de quem está olhando. */
  self: boolean;
  actions?: MemberActions;
};

export type InviteListProps = {
  invites: PendingInvite[];
  headingRef: RefObject<HTMLHeadingElement | null>;
  /** Só para admin. */
  onCancel?: (invite: PendingInvite) => void;
};

export type JoinRequestRowProps = {
  request: JoinRequest;
  onApprove: (request: JoinRequest) => void;
  onReject: (request: JoinRequest) => void;
};

export type JoinRequestListProps = {
  requests: JoinRequest[];
  headingRef: RefObject<HTMLHeadingElement | null>;
  onApprove: (request: JoinRequest) => void;
  onReject: (request: JoinRequest) => void;
};

export type RowProps = {
  avatar?: ReactNode;
  /** Primeira linha da identidade: o nome, ou o e-mail do convite. */
  title: ReactNode;
  /** Segunda linha: o e-mail, ou a data do convite. */
  detail: ReactNode;
  /** Sem papel (o pedido de entrada ainda não tem um), a linha não mostra a etiqueta. */
  role?: Role;
  /** Botões da linha; sem eles, a pessoa só lê. */
  actions?: ReactNode;
};

export type SkeletonPanelProps = {
  titleWidth: string;
  rows: readonly (readonly [string, string])[];
  avatar?: boolean;
};

export type ApproveRequestModalProps = {
  /** O pedido como estava na abertura. */
  request: JoinRequest;
  sectionHeading: RefObject<HTMLHeadingElement | null>;
  onClose: () => void;
};

export type RejectRequestModalProps = {
  /** O pedido como estava na abertura. */
  request: JoinRequest;
  sectionHeading: RefObject<HTMLHeadingElement | null>;
  onClose: () => void;
};

export type CancelInviteModalProps = {
  /** O convite como estava na abertura. */
  invite: PendingInvite;
  sectionHeading: RefObject<HTMLHeadingElement | null>;
  onClose: () => void;
};

export type ChangeRoleModalProps = {
  /** A pessoa como estava na abertura: o papel novo é o contrário do que ela tinha. */
  member: Member;
  /** A própria pessoa está se rebaixando. */
  self: boolean;
  sectionHeading: RefObject<HTMLHeadingElement | null>;
  onClose: () => void;
};

export type RemoveMemberModalProps = {
  /** A pessoa como estava na abertura. */
  member: Member;
  /** A própria pessoa está saindo. */
  self: boolean;
  teamName: string;
  sectionHeading: RefObject<HTMLHeadingElement | null>;
  onClose: () => void;
};
