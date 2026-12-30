import type {
  editEnvironmentSchema,
  EnvironmentServiceView,
  EnvironmentView,
  EnvStatus,
  Origin,
} from '@env/shared';
import type { LucideIcon } from 'lucide-react';
import type { ComponentProps, ReactNode, RefObject } from 'react';
import type { z } from 'zod';
import type { EnvAction } from '../../actions/utils/types';

/** O corpo do envio de um ambiente (`PATCH …/details`). */
export type EditValues = z.input<typeof editEnvironmentSchema>;

export type TicketValue = EditValues['ticket'];

export type FieldId =
  | { kind: 'ticket' | 'ticketStatus' | 'dev' | 'qa' | 'usage' }
  | { kind: 'branch' | 'deployedAt'; serviceId: string };

export type FieldChange = { field: FieldId; seen: unknown; next: unknown };

export type SaveOutcome =
  | { status: 'saved' }
  /** Outra pessoa mudou o mesmo campo: nada foi gravado. */
  | { status: 'taken'; current: unknown }
  | { status: 'failed'; message: string };

/** `seen`: o valor que a pessoa viu quando o editor abriu. */
export type SaveField = (field: FieldId, seen: unknown, next: unknown) => Promise<SaveOutcome>;

export type ReloadEnvironment = () => Promise<EnvironmentView | undefined>;

/** O que o envio de um campo faz fora dele: o pedido, o cache e a releitura do board. */
export type SaveDeps = {
  send: (body: z.infer<typeof editEnvironmentSchema>) => Promise<EnvironmentView>;
  store: (saved: EnvironmentView) => void;
  reload: ReloadEnvironment;
};

/** `saved`: gravou agora. `blocked`: falhou ou está em disputa, e o editor continua aberto. */
export type FlushResult = 'clean' | 'saved' | 'blocked';

export type FieldHandle = {
  isOpen: () => boolean;
  /** Salva o que está alterado no campo, se houver. */
  flush: () => Promise<FlushResult>;
  /** Leva o foco ao controle do editor. */
  focus: () => void;
};

export type InlineEdits = {
  save: SaveField;
  register: (handle: FieldHandle) => () => void;
  /** Há algum campo com o editor aberto. */
  hasOpen: () => boolean;
  /**
   * Salva os campos abertos e devolve o ambiente sobre o qual agir: o gravado agora, ou o que a
   * pessoa via. `null`: algum campo não salvou, e a ação não deve ser feita.
   */
  settle: (seen: EnvironmentView) => Promise<EnvironmentView | null>;
};

export type InlineEditsProviderProps = { value: InlineEdits; children: ReactNode };

export type Problem = { status: 'taken'; current: unknown } | { status: 'failed'; message: string };

export type FieldStatus = { status: 'idle' } | { status: 'sending' } | Problem;

export type FieldDraft<T> = { draft: T; seen: T };

/** O estado do campo lido na hora, sem esperar o desenho. */
export type LiveField<T> = { edit: FieldDraft<T> | null; status: FieldStatus };

export type EditorProps<T> = {
  draft: T;
  /** O valor gravado quando o editor abriu. */
  seen: T;
  setDraft: (draft: T) => void;
  /** Salva este valor já (a escolha numa lista). */
  pick: (chosen: T) => void;
  sending: boolean;
  invalid: boolean;
  /** O id do erro ou do aviso de disputa, para o controle descrever. */
  describedBy: string | undefined;
};

export type FieldEditorProps<T> = EditorProps<T> & {
  render: (props: EditorProps<T>) => ReactNode;
};

export type InlineFieldProps<T> = {
  field: FieldId;
  /** Como o campo se chama: o botão é "Editar :label: :valor". */
  label: string;
  /** O valor gravado, como `readField` o lê. */
  value: T;
  /** O valor na tela, quando fechado; sem valor, `null`. */
  display: ReactNode;
  /** O que o botão diz sem valor: "Adicionar Dev". */
  emptyLabel: string;
  /** Completa o nome do botão vazio, só para o leitor de tela: "de batch". */
  emptyContext?: string;
  /** O valor de outra pessoa, por extenso, no aviso de disputa. */
  describe: (current: T) => string;
  editor: (props: EditorProps<T>) => ReactNode;
  /** Numa célula de tabela: o valor não aumenta a altura da linha. */
  compact?: boolean;
  /** O editor abriu ou fechou: quem usa pode dar mais espaço a ele. */
  onEditingChange?: (editing: boolean) => void;
};

export type InlineFieldValueProps = Pick<
  InlineFieldProps<unknown>,
  'label' | 'display' | 'emptyLabel' | 'emptyContext' | 'compact'
> & {
  ref: RefObject<HTMLButtonElement | null>;
  onClick: () => void;
};

export type InlineFieldFailureProps = {
  id: string;
  message: string;
  onRetry: () => void;
  onDiscard: () => void;
};

export type InlineFieldTakenProps = {
  id: string;
  /** O valor da outra pessoa, por extenso; vazio quando ela apagou. */
  value: string;
  onSaveMine: () => void;
  onKeep: () => void;
};

export type CopyLinkButtonProps = { path: string };

/** As seções do modal que agem sobre o ambiente. */
export type EnvironmentSectionProps = {
  environment: EnvironmentView;
  /** O ambiente mudou enquanto a pessoa decidia (409 `STATE_CHANGED`). */
  onChanged: () => void;
};

export type EnvSectionProps = {
  title: string;
  /** À direita do título. */
  summary?: ReactNode;
  children: ReactNode;
};

export type NoteProps = { icon: LucideIcon; title: string; children: ReactNode };

export type OriginTagProps = { origin: Origin };

export type StatusBadgeProps = Omit<ComponentProps<'button'>, 'children'> & {
  status: EnvStatus;
  /** Vira um botão, que abre a troca do uso (`UsageMenu`). Sem isto, só mostra. */
  interactive?: boolean;
};

export type DetailsRowProps = {
  label: string;
  /** Sem valor, o dado não foi informado e não tem origem. */
  value: ReactNode;
  /** As datas que o próprio app registra não têm origem. */
  origin?: Origin;
  /** Um segundo `dd`, abaixo do valor. */
  children?: ReactNode;
};

export type PersonValueProps = { name: string; avatarUrl?: string | null; status: EnvStatus };

export type LinkedRowProps = {
  label: string;
  /** Sem `origin`, não há dado. */
  origin: Origin | null;
  note?: string;
  children: ReactNode;
};

/** Os componentes que só precisam do ambiente. */
export type OnlyEnvironmentProps = { environment: EnvironmentView };

export type ServiceRowProps = EnvironmentSectionProps & {
  service: EnvironmentServiceView;
  now: Date;
  /** A validação está ligada: a linha tem a coluna de consistência. */
  checked: boolean;
  diverges: boolean;
};

export type ServiceEditing = 'branch' | 'deployedAt' | null;

export type EnvActionsProps = {
  environment: EnvironmentView;
  mayRelease: boolean;
  mayUse: boolean;
  onActionChange: (action: EnvAction) => void;
  /** O ambiente mudou enquanto a pessoa decidia. */
  onChanged: () => void;
  /** Para onde o foco vai se o botão focado sumir. */
  fallbackFocus: RefObject<HTMLButtonElement | null>;
};

export type ActionGateProps = {
  action: EnvAction | null;
  status: EnvStatus;
  mayRelease: boolean;
  /** `/me` já carregou. */
  knowsMember: boolean;
  onChanged: () => void;
};

export type EnvModalProps = {
  environment: EnvironmentView;
  /** Tomou o lugar do modal de outro ambiente: aparece sem repetir a entrada. */
  swapped?: boolean;
  /** A faixa de falha ao atualizar: a do board fica atrás do scrim. */
  stale?: ReactNode;
  /** X, Esc ou clique no scrim. Chamado uma vez até o endereço mudar. */
  onClose: () => void;
  focusOnClose: () => HTMLElement | null;
  /** O modal aberto por cima deste (`?acao=reservar`, `liberar` ou `bloquear`). */
  action: EnvAction | null;
  onActionChange: (action: EnvAction | null) => void;
  /** O ambiente mudou enquanto a pessoa decidia (409 `STATE_CHANGED`). */
  onChanged: () => void;
  /** Busca o board de novo e devolve este ambiente como o servidor o tem agora. */
  onReload: ReloadEnvironment;
};
