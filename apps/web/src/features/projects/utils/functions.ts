import type { ConnectionKind, ConnectionView, Project } from '@env/shared';
import { ApiError } from '../../../lib/api';
import { NONE } from './constants';

/** Para onde ir quando nenhum projeto foi escolhido: o padrão, se existir, senão o primeiro. */
export const defaultProject = (
  projects: Project[],
  defaultSlug: string | null | undefined,
): Project | undefined => projects.find((project) => project.slug === defaultSlug) ?? projects[0];

// A mesma ordem da API: por nome, nas regras do português.
const byName = (a: Project, b: Project) => a.name.localeCompare(b.name, 'pt-BR');

/** Grava o projeto na lista, no lugar que o nome dele pede. */
export const upsert = (project: Project) => (list: Project[]) =>
  [...list.filter(({ id }) => id !== project.id), project].sort(byName);

/** 409: outra pessoa criou um projeto com o mesmo endereço, e a lista está velha. */
export const isTaken = (error: unknown) => error instanceof ApiError && error.status === 409;

/** 404: outra pessoa arquivou o projeto. Atualizar a lista leva a tela a "não encontrado". */
export const isGone = (error: unknown) => error instanceof ApiError && error.status === 404;

/** As opções de um seletor de conexão: "Nenhuma" e as conexões daquele tipo. */
export const optionsFor = (list: ConnectionView[] | undefined, kind: ConnectionKind) => [
  { value: NONE, label: 'Nenhuma' },
  ...(list ?? [])
    .filter((connection) => connection.kind === kind)
    .map((connection) => ({
      value: connection.id,
      label: `${connection.name} (${connection.providerName})`,
    })),
];
