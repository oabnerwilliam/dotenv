import { CONNECTION_KIND_LABEL, type ConnectionKind, type ConnectionView } from '@env/shared';
import type { Path } from 'react-hook-form';
import type { ConnectionValues } from './types';

/** Campos de dado: sem correção, maiúscula automática nem autocompletar. */
export const DATA_FIELD = {
  autoComplete: 'off',
  autoCapitalize: 'none',
  autoCorrect: 'off',
  spellCheck: false,
} as const;

export const KIND_OPTIONS = (Object.keys(CONNECTION_KIND_LABEL) as ConnectionKind[]).map(
  (value) => ({
    value,
    label: CONNECTION_KIND_LABEL[value],
  }),
);

/** Na ordem da tela: o foco vai ao primeiro que a API recusar. */
export const CONNECTION_FIELDS: Path<ConnectionValues>[] = ['provider', 'name', 'baseUrl', 'token'];

export const CONNECTION_CREATE_TEXTS = {
  title: 'Nova conexão',
  actionLabel: 'Criar conexão',
  sendingText: 'Criando a conexão…',
  errorTitle: 'Não foi possível criar a conexão',
} as const;

export const CONNECTION_EDIT_TEXTS = {
  title: 'Editar conexão',
  actionLabel: 'Salvar',
  sendingText: 'Salvando a conexão…',
  errorTitle: 'Não foi possível salvar a conexão',
} as const;

export const DATE = new Intl.DateTimeFormat('pt-BR', {
  day: '2-digit',
  month: '2-digit',
  year: 'numeric',
});

// Estado por texto e ponto de cor: nunca só por cor.
export const STATE_DOT: Record<ConnectionView['state'], string> = {
  ok: 'bg-livre',
  unchecked: 'bg-fg-muted',
  invalid_credential: 'bg-uso',
  no_access: 'bg-uso',
  rate_limited: 'bg-bloqueado',
};

/** As larguras das duas linhas do esqueleto. */
export const SKELETON_ROWS = [
  ['w-[40%]', 'w-[60%]'],
  ['w-[50%]', 'w-[55%]'],
] as const;
