import { rulesSchema, type Environment, type Rules, type Service } from '@env/shared';
import { zodResolver } from '@hookform/resolvers/zod';
import { ApiError } from '../../../lib/api';
import { SETTINGS_PAGES } from './constants';
import type {
  EnvironmentValues,
  ServiceValues,
  SettingsPageSlug,
  StatusChoiceView,
  StatusChoiceViewInput,
} from './types';

/** O endereço de uma subpágina; sem ela, a primeira (Projeto). */
export const settingsPath = (project: string, page: SettingsPageSlug = 'projeto') =>
  `/p/${project}/configuracoes/${page}`;

export const settingsLabel = (page: SettingsPageSlug) =>
  SETTINGS_PAGES.find(({ slug }) => slug === page)?.label ?? page;

// A mesma ordem da API: por nome, nas regras do português.
export const byName = (a: Environment, b: Environment) => a.name.localeCompare(b.name, 'pt-BR');

/** 404 (o item ou o projeto sumiu) ou 409 (nome, conexão ou limite): a lista da tela está velha. */
export const isStale = (error: unknown) =>
  error instanceof ApiError && (error.status === 404 || error.status === 409);

/** Os campos do formulário a partir de um ambiente salvo; sem ele, os de um ambiente novo. */
export const environmentToValues = (environment?: Environment): EnvironmentValues => ({
  name: environment?.name ?? '',
  type: environment?.type ?? 'internal',
  pipelineEnvironment: environment?.pipelineEnvironment ?? '',
});

/** Os campos do formulário a partir de um serviço salvo; sem ele, os de um serviço novo. */
export const serviceToValues = (service?: Service): ServiceValues => ({
  name: service?.name ?? '',
  repositoryExternalId: service?.repositoryExternalId ?? '',
  repositoryUrl: service?.repositoryUrl ?? '',
  baseBranch: service?.baseBranch ?? 'main',
});

export const validateRules = zodResolver(rulesSchema);

// Os status são uma lista: duas listas com os mesmos nomes na mesma ordem são o mesmo valor.
export const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);

export const only = (values: Rules, fields: readonly (keyof Rules)[]) =>
  Object.fromEntries(fields.map((name) => [name, values[name]])) as Partial<Rules>;

/** A nota dos nomes da plataforma que ficaram de fora da importação. */
export const ignoredNamesNote = (ignored: number) =>
  ignored === 1
    ? '1 nome da plataforma não serve como nome de ambiente e foi deixado de fora.'
    : `${ignored} nomes da plataforma não servem como nome de ambiente e foram deixados de fora.`;

// Com tudo o que pode faltar antes dos chips: a permissão, a chave ainda não gravada, a lista, a
// conexão. A ordem importa: quem só lê vê os escolhidos, mesmo sem a chave gravada.
export const statusChoiceView = ({
  canEdit,
  savedKey,
  isPending,
  isError,
  data,
}: StatusChoiceViewInput): StatusChoiceView | null => {
  if (!canEdit) return 'read_only';
  if (savedKey === '') return 'need_key';
  if (isPending) return 'loading';
  if (isError || data?.state === 'unavailable') return 'unavailable';
  if (data?.state === 'no_tracker') return 'no_tracker';
  if (data?.state === 'no_key') return 'need_key';
  return data ? 'list' : null;
};
