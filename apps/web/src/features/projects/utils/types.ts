import type { Project } from '@env/shared';
import type { RetryProps } from '../../../components/ui/RetryButton';

export type ProjectCreateModalProps = { onClose: () => void };

export type ProjectRenameModalProps = { project: Project; onClose: () => void };

export type ProjectArchiveModalProps = {
  project: Project;
  /** É o único projeto ativo da equipe. */
  isLast: boolean;
  onClose: () => void;
  /** Recebe os projetos que sobraram. Roda mesmo se o modal já tiver sido fechado. */
  onArchived: (remaining: Project[]) => void;
};

export type ProjectNotFoundProps = {
  slug: string;
  /** O projeto estava aberto e sumiu: outra pessoa o arquivou. */
  vanished: boolean;
};

export type ProjectsErrorProps = RetryProps & {
  /** A página abaixo aparece mesmo assim, com o `h1` dela. */
  pageHasTitle?: boolean;
};
