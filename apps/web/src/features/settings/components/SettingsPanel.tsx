import { useId } from 'react';
import { PageHeader } from '../../../app/layout/PageHeader';
import { Panel } from '../../../components/ui/Panel';
import { useProject } from '../../projects/hooks/useProject';
import { settingsLabel } from '../utils/functions';
import type { SettingsPanelProps } from '../utils/types';

/**
 * Uma subpágina das Configurações: o caminho e o `h1` com o nome do painel, e o card do painel
 * nomeado por esse `h1`, sem um `h2` repetindo o nome.
 */
export const SettingsPanel = ({
  page,
  headingRef,
  plain,
  children,
  ...focusEvents
}: SettingsPanelProps) => {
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
};
