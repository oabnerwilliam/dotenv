import type {
  Environment,
  environmentInputSchema,
  EnvType,
  RepositoryRef,
  Rules,
  RulesResponse,
  RulesStatuses,
  Service,
  serviceInputSchema,
} from '@env/shared';
import type { ComponentProps, FormEvent, ReactNode, RefObject } from 'react';
import type { Control } from 'react-hook-form';
import type { z } from 'zod';
import type { ChipOption } from '../../../components/ui/ChipCheckboxGroup';
import type { useModalClose } from '../../../components/ui/useModalClose';
import type { useConflict } from '../hooks/useConflict';
import type { useRules } from '../hooks/useRules';
import type { useRulesSection } from '../hooks/useRulesSection';
import type { SETTINGS_PAGES } from './constants';

export type SettingsPageSlug = (typeof SETTINGS_PAGES)[number]['slug'];

export type SettingsPanelProps = Pick<ComponentProps<'section'>, 'onFocus' | 'onBlur'> & {
  page: SettingsPageSlug;
  /** Para levar o foco ao título (o `h1`) quando o que estava focado deixa de existir. */
  headingRef?: RefObject<HTMLHeadingElement | null>;
  /** Recebe o `id` do título, para nomear a lista que fica no painel. */
  children: (headingId: string) => ReactNode;
  /** O conteúdo desenha as próprias caixas: o painel da subpágina não desenha a sua. */
  plain?: boolean;
};

export type SettingsLinkProps = { page: SettingsPageSlug };

export type SettingsRedirectProps = { page?: SettingsPageSlug };

export type PanelStatesProps = {
  query: {
    data: unknown;
    isError: boolean;
    isFetching: boolean;
    failedToLoad: boolean;
    refetch: () => unknown;
  };
  /** Completa os textos: "os ambientes". */
  subject: `${'os' | 'as'} ${string}`;
  skeleton: 'rows' | 'rules';
  /** O título do painel: recebe o foco quando a faixa some com ele no botão. */
  heading: RefObject<HTMLHeadingElement | null>;
};

/** Uma configuração do projeto, como a API e o cache a chamam. */
export type Resource = 'services' | 'environments' | 'rules';

export type Repositories = {
  /** A lista chegou. */
  loaded: boolean;
  /** A API respondeu com erro (ou ainda não chegou e já falhou): a tela não afirma nada. */
  failed: boolean;
  repositories: RepositoryRef[];
  /** A plataforma tem mais repositórios do que os listados: ausência na lista não prova nada. */
  complete: boolean;
  /** O erro da API (token recusado, limite...), com a mensagem em português. */
  error: Error | null;
  fetching: boolean;
  refetch: () => void;
};

export type EnvironmentChoice = { name: string; type: EnvType };

/** Um valor da linha, com o rótulo que em colunas fica só para o leitor de tela. */
export type Value = { label: string; content: ReactNode };

/** `contents` e `labelClass` vêm do painel: em colunas, o `dl` entra na grade da linha. */
export type ValuesProps = { items: Value[]; contents: string; labelClass: string };

export type OptionalDataProps = { value: string | null };

export type EmptyListProps = { children: ReactNode };

export type AddButtonProps = {
  label: string;
  /** Por que não dá para incluir agora. O botão continua focável e explica abaixo. */
  blocked?: string;
  onClick: () => void;
};

export type CheckRowProps = {
  checked: boolean;
  /** Já cadastrado: a caixa fica marcada e desativada. */
  done?: boolean;
  onChange: (checked: boolean) => void;
  children: ReactNode;
  /** Controles ao lado da linha (o tipo do ambiente). Ficam fora do `label`. */
  aside?: ReactNode;
};

export type SelectionSummaryProps = {
  selected: number;
  total: number;
  vacancies: number;
  /** Plural, para a nota de limite: "serviços". */
  noun: string;
};

export type UseConflictOptions<T> = {
  /** Busca os dados atuais; `undefined` quando o item não existe mais. Falha se não houver rede. */
  fetchFresh: () => Promise<T | undefined>;
  /** Põe os dados atuais no formulário e os toma como base da próxima gravação. */
  apply: (fresh: T) => void;
};

export type ConflictBannerProps = {
  conflict: ReturnType<typeof useConflict>;
  /** O que mudou, como "Outra pessoa alterou este serviço". */
  changedTitle: string;
  /** O que aconteceu se sumiu, como "Este serviço não existe mais". */
  goneTitle: string;
};

export type Save<T> = {
  mutate: (input: T, options: { onError: (error: Error) => void }) => void;
};

export type FormModalProps = {
  title: ReactNode;
  actionLabel: string;
  /** A cor do botão principal; `orange` é a das ações que travam o ambiente. */
  actionVariant?: 'accent' | 'orange';
  sendingText: string;
  errorTitle: string;
  /** A situação do envio, como a mutação a informa. */
  request: { isPending: boolean; isSuccess: boolean; error: Error | null };
  /** O erro que não é de um campo. */
  failure: string | undefined;
  onSubmit: (event: FormEvent) => void;
  onOpenFocus: () => void;
  close: ReturnType<typeof useModalClose>;
  /** O título do painel: recebe o foco se o botão que abriu o modal sumir. */
  sectionHeading: RefObject<HTMLElement | null>;
  /** A faixa "outra pessoa alterou", acima dos campos. */
  conflict?: ReactNode;
  /** Os campos. */
  children: ReactNode;
};

/** O que está digitado, antes de o schema aparar os textos e trocar o vazio por `null`. */
export type EnvironmentValues = z.input<typeof environmentInputSchema>;

/** O que está digitado, antes de o schema aparar os textos e trocar o vazio por `null`. */
export type ServiceValues = z.input<typeof serviceInputSchema>;

/** O modal aberto na página Ambientes, com o ambiente como estava no momento do clique. */
export type EnvironmentsOpen =
  { kind: 'create' | 'import' } | { kind: 'edit' | 'archive'; environment: Environment };

/** O modal aberto na página Serviços, com o serviço como estava no momento do clique. */
export type ServicesOpen =
  { kind: 'create' | 'import' } | { kind: 'edit' | 'remove'; service: Service };

/** Sobe ou desce uma posição. */
export type Step = -1 | 1;

export type EnvironmentRecordRowProps = {
  environment: Environment;
  onEdit: () => void;
  onArchive: () => void;
};

export type ServiceRecordRowProps = {
  service: Service;
  /** O repositório não está na conexão de código do projeto. */
  missing: boolean;
  position: number;
  first: boolean;
  last: boolean;
  /** Há um pedido de ordem em andamento. */
  sending: boolean;
  onMove: (step: Step) => void;
  onEdit: () => void;
  onRemove: () => void;
};

export type EnvironmentModalProps = {
  /** O ambiente como estava na abertura; sem ele, o modal cria um. */
  environment?: Environment;
  sectionHeading: RefObject<HTMLHeadingElement | null>;
  onClose: () => void;
  /** O ambiente como a API o gravou. Chamado mesmo que o modal tenha sido fechado no envio. */
  onSaved?: (environment: Environment) => void;
};

export type ArchiveEnvironmentModalProps = {
  /** O ambiente como estava na abertura. */
  environment: Environment;
  sectionHeading: RefObject<HTMLHeadingElement | null>;
  onClose: () => void;
};

export type ImportModalProps = {
  /** O título do painel: recebe o foco se o botão que abriu o modal sumir. */
  sectionHeading: RefObject<HTMLHeadingElement | null>;
  onClose: () => void;
};

export type ServiceModalProps = {
  /** O serviço como estava na abertura; sem ele, o modal cria um. */
  service?: Service;
  sectionHeading: RefObject<HTMLHeadingElement | null>;
  onClose: () => void;
};

export type RemoveServiceModalProps = {
  /** O serviço como estava na abertura. */
  service: Service;
  sectionHeading: RefObject<HTMLHeadingElement | null>;
  onClose: () => void;
};

/** O que o painel das Regras dá a cada seção. */
export type RulesSectionOptions = {
  /** O que está salvo no servidor, como a última consulta o trouxe. */
  rules: RulesResponse;
  /** O último salvo por qualquer seção desta tela. */
  savedByMe: RulesResponse | null;
  onSaved: (saved: RulesResponse) => void;
  refetch: ReturnType<typeof useRules>['refetch'];
  /** Alguma seção está enviando: os botões das outras esperam. */
  busy: boolean;
  /** Toma a vez de enviar. Vale já no segundo envio, antes de a tela mudar. */
  takeTurn: () => boolean;
  endTurn: () => void;
  /** A pergunta ao sair é uma só, do painel: cada seção conta se tem algo não salvo. */
  onDirtyChange: (section: string, dirty: boolean) => void;
};

export type RulesSectionState = ReturnType<typeof useRulesSection>;

export type SectionProps = RulesSectionOptions & { canEdit: boolean };

export type RulesSectionProps = {
  title: string;
  section: RulesSectionState;
  /** Só admin grava; quem só lê vê tudo desativado, sem botões. */
  canEdit: boolean;
  /** O texto do botão principal e, quando ele não diz o bastante, o nome para leitor de tela. */
  save: { label: string; name?: string };
  /** O "Descartar" de cada seção tem um nome próprio. */
  discardName: string;
  sendingText: string;
  savedText: string;
  failureTitle: string;
  children: ReactNode;
};

export type RulesSectionsProps = {
  /** O que está salvo no servidor, como a última consulta o trouxe. */
  rules: RulesResponse;
  refetch: ReturnType<typeof useRules>['refetch'];
  /** O título da página: recebe o foco quando quem o tinha some. */
  heading: RefObject<HTMLHeadingElement | null>;
};

export type Automation = 'autoMarkInUse' | 'autoFillTicket' | 'autoFollowAssignee';

export type AutomationOption = { name: Automation; label: string; hint?: string };

export type AutomationSwitchProps = AutomationOption & {
  control: Control<Rules>;
  onChange: () => void;
};

export type StatusChoiceProps = {
  control: Control<Rules>;
  error: string | undefined;
  /** A chave já salva: é a ela que a lista da plataforma se refere. */
  savedKey: string;
  onChange: () => void;
  canEdit: boolean;
};

/** A situação do bloco dos status: o que ele mostra no lugar dos chips. */
export type StatusChoiceView =
  'read_only' | 'need_key' | 'loading' | 'unavailable' | 'no_tracker' | 'list';

export type StatusChoiceReadOnlyProps = { chosen: string[] };

export type StatusChoiceUnavailableProps = {
  control: Control<Rules>;
  chosen: string[];
  error: string | undefined;
  onChange: () => void;
  onRetry: () => void;
};

export type StatusChoiceListProps = {
  control: Control<Rules>;
  options: ChipOption[];
  /** Os escolhidos que a plataforma não tem mais. */
  missing: string[];
  /** A plataforma não listou nenhum status para a chave. */
  empty: boolean;
  error: string | undefined;
  onChange: () => void;
};

export type StatusChoiceViewInput = {
  canEdit: boolean;
  savedKey: string;
  isPending: boolean;
  isError: boolean;
  data: RulesStatuses | undefined;
};
