import {
  DURATION_LABEL,
  durationSchema,
  ENV_TYPE_LABEL,
  ENVIRONMENT_LIMIT,
  envTypeSchema,
  SERVICE_LIMIT,
  type Rules,
} from '@env/shared';
import type { Path } from 'react-hook-form';
import type { AutomationOption, EnvironmentValues, ServiceValues } from './types';

/**
 * As subpáginas das Configurações, na ordem do menu. Uma lista só para as rotas, o menu lateral e
 * os links que levam a um painel (ADR 0008).
 */
export const SETTINGS_PAGES = [
  { slug: 'projeto', label: 'Projeto' },
  { slug: 'ambientes', label: 'Ambientes' },
  { slug: 'servicos', label: 'Serviços' },
  { slug: 'regras', label: 'Regras' },
  { slug: 'deploys', label: 'Deploys' },
  { slug: 'leituras', label: 'Leituras das conexões' },
] as const;

/** A mesma frase nas Configurações e no board. É também a que a API usa para recusar. */
export const ENVIRONMENT_LIMIT_MESSAGE = `Um projeto pode ter no máximo ${ENVIRONMENT_LIMIT} ambientes.`;

export const SERVICE_LIMIT_MESSAGE = `Um projeto pode ter no máximo ${SERVICE_LIMIT} serviços.`;

// As classes são escritas por inteiro: o Tailwind só gera o que encontra no código. As colunas
// valem pela largura do painel (672px nos ambientes, 768px nos serviços), não da janela.
export const ENVIRONMENT_COLUMNS =
  '@2xl:grid @2xl:grid-cols-[minmax(0,1.1fr)_120px_minmax(0,1.4fr)_224px]';
export const SERVICE_COLUMNS =
  '@3xl:grid @3xl:grid-cols-[48px_minmax(0,1fr)_minmax(0,1.6fr)_minmax(0,1fr)_320px]';

export const ROW_CLASS =
  'flex min-h-14 flex-wrap items-center gap-x-3 gap-y-2 border-t border-line-subtle py-3';

export const LIST_CLASS = 'flex flex-col rounded-md border border-line-subtle';

export const HINT_CLASS = 'text-[12.5px] leading-normal text-fg-muted wrap-anywhere';

/** As linhas do esqueleto de uma lista. */
export const SKELETON_ROWS = [0, 1, 2];

export const ENV_TYPE_OPTIONS = envTypeSchema.options.map((value) => ({
  value,
  label: ENV_TYPE_LABEL[value],
}));

export const DURATION_OPTIONS = durationSchema.options.map((value) => ({
  value,
  label: DURATION_LABEL[value],
}));

/** Campos de dado: sem correção, maiúscula automática nem autocompletar. */
export const DATA_FIELD = {
  mono: true,
  autoComplete: 'off',
  autoCapitalize: 'none',
  autoCorrect: 'off',
  spellCheck: false,
} as const;

export const AUTOMATION_OPTIONS: readonly AutomationOption[] = [
  { name: 'autoMarkInUse', label: 'Deploy marca o ambiente livre como em uso' },
  {
    name: 'autoFillTicket',
    label: 'Preencher o ticket pela branch do deploy',
    hint: 'Só em ambiente que não está livre e ainda sem ticket. Vale no deploy, no “Usar” e no fim de uma reserva.',
  },
  {
    name: 'autoFollowAssignee',
    label: 'Dev acompanha o responsável do ticket',
    hint: 'Desligado, o responsável aparece ao lado do Dev, com Restaurar.',
  },
];

// Os campos de cada seção das Regras, na ordem da tela (o foco vai ao primeiro recusado).
export const TRACKER_KEY_FIELDS: readonly (keyof Rules)[] = ['trackerProjectKey'];
export const RELEASE_FIELDS: readonly (keyof Rules)[] = [
  'releaseOnStatus',
  'releaseStatuses',
  'releaseOnMerge',
];
export const AUTOMATION_FIELDS: readonly (keyof Rules)[] = AUTOMATION_OPTIONS.map(
  ({ name }) => name,
);
export const BRANCH_RULES_FIELDS: readonly (keyof Rules)[] = [
  'validateConsistency',
  'ticketRegex',
  'defaultDuration',
];

export const NO_KEY = 'Salve a chave do projeto em “Projeto no gerenciador” para ligar.';
export const NO_TRACKER =
  'Este projeto ainda não tem conexão de tarefas. Escolha uma em Configurações > Projeto.';

// Os campos dos modais de cadastro, na ordem da tela (o foco vai ao primeiro recusado).
export const ENVIRONMENT_FIELDS: Path<EnvironmentValues>[] = [
  'name',
  'type',
  'pipelineEnvironment',
];
export const SERVICE_FIELDS: Path<ServiceValues>[] = [
  'name',
  'repositoryExternalId',
  'repositoryUrl',
  'baseBranch',
];

// Os textos dos modais de cadastro, ao criar e ao editar.
export const ENVIRONMENT_CREATE_TEXTS = {
  actionLabel: 'Criar ambiente',
  sendingText: 'Criando o ambiente…',
  errorTitle: 'Não foi possível criar o ambiente',
};
export const ENVIRONMENT_EDIT_TEXTS = {
  actionLabel: 'Salvar',
  sendingText: 'Salvando o ambiente…',
  errorTitle: 'Não foi possível salvar o ambiente',
};
export const SERVICE_CREATE_TEXTS = {
  title: 'Novo serviço',
  actionLabel: 'Criar serviço',
  sendingText: 'Criando o serviço…',
  errorTitle: 'Não foi possível criar o serviço',
};
export const SERVICE_EDIT_TEXTS = {
  title: 'Editar serviço',
  actionLabel: 'Salvar',
  sendingText: 'Salvando o serviço…',
  errorTitle: 'Não foi possível salvar o serviço',
};
