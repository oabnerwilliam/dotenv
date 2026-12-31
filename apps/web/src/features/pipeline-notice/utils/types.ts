import type {
  BoardRefresh,
  DeployObservation,
  DeployReading,
  IngestRepository,
  IngestTokenCreated,
  PipelineIdentity,
  PipelineNoticeView,
  PipelineSnippet,
  TicketReading,
} from '@env/shared';
import type { RefObject } from 'react';

export type NoticeListProps = {
  /** O título do card, que nomeia a lista. */
  headingId: string;
  /** Recebe o foco quando a faixa de falha some com ele no "Tentar de novo". */
  headingRef: RefObject<HTMLHeadingElement | null>;
};

export type ObservationRowProps = { item: DeployObservation };

export type NoticeBodyProps = {
  view: PipelineNoticeView;
  /** O título da página. */
  heading: RefObject<HTMLHeadingElement | null>;
};

export type TokenStateProps = { token: PipelineNoticeView['token'] };

export type NewTokenProps = {
  created: IngestTokenCreated;
  boxRef: RefObject<HTMLDivElement | null>;
};

export type RepositoriesSectionProps = {
  identity: PipelineIdentity;
  /** Só o admin autoriza e remove. */
  canEdit: boolean;
  /** O papel ainda não carregou: não se afirma nada sobre ele. */
  roleKnown: boolean;
  headingId: string;
  headingRef: RefObject<HTMLHeadingElement | null>;
};

export type AddRepositoryFormProps = { identity: PipelineIdentity };

export type ConnectionPickerProps = {
  /** A plataforma escolhida no formulário. */
  provider: string;
  authorized: IngestRepository[];
  onPick: (name: string) => void;
};

export type ConnectionShortcutProps = ConnectionPickerProps & { connectionId: string };

export type CopyButtonProps = {
  text: string;
  label: string;
  /** Marca o botão que fica logo abaixo de outro botão, na mesma linha. */
  className?: string;
};

export type CopyResult = 'copied' | 'failed';

export type SnippetsProps = { snippets: PipelineSnippet[] };

export type RegenerateModalProps = {
  onGenerated: (created: IngestTokenCreated) => void;
  /** Para onde o foco vai ao fechar: o token novo, ou o título do painel se ele não existir. */
  sectionHeading: RefObject<HTMLElement | null>;
  onClose: () => void;
};

export type RemoveRepositoryModalProps = {
  /** O repositório como estava na abertura. */
  repository: IngestRepository;
  /** O título da seção: recebe o foco quando o botão de origem some com o item. */
  sectionHeading: RefObject<HTMLElement | null>;
  onClose: () => void;
};

export type ReadingTabProps = { heading: RefObject<HTMLHeadingElement | null> };

export type CodeReadingBodyProps = { reading: DeployReading };

export type TicketReadingBodyProps = { reading: TicketReading };

export type RefreshMutation = {
  isPending: boolean;
  isError: boolean;
  error: Error | null;
  mutate: (variables: undefined, options: { onSuccess: () => void; onSettled: () => void }) => void;
};

export type RefreshReadingProps = {
  refresh: RefreshMutation;
  /** O que a última atualização liberou e não conferiu (só a aba Código). */
  summary?: BoardRefresh;
};
