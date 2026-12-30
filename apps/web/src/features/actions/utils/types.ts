import type {
  blockSchema,
  EnvironmentServiceView,
  EnvironmentView,
  releaseSchema,
  reserveSchema,
} from '@env/shared';
import type { ReactNode, RefObject } from 'react';
import type { z } from 'zod';

/** A ação que abre um modal por cima do modal do ambiente (`?acao`). */
export type EnvAction = 'reservar' | 'liberar' | 'bloquear';

export type ActionCallbacks = {
  /** A API aceitou. O ambiente já está no cache do board. */
  onDone?: (saved: EnvironmentView) => void;
  /** O ambiente mudou por fora: quem usa fecha o modal e avisa a pessoa. */
  onChanged: () => void;
};

/** O fim do endereço de cada pedido. */
export type ActionPath =
  | 'reservation'
  | 'release'
  | 'use'
  | 'block'
  | 'unblock'
  | 'deploy-notice/dismiss'
  | `services/${string}/restore`
  | 'dev/restore';

/** O pedido só precisa do endereço do ambiente. */
export type ActionTarget = Pick<EnvironmentView, 'slug'>;

/** O que está digitado, antes de o schema aparar os textos e trocar o vazio por `null`. */
export type ReserveValues = z.input<typeof reserveSchema>;

export type ReleaseValues = z.input<typeof releaseSchema>;

/** O que está digitado, antes de o schema aparar o texto e trocar a previsão vazia por `null`. */
export type BlockValues = z.input<typeof blockSchema>;

export type ActionModalProps = {
  environment: EnvironmentView;
  sectionHeading: RefObject<HTMLElement | null>;
  onClose: () => void;
  /** O ambiente mudou enquanto a pessoa decidia. */
  onChanged: () => void;
};

export type UseButtonProps = {
  environment: EnvironmentView;
  /** O ambiente mudou enquanto a pessoa decidia. */
  onChanged: () => void;
  className?: string;
  /** O texto do botão, quando quem o usa faz uma pergunta que ele responde. */
  children?: ReactNode;
};

export type UnblockButtonProps = {
  environment: EnvironmentView;
  /** O bloqueio mudou enquanto a pessoa decidia. */
  onChanged: () => void;
  className?: string;
};

export type RestoreDevButtonProps = {
  environment: EnvironmentView;
  /** O ambiente mudou enquanto a pessoa decidia. */
  onChanged: () => void;
};

export type RestoreButtonProps = RestoreDevButtonProps & {
  service: EnvironmentServiceView;
};

type MutateOptions = { onSettled: () => void; onError: (error: unknown) => void };

/** O que o botão de restaurar precisa do pedido, o do serviço ou o do Dev. */
export type Restore = {
  isPending: boolean;
  mutate: (input: { version: number }, options: MutateOptions) => void;
};

export type RestoreActionProps = {
  environment: EnvironmentView;
  restore: Restore;
  /** O resgate do foco sabe para qual linha voltar. */
  rescueKey: string;
  label: string;
};
