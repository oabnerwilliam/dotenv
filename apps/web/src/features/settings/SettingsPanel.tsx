import { useId, type ComponentProps, type ReactNode, type RefObject } from 'react';
import { PageHeader } from '../../app/layout/PageHeader';
import { Panel } from '../../components/ui/Panel';
import { useProject } from '../projects/ProjectScope';
import { settingsLabel, type SettingsPageSlug } from './settingsPages';

type SettingsPanelProps = Pick<ComponentProps<'section'>, 'onFocus' | 'onBlur'> & {
  page: SettingsPageSlug;
  /** Para levar o foco ao título (o `h1`) quando o que estava focado deixa de existir. */
  headingRef?: RefObject<HTMLHeadingElement | null>;
  /** Recebe o `id` do título, para nomear a lista que fica no painel. */
  children: (headingId: string) => ReactNode;
  /** O conteúdo desenha as próprias caixas: o painel da subpágina não desenha a sua. */
  plain?: boolean;
};

/**
 * Uma subpágina das Configurações: o caminho e o `h1` com o nome do painel, e o card do painel
 * nomeado por esse `h1`, sem um `h2` repetindo o nome.
 */
export function SettingsPanel({
  page,
  headingRef,
  plain,
  children,
  ...focusEvents
}: SettingsPanelProps) {
  const { slug } = useProject();
  const headingId = useId();
  const title = settingsLabel(page);

  return (
    <>
      <PageHeader
        path={`~/projetos/${slug}/configuracoes/${page}`}
        title={title}
        headingRef={headingRef}
        id={headingId}
      />
      <Panel labelledBy={headingId} plain={plain} {...focusEvents}>
        {children}
      </Panel>
    </>
  );
}
