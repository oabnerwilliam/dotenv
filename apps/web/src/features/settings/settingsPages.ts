/**
 * As subpáginas das Configurações, na ordem do menu. Uma lista só para as rotas, o menu lateral e
 * os links que levam a um painel (ADR 0008).
 */
export const SETTINGS_PAGES = [
  { slug: 'projeto', label: 'Projeto' },
  { slug: 'ambientes', label: 'Ambientes' },
  { slug: 'servicos', label: 'Serviços' },
  { slug: 'regras', label: 'Regras' },
  { slug: 'aviso-do-pipeline', label: 'Aviso do pipeline' },
  { slug: 'leituras', label: 'Leituras das conexões' },
] as const;

export type SettingsPageSlug = (typeof SETTINGS_PAGES)[number]['slug'];

/** O endereço de uma subpágina; sem ela, a primeira (Projeto). */
export function settingsPath(project: string, page: SettingsPageSlug = 'projeto') {
  return `/p/${project}/configuracoes/${page}`;
}

export function settingsLabel(page: SettingsPageSlug) {
  return SETTINGS_PAGES.find(({ slug }) => slug === page)?.label ?? page;
}
